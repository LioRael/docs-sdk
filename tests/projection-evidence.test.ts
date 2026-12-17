import assert from "node:assert/strict"
import { rm, mkdtemp } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import test from "node:test"
import { createCompiler, createManifest, searchRecords } from "@docs-sdk-dev/core"
import {
  captureProjectionEvidence,
  restoreProjectionEvidence,
} from "@docs-sdk-dev/core/internal/projection-evidence"
import { digest } from "../packages/node/src/digest.ts"
import { createPageAssemblyCache } from "../packages/node/src/page-assembly-cache.ts"
import { openProjectionCache } from "../packages/node/src/projection-cache.ts"

const source = "## 维度设置 😀\n\nText and `inline`.\n\n```ts\nconst content = 5\n```\n"
const files = async () => ({ text: source, revision: "source" })
const page = { scope: "guide", id: "first", title: "First", file: "first.md" }
const fragment = (doc: Awaited<ReturnType<ReturnType<typeof createCompiler>["page"]>>) =>
  doc.sections[0]!.artifacts[0]!

test("disk projection cache restores heading and search evidence without exposing it in the document", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-search-evidence-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const initial = await openProjectionCache(root)
  assert(initial)
  const first = await createCompiler(files, initial.cache).page(page)
  const original = captureProjectionEvidence(fragment(first), digest)
  assert(original)
  await initial.save()
  const reopened = await openProjectionCache(root)
  assert(reopened)
  const second = await createCompiler(files, reopened.cache).page(page)
  assert.deepEqual(reopened.stats, { hits: 1, misses: 0 })
  assert.deepEqual(captureProjectionEvidence(fragment(second), digest), original)
  assert.equal(JSON.stringify(second), JSON.stringify(first))
  assert.deepEqual(createManifest([second], "fixture"), createManifest([first], "fixture"))
  assert.deepEqual(searchRecords([second]), searchRecords([first]))
  assert.deepEqual(searchRecords([second], "include"), searchRecords([first], "include"))
  const stale = structuredClone(fragment(first))
  stale.markdown += "\nchanged"
  restoreProjectionEvidence(stale, original, digest)
  assert.equal(captureProjectionEvidence(stale, digest), undefined)
})

test("reopened page assemblies retain private evidence across the caller clone", async () => {
  const persisted = new Map<string, string>()
  const compile = createCompiler(files).page
  const first = await createPageAssemblyCache({ persisted }).assemble(
    [page],
    compile,
    () => "key",
    true,
  )
  const initial = captureProjectionEvidence(fragment(first[0]!), digest)
  assert(initial)
  const second = await createPageAssemblyCache({ persisted }).assemble(
    [page],
    async () => {
      throw new Error("Unexpected recompile")
    },
    () => "key",
    true,
  )
  assert.deepEqual(captureProjectionEvidence(fragment(second[0]!), digest), initial)
  assert.deepEqual(second, first)
})

test("titled sections reuse heading evidence and keep the ranges of a full parse", async () => {
  const compiled = await createCompiler(files).page(page)
  for (const title of ["Setup", "Line\rbreak"]) {
    const titled = { ...compiled, sections: [{ ...compiled.sections[0]!, title }] }
    // Evidence is keyed by the compiled headings, so a clone parses the section text again.
    const parsed = structuredClone(titled)
    const manifest = createManifest([titled], "fixture")
    assert.ok(manifest.documents[0]!.sections[0]!.headingRanges?.length)
    assert.deepEqual(manifest, createManifest([parsed], "fixture"))
  }
})

test("the manifest parses a section without evidence once and leaves its words for search", async () => {
  const { createSearchRecordBuilder } = await import("@docs-sdk-dev/core")
  // A clone has no compiler evidence, like a section whose links or heading anchors were rewritten.
  const copy = structuredClone(await createCompiler(files).page(page))
  const expected = structuredClone(copy)
  assert.deepEqual(createManifest([copy], "fixture"), createManifest([expected], "fixture"))
  const builder = createSearchRecordBuilder()
  for (const policy of ["include", "exclude"] as const)
    assert.deepEqual(builder.records([copy], policy), searchRecords([expected], policy))
  assert.deepEqual(builder.stats(), { reused: 2, parsed: 0 })
})
