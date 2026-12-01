import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { buildSite, execute } from "../packages/cli/src/operations.ts"
import { createMcpServer } from "../packages/cli/src/mcp.ts"

test("Context resolves the published edition while Check reads current source diagnostics", async t => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/context-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const version of ["v1", "v2"]) {
    const directory = resolve(root, "content/pages/guide/@version=" + version)
    await mkdir(directory, { recursive: true })
    await writeFile(resolve(directory, "install.md"), "# Install\n\nRun orchard-" + version + ".")
  }
  await buildSite(root)
  const server = createMcpServer({ root, allow: ["read"], allowProjectCode: false })
  const context = async (dimensions: Record<string, string>) => {
    const response = await server.handle({ jsonrpc: "2.0", id: 1, method: "tools/call",
      params: { name: "docs_context", arguments: { query: "orchard", context: dimensions } } })
    assert.ok(response && "result" in response)
    const body = response.result as { structuredContent: { status: string; results: { snippet: string; provenance: { source: string }[] }[];
      gaps: { status: string }[] } }
    return body.structuredContent
  }
  const missing = await context({})
  assert.equal(missing.status, "no-applicable-results")
  assert.deepEqual(missing.results, [])
  assert.equal(missing.gaps[0]?.status, "unsupported-context")
  const file = "content/pages/guide/@version=v2/install.md"
  await writeFile(resolve(root, file), "# Install\n\n![Missing diagram](/gone.png)")
  const published = await context({ version: "v2" })
  assert.equal(published.results.length, 1)
  assert.match(published.results[0]!.snippet, /orchard-v2/)
  assert.ok(published.results[0]!.provenance.some(p => p.source === file))
  const checked = await execute(root, { operation: "contracts.check", input: { changed: true } })
  assert.equal(checked.diagnostics[0]?.code, "DOCS_LINK_BROKEN")
  assert.equal(checked.diagnostics[0]?.source, file)
  const mixed = await execute(root, { operation: "docs.context", input: { query: "orchard", from: "../" } })
  assert.equal(mixed.status, "invalid")
})
