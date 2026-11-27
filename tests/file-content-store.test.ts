import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createHash } from "node:crypto"
import { createFileContentStore } from "@docs-sdk-dev/cli/store"
import { createEditSession } from "@docs-sdk-dev/core/edit"

test("file sessions reopen across hosts; public reads stay pinned through edits and rollback", async () => {
  const dir = await mkdtemp(join(tmpdir(), "docs-content-store-"))
  try {
    const id = "../docs/a"
    const a = createFileContentStore(dir), b = createFileContentStore(dir)
    const initial = await a.commit(id, null, { format: "markdown", source: "draft" })
    const published = await b.publish(null, { [id]: initial.revision })
    const session = createEditSession(initial, b)
    session.apply([{ type: "source.replace", expected: "draft", start: 0, end: 5, text: "edited" }])
    const changed = await session.commit()
    assert.deepEqual(await a.readPublished(id), initial)
    const second = await a.publish(published.revision, { [id]: changed.revision })
    assert.deepEqual(await b.readPublished(id, published.revision), initial)
    assert.deepEqual(await b.rollback(second.revision, published.revision), published)
    assert.deepEqual(await createFileContentStore(dir).read(id), changed)
    const raced = await Promise.allSettled([a.commit(id, changed.revision, { format: "markdown", source: "one" }),
      b.commit(id, changed.revision, { format: "markdown", source: "two" })])
    assert.equal(raced.filter(item => item.status === "fulfilled").length, 1)
    const path = join(dir, "history", createHash("sha256").update(id).digest("hex"), initial.revision)
    await writeFile(path, "{}")
    await assert.rejects(b.readPublished(id), { code: "DOCS_STORE_INTEGRITY" })
    assert.deepEqual(await b.release(), published)
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test("the same editorial workflow can preview, publish and restore through the persistent adapter", async () => {
  const { editorialPreview } = await import("../examples/content/src/editorial-preview.ts")
  const dir = await mkdtemp(join(tmpdir(), "docs-file-preview-"))
  try {
    const source = "tests/fixtures/fumadocs/content/docs/faq.md"
    const result = await editorialPreview(source, "MIT", "reviewed MIT", createFileContentStore(dir))
    assert.match(result.preview, /reviewed MIT/)
    const reopened = createFileContentStore(dir)
    assert.deepEqual(await reopened.readPublished(source), result.restored)
    assert.deepEqual(await reopened.read(source), result.draft)
  } finally { await rm(dir, { recursive: true, force: true }) }
})
