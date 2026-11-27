import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises"
import { join } from "node:path"
import { runProviders, type ContentProvider } from "@docs-sdk-dev/core"
import { capture, digest, loadProject } from "../packages/cli/src/project.ts"

test("independent providers share captured reads and retain their own source revisions and diagnostics", async () => {
  let reads = 0
  const provider: ContentProvider = { id: "one", revision: "r1", async collect(read) {
    const [file] = await Promise.all([read("spec.json"), read("spec.json")])
    return { entities: [{ type: "schema", id: "schema:api", data: file.text, provenance: [] }],
      diagnostics: [{ code: "SPEC_COVERAGE", severity: "warning", message: "Description missing." }] }
  } }
  const result = await runProviders([provider, { ...provider, id: "two" }], async () => ({ text: "{}", revision: "r" + ++reads }))
  assert.equal(reads, 1)
  assert.equal(result.entities.length, 2)
  assert.deepEqual(result.receipts.map(item => [item.id, item.inputs, item.diagnostics[0]?.code]), [
    ["one", [{ source: "spec.json", revision: "r1" }], "SPEC_COVERAGE"], ["two", [{ source: "spec.json", revision: "r1" }], "SPEC_COVERAGE"],
  ])
  await assert.rejects(runProviders([provider, provider], async () => ({ text: "", revision: "r" })), { code: "DOCS_PROVIDER_INVALID" })
})

test("project providers read captured and candidate bytes, with located error diagnostics before publication", async t => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/providers-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  const file = "spec.json"
  await writeFile(join(root, file), "original")
  await writeFile(join(root, "content/project.ts"), `
    export const collections = () => ({})
    export const providers = [{ id: "demo", revision: "1", async collect(read) {
      const file = await read("spec.json")
      return { entities: [{ id: "api:x", type: "api", data: file.text, provenance: [] }],
        diagnostics: file.text === "bad" ? [{ code: "SPEC_INVALID", severity: "error", message: "Bad spec", source: "spec.json", line: 1 }] : [] }
    } }]
  `)
  const snapshot = await capture(root)
  await writeFile(join(root, file), "later")
  const first = await loadProject(root, snapshot)
  assert.equal(first.entities?.[0]?.data, "original")
  assert.deepEqual(first.providerReceipts?.[0]?.inputs, [{ source: file, revision: digest("original") }])
  assert.equal((await loadProject(root, snapshot, { file, text: "candidate" })).entities?.[0]?.data, "candidate")
  await assert.rejects(loadProject(root, snapshot, { file, text: "bad" }), { code: "SPEC_INVALID", location: { source: file, line: 1 } })
})
