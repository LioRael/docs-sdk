import { createHash } from "node:crypto"
import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { createServer, type Server } from "node:http"
import { spawn } from "node:child_process"
import { resolve } from "node:path"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js"
import { buildSite } from "../packages/cli/src/operations.ts"
import { createRemoteMcpServer } from "../packages/cli/src/mcp.ts"

const sha256 = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex")
const cli = resolve("packages/cli/dist/cli.js")
type ToolCall = { isError: boolean; content: { text: string }[] }
type Ok = { result: ToolCall }
type Result =
  | { result: unknown; error?: never }
  | { error: { code: number; message: string; data: { code: string } }; result?: never }
const request = (id: number, method: string, params?: Record<string, unknown>) => ({
  jsonrpc: "2.0",
  id,
  method,
  ...(params ? { params } : {}),
})

/** A static host for a built site mounted at /kb/. Overrides replace a file's bytes, as a redeploy or tampering would. */
async function serve(site: string) {
  const requests: string[] = []
  const overrides = new Map<string, Uint8Array>()
  const server: Server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url!, "http://local").pathname)
    requests.push(path)
    if (!path.startsWith("/kb/")) {
      res.writeHead(404).end()
      return
    }
    const file = path.slice(4) || "index.html"
    try {
      const bytes = overrides.get(file) ?? (await readFile(resolve(site, file)))
      res.writeHead(200, { "content-length": bytes.byteLength }).end(bytes)
    } catch {
      res.writeHead(404).end()
    }
  })
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  const { port } = server.address() as { port: number }
  return {
    origin: `http://127.0.0.1:${port}`,
    url: `http://127.0.0.1:${port}/kb/`,
    requests,
    overrides,
    close: () => new Promise((done) => server.close(done)),
  }
}

