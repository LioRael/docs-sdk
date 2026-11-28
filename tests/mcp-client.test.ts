import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { execFileSync } from "node:child_process"
import { resolve } from "node:path"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js"
import { buildSite } from "../packages/cli/src/operations.ts"

test("official MCP client discovers and validates tools, searches a site and reads its Markdown over stdio", { timeout: 30_000 }, async t => {
  const dir = resolve(".docs-sdk")
  await mkdir(dir, { recursive: true })
  const root = await mkdtemp(resolve(dir, "mcp-client-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(resolve(root, "content/project.ts"), "export const collections = () => ({})")
  await writeFile(resolve(root, "content/pages/guide/orchard.md"), "# Orchard\n\nPrune dormant pear trees.\n")
  await buildSite(root)
  const client = new Client({ name: "docs-consumer", version: "1.0.0" })
  const transport = new StdioClientTransport({ command: process.execPath, args: [resolve("packages/cli/dist/cli.js"), "mcp", "--root", root, "--no-project-code"] })
  try {
    await client.connect(transport)
    assert.equal(client.getServerVersion()?.name, "docs-sdk")
    await client.ping()
    const { tools } = await client.listTools()
    assert.ok(tools.find(tool => tool.name === "docs_search")?.outputSchema)
    assert.ok(!tools.some(tool => tool.name === "fragment_apply" || tool.name === "fragment_preview"))
    const found = await client.callTool({ name: "docs_search", arguments: { query: "pear" } })
    assert.ok(!found.isError)
    assert.match(JSON.stringify(found.structuredContent), /section:guide\/orchard#body/)
    const { resources } = await client.listResources()
    assert.equal(resources.length, 1)
    const [content] = (await client.readResource({ uri: resources[0]!.uri })).contents
    assert.ok(content && "text" in content)
    assert.match(content.text, /Prune dormant pear trees/)
    const denied = await client.callTool({ name: "fragment_apply", arguments: {} })
    assert.equal(denied.isError, true)

    // The directory is published, but its manifest can no longer be decoded.
    await writeFile(resolve(root, "dist/site/manifest.json"), "{")
    for (const request of [() => client.listResources(), () => client.readResource({ uri: resources[0]!.uri })])
      await assert.rejects(request, { code: -32603 })
    await client.ping()
  } finally { await client.close() }
})

test("bounded CLI and MCP relation reads share cursors pinned to the published graph and query", async t => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/relation-pages-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  const source = resolve(root, "content/pages/guide/index.md")
  await writeFile(source, "# Catalog")
  await writeFile(resolve(root, "content/project.ts"), `
    export const collections = () => ({})
    export const providers = [{ id: "catalog", revision: "1", collect() {
      const entities = Array.from({ length: 27 }, (_, i) => ({ type: "record", id: "record:entry-" + i,
        data: i, provenance: [], relations: [{ type: "references", target: "record:catalog", order: i }] }))
      return { entities: [...entities, { type: "record", id: "record:catalog", data: {}, provenance: [] }] }
    } }]
  `)
  await buildSite(root)
  const id = "record:catalog", options = { direction: "in", type: "references" }
  const cli = resolve("packages/cli/dist/cli.js")
  const first = JSON.parse(execFileSync(process.execPath, [cli, "relations", id, JSON.stringify(options), "--root", root], { encoding: "utf8" }))
  assert.equal(first.status, "found")
  assert.equal(first.total, 27)
  assert.deepEqual(first.relations.map((edge: { order: number }) => edge.order), Array.from({ length: 25 }, (_, i) => i))
  const client = new Client({ name: "catalog-reader", version: "1" })
  try {
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [cli, "mcp", "--no-project-code", "--root", root] }))
    await client.listTools()
    const page = (args: Record<string, unknown>) => client.callTool({ name: "semantic_relations", arguments: { id, ...options, ...args } })
    const second = await page({ cursor: first.nextCursor })
    assert.ok(!second.isError)
    const body = second.structuredContent as { revision: string; relations: { order: number }[]; nextCursor?: string }
    assert.equal(body.revision, first.revision)
    assert.deepEqual(body.relations.map(edge => edge.order), [25, 26])
    assert.equal(body.nextCursor, undefined)
    for (const change of [{ direction: "out" }, { context: { locale: "en" } }, { type: "contains" }, { id: "record:entry-0" }]) {
      const result = await page({ cursor: first.nextCursor, ...change })
      assert.equal(result.isError, true)
      assert.match(JSON.stringify(result.content), /DOCS_RELATION_CURSOR/)
    }
    assert.deepEqual((await page({ id: "record:absent" })).structuredContent, { id: "record:absent", status: "not-found", revision: first.revision, relations: [], total: 0 })
    const tooLarge = await page({ limit: 101 })
    assert.equal(tooLarge.isError, true)
    assert.match(JSON.stringify(tooLarge.content), /DOCS_OPERATION_INPUT/)
    await writeFile(source, "# Catalog\n\nUpdated publication.")
    await buildSite(root)
    const stale = await page({ cursor: first.nextCursor })
    assert.equal(stale.isError, true)
    assert.match(JSON.stringify(stale.content), /DOCS_RELATION_CURSOR/)
  } finally { await client.close() }
})
