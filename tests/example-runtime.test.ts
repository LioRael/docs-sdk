import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { runProviders } from "@docs-sdk-dev/core"
import { exampleRuntimeProvider } from "@docs-sdk-dev/cli/example-runtime"
import { digest } from "../packages/cli/src/project.ts"
import { providers } from "../examples/runtime/content/project.ts"

test("two upstream verification reports contribute independent multi-file examples with captured evidence", async () => {
  const read = async (path: string) => {
    const text = await readFile(join("examples/runtime", path), "utf8")
    return { text, revision: digest(text) }
  }
  const { entities, receipts } = await runProviders(providers, read)
  assert.deepEqual(entities.map(entity => entity.id), ["example:react/counter", "example:solid/counter"])
  for (const entity of entities) {
    const data = entity.data as { files: Record<string, string>; checks: { kind: string; status: string }[] }
    assert.equal(Object.keys(data.files).length, 3)
    assert.deepEqual(data.checks.map(check => check.kind), ["build", "smoke", "accessibility", "screenshot"])
    assert.ok(data.checks.every(check => check.status === "passed"))
    assert.equal(entity.provenance.length, 3)
  }
  assert.ok(receipts.every(receipt => receipt.inputs.length === 3))
  const base = "content/snapshots/react/", manifestPath = base + "manifest.json", reportPath = base + "evidence/report.json"
  const original = await read(manifestPath)
  for (const [path, suffix] of [[manifestPath, " "], [reportPath, " "], [base + "example.json", " "]]) {
    await assert.rejects(runProviders([providers[0]!], async key => {
      const file = await read(key)
      return key === path ? { text: file.text + suffix, revision: digest(file.text + suffix) } : file
    }), { code: "DOCS_EXAMPLE_EVIDENCE" })
  }
  const report = JSON.parse((await read(reportPath)).text)
  report.status = "failed"
  report.checks[1].status = "failed"
  async function withReport() {
    const text = JSON.stringify(report)
    const manifest = JSON.parse(original.text)
    Object.assign(manifest.files.find((file: { path: string }) => file.path === "evidence/report.json"), { bytes: Buffer.byteLength(text), sha256: digest(text) })
    const bytes = JSON.stringify(manifest)
    const changes = new Map([[manifestPath, bytes], [reportPath, text]])
    return runProviders([exampleRuntimeProvider(manifestPath, digest(bytes))], async path => {
      const value = changes.get(path)
      return value === undefined ? read(path) : { text: value, revision: digest(value) }
    })
  }
  assert.equal(((await withReport()).entities[0]!.data as { status: string }).status, "failed")
  report.observation.revision = "another"
  await assert.rejects(withReport(), { code: "DOCS_EXAMPLE_EVIDENCE" })
})