async function fixture(t: test.TestContext) {
  const dir = resolve(".docs-sdk")
  await mkdir(dir, { recursive: true })
  const root = await mkdtemp(resolve(dir, "remote-mcp-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(
    resolve(root, "docs.config.ts"),
    'export const collections = () => ({})\nexport const site = { url: "https://example.test/kb/" }\nexport default { collections: Object.values(collections()), site }\n',
  )
  await writeFile(
    resolve(root, "content/pages/guide/orchard.md"),
    "# Orchard\n\nPrune dormant pear trees in winter. 果樹🍐。\n\n## Grafting\n\nGraft quince rootstock in spring. See [planting](/guide/planting/).\n",
  )
  await writeFile(
    resolve(root, "content/pages/guide/planting.md"),
    "# Planting\n\nDig a wide hole for each sapling.\n",
  )
  const built = (await buildSite(root)) as { inventoryRevision: string; basePath?: string }
  assert.equal(built.basePath, "/kb")
  const site = resolve(root, "dist/site")
  const host = await serve(site)
  t.after(host.close)
  return { root, site, host, inventoryRevision: built.inventoryRevision }
}

test(
  "an MCP client reads a deployed static site through docs mcp --remote, verified and without a project",
  { timeout: 60_000 },
  async (t) => {
    const { host, inventoryRevision } = await fixture(t)
    assert.equal(
      sha256(
        await (
          await fetch(host.url + "artifacts.json")
        )
          .arrayBuffer()
          .then((buffer) => new Uint8Array(buffer)),
      ),
      inventoryRevision,
    )
    host.requests.length = 0

    const client = new Client({ name: "remote-consumer", version: "1.0.0" })
    // The server runs from an unrelated directory: it needs no project files, only the site URL.
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [cli, "mcp", "--remote", host.url.slice(0, -1)],
      cwd: resolve("/"),
      stderr: "pipe",
    })
    try {
      await client.connect(transport)
      assert.match(
        String(client.getInstructions()),
        /Read-only documentation published at http:\/\/127\.0\.0\.1:\d+\/kb\//,
      )
      const { tools } = await client.listTools()
      assert.deepEqual(tools.map((tool) => tool.name).sort(), [
        "docs_context",
        "docs_read",
        "docs_search",
        "semantic_entity",
        "semantic_trace",
      ])
      assert.ok(
        tools.every(
          (tool) =>
            tool.annotations?.readOnlyHint === true && tool.annotations.openWorldHint === true,
        ),
      )
      const contextSchema = tools.find((tool) => tool.name === "docs_context")!.inputSchema as {
        properties: Record<string, unknown>
      }
      assert.deepEqual(
        Object.keys(contextSchema.properties).sort(),
        ["context", "document", "limit", "page", "query", "view"],
        "installed packages need a local project",
      )

      const found = await client.callTool({
        name: "docs_search",
        arguments: { query: "quince rootstock" },
      })
      assert.ok(!found.isError, JSON.stringify(found.content))
      const search = found.structuredContent as {
        inventoryRevision: string
        results: { section: string; route: string; citation: Record<string, unknown> }[]
      }
      assert.equal(search.inventoryRevision, inventoryRevision)
      assert.equal(search.results[0]!.section, "section:guide/orchard#body")
      assert.match(search.results[0]!.route, /^\/guide\/orchard\/#/)

      const identity = { scope: "guide", id: "orchard" }
      const inspection = await client.callTool({
        name: "docs_context",
        arguments: { document: identity },
      })
      const inspected = inspection.structuredContent as {
        inventoryRevision: string
        availability: unknown[]
      }
      assert.equal(inspected.inventoryRevision, inventoryRevision)
      assert.deepEqual(inspected.availability, [{ route: "/guide/orchard/", dimensions: {} }])
      const heading = await client.callTool({
        name: "docs_read",
        arguments: { identity, section: "body", heading: "grafting" },
      })
      const part = JSON.parse((heading.content as { text: string }[])[0]!.text) as {
        markdown: string
        inventoryRevision: string
      }
      assert.equal(
        part.markdown,
        "## Grafting\n\nGraft quince rootstock in spring. See [planting](/kb/guide/planting/).\n",
        "links carry the mount path",
      )
      assert.equal(part.inventoryRevision, inventoryRevision)
      const whole = await client.callTool({ name: "docs_read", arguments: { identity } })
      assert.match((whole.content as { text: string }[])[0]!.text, /果樹🍐。/)

      const context = await client.callTool({
        name: "docs_context",
        arguments: {
          query: "when to prune pear trees",
          page: host.origin + "/kb/guide/planting/",
          limit: 1,
        },
      })
      const answer = context.structuredContent as {
        status: string
        results: { route: string; markdown: string; citation: Record<string, unknown> }[]
      }
      assert.equal(answer.status, "found")
      assert.equal(answer.results[0]!.route.startsWith("/kb/guide/orchard/"), true)
      assert.equal(answer.results.length, 1)
      const compact = await client.callTool({
        name: "docs_context",
        arguments: {
          query: "when to prune pear trees",
          page: host.origin + "/kb/guide/planting/",
          limit: 1,
          view: "compact",
        },
      })
      assert.ok(!compact.isError)
      const compactAnswer = compact.structuredContent as typeof answer
      assert.equal(compactAnswer.results[0]?.markdown, answer.results[0]?.markdown)
      assert.deepEqual(compactAnswer.results[0]?.citation, answer.results[0]?.citation)
      assert.ok(
        Buffer.byteLength(JSON.stringify(compactAnswer)) <
          Buffer.byteLength(JSON.stringify(answer)),
      )
      const readCitation = (citation: Record<string, unknown>) =>
        client.callTool({ name: "docs_read", arguments: { citation } })
      for (const hit of [answer.results[0]!, search.results[0]!]) {
        const read = await readCitation(hit.citation)
        assert.ok(!read.isError, JSON.stringify(read.content))
        const result = JSON.parse((read.content as { text: string }[])[0]!.text) as {
          inventoryRevision: string
          markdown: string
        }
        assert.equal(result.inventoryRevision, inventoryRevision)
        if ("markdown" in hit) assert.equal(result.markdown, hit.markdown)
        else assert.match(result.markdown, /quince rootstock/)
      }
      const citation = answer.results[0]!.citation
      for (const stale of [{ revision: "old" }, { inventoryRevision: "0".repeat(64) }])
        assert.equal((await readCitation({ ...citation, ...stale })).isError, true)
      const denied = await client.callTool({
        name: "docs_context",
        arguments: { package: "widgets", export: "setup" },
      })
      assert.equal(denied.isError, true)

      const entity = await client.callTool({
        name: "semantic_entity",
        arguments: { id: "section:guide/orchard#body" },
      })
      assert.equal((entity.structuredContent as { status: string }).status, "found")
      const trace = await client.callTool({
        name: "semantic_trace",
        arguments: { id: "section:guide/orchard#body" },
      })
      assert.ok(!trace.isError)
      assert.equal(
        (trace.structuredContent as { inventoryRevision: string }).inventoryRevision,
        inventoryRevision,
      )

      const { resources } = await client.listResources()
      const page = resources.find((item) => item.name === "document:guide/planting")!
      const [content] = (await client.readResource({ uri: page.uri })).contents
      assert.ok(content && "text" in content)
      assert.match(content.text, /Dig a wide hole/)

      // Only published data was fetched: no HTML pages, no scripts, and each verified file at most once.
      const files = host.requests.filter((path) => path !== "/kb/artifacts.json")
      assert.ok(
        files.every((path) => !path.endsWith(".html") && !path.endsWith(".js")),
        files.join(", "),
      )
      assert.equal(new Set(files).size, files.length, "verified files are cached by digest")
      assert.ok(files.includes("/kb/search.json") && files.includes("/kb/manifest.json"))
    } finally {
      await client.close()
    }
  },
)

