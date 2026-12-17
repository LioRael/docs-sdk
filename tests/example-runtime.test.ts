import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { join } from "node:path"

import {
  captureExampleRuntimeEvidence,
  exampleRuntimeSource,
} from "@docs-sdk-dev/cli/example-runtime"
import { digest } from "../packages/node/src/project.ts"
import { sources } from "../examples/runtime/docs.config.ts"
import { sourceSession } from "../packages/node/src/source-session.ts"
import type { ReadSource } from "@docs-sdk-dev/core"
import type { SourceInstance } from "@docs-sdk-dev/core/sources"

test("two upstream verification reports contribute independent multi-file examples with captured evidence", async () => {
  const read = async (path: string) => {
    const text = await readFile(join("examples/runtime", path), "utf8")
    return { text, revision: digest(text) }
  }
  const { facts: entities, receipts } = await publish(sources, read)
  assert.deepEqual(
    entities.map((entity) => entity.id),
    ["example:react/counter", "example:solid/counter"],
  )
  for (const entity of entities) {
    const data = entity.data as {
      files: Record<string, string>
      checks: { kind: string; status: string }[]
    }
    assert.equal(Object.keys(data.files).length, 3)
    assert.deepEqual(
      data.checks.map((check) => check.kind),
      ["build", "smoke", "accessibility", "screenshot"],
    )
    assert.ok(data.checks.every((check) => check.status === "passed"))
    assert.equal(entity.provenance.length, 3)
  }
  assert.ok(receipts.every((receipt) => receipt.reads.length === 3))
  assert.equal(receipts[0]?.facts?.[0]?.variant, "example:react/counter")
  const base = "content/snapshots/react/",
    manifestPath = base + "manifest.json",
    reportPath = base + "evidence/report.json"
  const original = await read(manifestPath)
  for (const [path, suffix] of [
    [manifestPath, " "],
    [reportPath, " "],
    [base + "example.json", " "],
  ]) {
    await assert.rejects(
      publish([sources[0]!], async (key) => {
        const file = await read(key)
        return key === path
          ? { text: file.text + suffix, revision: digest(file.text + suffix) }
          : file
      }),
      { code: "DOCS_EXAMPLE_EVIDENCE" },
    )
  }
  const report = JSON.parse((await read(reportPath)).text) as {
    status: string
    checks: { status: string }[]
    observation: { revision: string }
  }
  report.status = "failed"
  report.checks[1].status = "failed"
  async function withReport() {
    const text = JSON.stringify(report)
    const manifest = JSON.parse(original.text) as { files: { path: string }[] }
    Object.assign(
      manifest.files.find((file: { path: string }) => file.path === "evidence/report.json")!,
      { bytes: Buffer.byteLength(text), sha256: digest(text) },
    )
    const bytes = JSON.stringify(manifest)
    const changes = new Map([
      [manifestPath, bytes],
      [reportPath, text],
    ])
    return publish([exampleRuntimeSource(manifestPath, digest(bytes))], async (path) => {
      const value = changes.get(path)
      return value === undefined ? read(path) : { text: value, revision: digest(value) }
    })
  }
  assert.equal(((await withReport()).facts[0]!.data as { status: string }).status, "failed")
  report.observation.revision = "another"
  await assert.rejects(withReport(), { code: "DOCS_EXAMPLE_EVIDENCE" })
})

test("refresh captures only verified documentation inputs and refuses mismatched live evidence", async () => {
  const root = "examples/runtime/content/snapshots/react"
  const manifest = JSON.parse(await readFile(join(root, "manifest.json"), "utf8")) as Record<
    string,
    unknown
  >
  const files = await Promise.all(
    ["example.json", "evidence/report.json"].map(async (path) => ({
      path,
      content: await readFile(join(root, path)),
    })),
  )
  const report = JSON.parse(files[1]!.content.toString()) as Record<string, unknown>
  const session = { verify: async () => report, snapshot: async () => ({ manifest, files }) }
  files.push({ path: "preview/unrelated.js", content: Buffer.from("not a documentation input") })
  const result = await captureExampleRuntimeEvidence(session)
  assert.equal(result.manifestDigest, digest(await readFile(join(root, "manifest.json"), "utf8")))
  assert.deepEqual(
    [...result.files.keys()],
    ["manifest.json", "example.json", "evidence/report.json"],
  )
  await assert.rejects(
    captureExampleRuntimeEvidence({
      ...session,
      verify: async () => ({ ...report, status: "failed" }),
    }),
    { code: "DOCS_EXAMPLE_EVIDENCE" },
  )
  files.push(files[0]!)
  await assert.rejects(captureExampleRuntimeEvidence(session), { code: "DOCS_EXAMPLE_EVIDENCE" })
})

function publish(sources: readonly SourceInstance<never>[], read: ReadSource) {
  return sourceSession(read, [], undefined, [], true).publish(
    sources.map((from) => ({ id: from.sourceId!, from })),
  )
}
