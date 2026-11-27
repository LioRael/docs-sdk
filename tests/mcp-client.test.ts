import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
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