test(
  "a remote server refuses a pin the site no longer publishes, tampered bytes and a URL without a publication",
  { timeout: 60_000 },
  async (t) => {
    const { host, site, inventoryRevision } = await fixture(t)
    const other = "0".repeat(64)

    // Asynchronous, so this process keeps serving the site while the CLI starts.
    const refused = await new Promise<{ status: number | null; stdout: string; stderr: string }>(
      (done) => {
        const child = spawn(
          process.execPath,
          [cli, "mcp", "--remote", host.url, "--pin", other, "--json"],
          { timeout: 20_000 },
        )
        let stdout = "",
          stderr = ""
        child.stdout.on("data", (chunk) => {
          stdout += chunk
        })
        child.stderr.on("data", (chunk) => {
          stderr += chunk
        })
        child.on("close", (status) => done({ status, stdout, stderr }))
        child.stdin.end()
      },
    )
    assert.equal(refused.status, 1)
    assert.match(refused.stderr, /DOCS_REMOTE_PIN_MISMATCH/)
    assert.match(
      refused.stderr,
      new RegExp(`now publishes inventory ${inventoryRevision}, not the pinned ${other}`),
    )
    assert.equal(refused.stdout, "", "nothing but protocol messages reaches stdout")

    const missing = createRemoteMcpServer({ url: host.origin + "/" })
    await assert.rejects(
      missing.ready(),
      /DOCS_REMOTE_PUBLICATION_MISSING|including its mount path/,
    )

    const pinned = createRemoteMcpServer({ url: host.url, pin: inventoryRevision, refreshMs: 0 })
    const ready = await pinned.ready()
    assert.deepEqual(ready.warnings, [])
    assert.equal(ready.inventoryRevision, inventoryRevision)
    await pinned.handle(request(1, "initialize", { protocolVersion: "2025-06-18" }))
    const read = (id: number, section?: string) =>
      pinned.handle(
        request(id, "tools/call", {
          name: "docs_read",
          arguments: { identity: { scope: "guide", id: "planting" }, ...(section && { section }) },
        }),
      ) as Promise<Ok>
    assert.equal((await read(2)).result.isError, false)
    const before = pinned.site.stats().requests
    assert.equal((await read(3)).result.isError, false)
    assert.equal(
      pinned.site.stats().requests,
      before + 1,
      "a repeat read fetches only the inventory, and the Markdown comes from the digest cache",
    )

    // Bytes that differ from the inventory are refused, not served.
    const manifest = JSON.parse(await readFile(resolve(site, "manifest.json"), "utf8")) as {
      documents: { key: string; markdown: string; sections: { id: string; markdown: string }[] }[]
    }
    const orchard = manifest.documents.find((document) => document.markdown.includes("orchard"))!
    host.overrides.set(orchard.sections[0]!.markdown, new TextEncoder().encode("Prune nothing.\n"))
    const tampered = (
      (await pinned.handle(
        request(4, "tools/call", {
          name: "docs_read",
          arguments: { identity: { scope: "guide", id: "orchard" }, section: "body" },
        }),
      )) as Ok
    ).result
    assert.equal(tampered.isError, true)
    assert.equal(
      JSON.parse(tampered.content[0].text).diagnostics[0].code,
      "DOCS_ARTIFACT_INTEGRITY",
    )

    // A redeploy changes the active inventory; the pinned server says so on the next call.
    host.overrides.set(
      "artifacts.json",
      new TextEncoder().encode(
        (await readFile(resolve(site, "artifacts.json"), "utf8")).replace(/\n$/, " \n"),
      ),
    )
    const moved = (await read(5)).result
    assert.equal(moved.isError, true)
    assert.equal(JSON.parse(moved.content[0].text).diagnostics[0].code, "DOCS_REMOTE_PIN_MISMATCH")
    const resource = (await pinned.handle(request(6, "resources/list"))) as Result
    assert.equal(resource.error?.code, -32603)
    assert.equal(resource.error?.data.code, "DOCS_REMOTE_PIN_MISMATCH")
  },
)

