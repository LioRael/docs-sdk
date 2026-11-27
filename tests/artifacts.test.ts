import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { sealArtifacts, verifyArtifacts, verifySite } from "../packages/cli/src/artifacts.ts"

test("verification compares pinned publications by path and bytes", async t => {
  const root = await mkdtemp(join(tmpdir(), "docs-artifacts-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const current = join(root, "dist/site")
  const previous = join(root, "previous")
  for (const dir of [previous, current]) {
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, "manifest.json"), JSON.stringify({ buildRevision: "sample" }))
    await writeFile(join(dir, "__proto__"), dir === previous ? "a" : "b")
    await writeFile(join(dir, dir === previous ? "old" : "new"), "data")
  }
  await assert.rejects(verifyArtifacts(previous), { code: "DOCS_ARTIFACT_INVENTORY_MISSING" })
  const baseline = await sealArtifacts(previous, "sample")
  const sealed = await sealArtifacts(current, "sample")
  const report = await verifySite(root, { expectedRevision: sealed.revision, against: "previous" })
  assert.equal(report.against, baseline.revision)
  assert.deepEqual(report.changes, { added: ["new"], modified: ["__proto__"], removed: ["old"] })
  await assert.rejects(verifyArtifacts(current, baseline.revision), { code: "DOCS_ARTIFACT_INTEGRITY" })
  await symlink(join(current, "new"), join(current, "link"))
  await assert.rejects(verifyArtifacts(current), { code: "DOCS_ARTIFACT_INTEGRITY", message: /regular artifact/ })
})

test("a portable reader pins on open and verifies individual reads across a deployment switch", async t => {
  const { readFile } = await import("node:fs/promises")
  const { createHash } = await import("node:crypto")
  const { openPinnedReader, documentKey } = await import("@docs-sdk-dev/core/reader")
  const root = await mkdtemp(join(tmpdir(), "docs-pinned-reader-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const identity = { scope: "guide", id: "intro", dimensions: {} }
  await writeFile(join(root, "manifest.json"), JSON.stringify({ schemaVersion: 1, buildRevision: "one", documents: [{
    identity, key: documentKey(identity), route: "/guide/intro/", title: "Intro", mode: "page", provenance: [], markdown: "intro.md", sections: [],
  }] }))
  await writeFile(join(root, "intro.md"), "first")
  await writeFile(join(root, "image"), Uint8Array.of(255, 0))
  const { revision } = await sealArtifacts(root, "one")
  const reads: string[] = []
  const host = { async readBytes(path: string) { reads.push(path); return readFile(join(root, path)) },
    async sha256(bytes: Uint8Array) { return createHash("sha256").update(bytes).digest("hex") } }
  await assert.rejects(openPinnedReader("wrong", host), { code: "DOCS_ARTIFACT_INTEGRITY" })
  reads.length = 0
  const pinned = await openPinnedReader(revision, host)
  assert.deepEqual(reads, ["artifacts.json", "manifest.json"])
  assert.equal((await pinned.reader.read(identity))?.markdown, "first")
  assert.deepEqual([...await pinned.readBytes("image")], [255, 0])
  await writeFile(join(root, "intro.md"), "other")
  await assert.rejects(pinned.reader.read(identity), { code: "DOCS_ARTIFACT_INTEGRITY" })
  await assert.rejects(pinned.readText("__proto__"), { code: "DOCS_ARTIFACT_INTEGRITY" })
  assert.equal(reads.includes("__proto__"), false)
})
