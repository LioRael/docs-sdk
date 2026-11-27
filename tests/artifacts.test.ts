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

test("publication diff ties byte and route changes to semantic consumer changes in one verified comparison", async t => {
  const { buildSemanticIndex, encodeSemanticShards } = await import("@docs-sdk-dev/core")
  const { digest } = await import("../packages/cli/src/project.ts")
  const { diffPublications } = await import("../packages/cli/src/publication-diff.ts")
  const root = await mkdtemp(join(tmpdir(), "docs-publication-diff-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  async function build(directory: string, revision: string, route: string) {
    await mkdir(join(directory, "semantic"), { recursive: true })
    const { index } = buildSemanticIndex([], { digest, entities: [
      { id: "api:value", type: "api", data: revision, provenance: [] },
      { id: "document:help", type: "document", data: { title: "Help", route }, provenance: [], relations: [{ type: "references", target: "api:value" }] },
    ] })
    const shards = encodeSemanticShards(index, { digest })
    for (const { path, text } of shards.files) await writeFile(join(directory, path), text)
    await writeFile(join(directory, "manifest.json"), JSON.stringify({ schemaVersion: 1, buildRevision: revision, semantic: shards.pointer,
      documents: [{ key: "help", route, identity: { scope: "guide", id: "help", dimensions: {} } }], redirects: [{ from: "/entry/", to: route }] }))
    return (await sealArtifacts(directory, revision)).revision
  }
  const baselinePin = await build(join(root, "old"), "one", "/old/")
  const currentPin = await build(join(root, "dist/site"), "two", "/new/")
  const diff = await diffPublications(root, { against: "old", baselinePin, currentPin })
  assert.ok(diff.artifacts.modified.includes("manifest.json"))
  assert.deepEqual(diff.routes.pages, [{ key: "help", before: "/old/", after: "/new/" }])
  assert.deepEqual(diff.routes.redirects, [{ key: "/entry/", before: "/old/", after: "/new/" }])
  assert.deepEqual(diff.semantic.dependants, [{ document: "document:help", causes: ["api:value"] }])
  await assert.rejects(diffPublications(root, { against: "old", currentPin: baselinePin }), { code: "DOCS_ARTIFACT_INTEGRITY" })
})

test("a portal resolves colliding external IDs only from the selected project, receipt and context", async t => {
  const { readFile } = await import("node:fs/promises")
  const { buildSemanticIndex, encodeSemanticShards } = await import("@docs-sdk-dev/core")
  const { createReferenceReader } = await import("@docs-sdk-dev/core/reader")
  const { digest } = await import("../packages/cli/src/project.ts")
  const { renderApiReference } = await import("../examples/react/src/references.ts")
  const root = await mkdtemp(join(tmpdir(), "docs-portal-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  async function publish(project: string, endpoint: string) {
    const dir = join(root, endpoint)
    await mkdir(join(dir, "semantic"), { recursive: true })
    const { index } = buildSemanticIndex([], { digest, entities: [{
      id: "api:status", type: "api", context: { locale: "en" }, data: { method: "GET", path: "/" + endpoint }, provenance: [{ source: "spec.json" }],
    }] })
    const shards = encodeSemanticShards(index, { digest })
    for (const file of shards.files) await writeFile(join(dir, file.path), file.text)
    await writeFile(join(dir, "manifest.json"), JSON.stringify({ schemaVersion: 1, buildRevision: endpoint, documents: [], semantic: shards.pointer }))
    const reads: string[] = []
    return { project, inventoryRevision: (await sealArtifacts(dir, endpoint)).revision, reads,
      host: { sha256: digest, async readBytes(path: string) { reads.push(path); return readFile(join(dir, path)) } } }
  }
  const a = await publish("accounts", "accounts"), next = await publish("accounts", "accounts-v2"), b = await publish("billing", "billing")
  const reader = createReferenceReader([a, next, b])
  const ref = { project: a.project, inventoryRevision: a.inventoryRevision, entity: "api:status", context: { locale: "en" } }
  assert.equal((await reader.resolve({ ...ref, project: b.project })).status, "unknown-publication")
  assert.equal((await reader.resolve({ ...ref, project: "missing" })).status, "unknown-project")
  assert.deepEqual([...a.reads, ...next.reads, ...b.reads], [])
  const [one, two] = await Promise.all([renderApiReference(reader, ref), renderApiReference(reader, ref)])
  assert.equal(one, two)
  assert.match(one, /GET \/accounts</)
  assert.equal(a.reads.length, 3)
  assert.match(await renderApiReference(reader, { ...ref, inventoryRevision: next.inventoryRevision }), /GET \/accounts-v2</)
  assert.match(await renderApiReference(reader, { ...ref, project: b.project, inventoryRevision: b.inventoryRevision }), /GET \/billing</)
  assert.equal((await reader.resolve({ ...ref, context: { locale: "fr" } })).status, "unsupported-context")
  assert.throws(() => createReferenceReader([a, a]), { code: "DOCS_REFERENCE_INVALID" })
  await writeFile(join(root, "accounts", a.reads[2]!), "damaged")
  await assert.rejects(createReferenceReader([a]).resolve(ref), { code: "DOCS_ARTIFACT_INTEGRITY" })
})