test("remote inventory revalidation reuses verified bytes and keeps exact pins", async () => {
  const manifest = JSON.stringify({ schemaVersion: 1, buildRevision: "first", documents: [] })
  const inventory = JSON.stringify({
    schemaVersion: 1,
    buildRevision: "first",
    files: { "manifest.json": { sha256: sha256(manifest), bytes: Buffer.byteLength(manifest) } },
  })
  let tag = '"first"'
  let data = inventory
  const validators: (string | null)[] = []
  const open = (pin?: string) =>
    createRemoteMcpServer({
      url: "https://manual.example/",
      refreshMs: 0,
      pin,
      fetch: async (url, init) => {
        if (String(url).endsWith("manifest.json")) return new Response(manifest)
        const validator = new Headers(init?.headers).get("if-none-match")
        validators.push(validator)
        return validator === tag
          ? new Response(null, { status: 304, headers: { etag: tag } })
          : new Response(data, { headers: { etag: tag } })
      },
    })
  const pinned = open(sha256(inventory))
  const first = await pinned.ready()
  const bytes = pinned.site.stats().bytes
  assert.deepEqual(await pinned.ready(), first)
  assert.deepEqual(validators, [null, tag])
  assert.equal(pinned.site.stats().bytes, bytes)

  tag = '"second"'
  data += "\n"
  await assert.rejects(pinned.ready(), { code: "DOCS_REMOTE_PIN_MISMATCH" })
  tag = 'W/"compressed"'
  const current = open()
  await current.ready()
  await current.ready()
  assert.equal(validators.at(-1), tag)
  const revision = sha256(data)
  const exact = open(revision)
  await exact.ready()
  data += "\n"
  await assert.rejects(exact.ready(), { code: "DOCS_REMOTE_PIN_MISMATCH" })
  assert.equal(validators.at(-1), null, "weak validators do not establish byte identity")
  await assert.rejects(current.site.open(revision), { code: "DOCS_ARTIFACT_INTEGRITY" })
  assert.equal(validators.at(-1), null, "citation pins require exact bytes too")
})
