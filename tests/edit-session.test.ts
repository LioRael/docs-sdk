import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { createMemoryContentStore, createEditSession, patchContent } from "@docs-sdk-dev/core/edit"
import { parseContentMarkdown } from "@docs-sdk-dev/core/content"

const store = () => createMemoryContentStore(text => createHash("sha256").update(text).digest("hex"))
test("Markdown drafts preserve surrounding source, compare revisions and publish selected documents atomically", async () => {
  const db = store()
  const first = await db.commit("intro", null, { format: "markdown", source: "# Intro\r\n\r\nUse **v1**.\r\n" })
  await db.commit("private", null, { format: "markdown", source: "draft only" })
  const publicOne = db.publish(null, { intro: first.revision })
  const editor = createEditSession(first, db)
  const stale = createEditSession(first, db)
  editor.apply([{ type: "source.replace", start: 17, end: 19, expected: "v1", text: "v2" }])
  const second = await editor.commit()
  assert.deepEqual(second.value, { format: "markdown", source: "# Intro\r\n\r\nUse **v2**.\r\n" })
  await assert.rejects(stale.commit(), { code: "DOCS_REVISION_CONFLICT" })
  assert.deepEqual(db.readPublished("intro"), first)
  assert.equal(db.readPublished("private"), null)
  assert.throws(() => db.publish(publicOne.revision, { intro: first.revision }), { code: "DOCS_REVISION_CONFLICT" })
  const publicTwo = db.publish(publicOne.revision, { intro: second.revision })
  assert.deepEqual(db.readPublished("intro", publicOne.revision), first)
  assert.deepEqual(db.rollback(publicTwo.revision, publicOne.revision), publicOne)
  assert.deepEqual(await db.read("intro"), second)
  assert.deepEqual(db.readPublished("intro"), first)
})

test("structured patches apply in one batch, preserve inputs and retain the working copy on failure", async () => {
  const db = store()
  const original = { format: "blocks" as const, content: parseContentMarkdown("Alpha\n\nBeta").content }
  const revision = await db.commit("page", null, original)
  const session = createEditSession(revision, db)
  const move = { type: "blocks.move" as const, index: 0, count: 1, destination: 1 }
  const invalid = { type: "blocks.splice" as const, index: 99, remove: 0, insert: [] }
  assert.throws(() => session.apply([move, invalid]), { code: "DOCS_EDIT_INVALID" })
  assert.deepEqual(session.preview(), original)
  session.apply([move])
  assert.deepEqual(session.preview(), patchContent(original, move))
  assert.deepEqual(await db.read("page"), revision)
  assert.notEqual((await session.commit()).revision, revision.revision)
  assert.deepEqual(await db.read("page", revision.revision), revision)
})

test("an editor previews a shared FAQ and rolls back publication while retaining its newer draft", async () => {
  const { editorialPreview } = await import("../examples/content/src/editorial-preview.ts")
  const result = await editorialPreview("tests/fixtures/fumadocs/content/docs/faq.md", "MIT", "reviewed MIT")
  assert.match(result.preview, /reviewed MIT/)
  assert.deepEqual(result.draft, result.published)
  assert.notEqual(result.published?.revision, result.restored?.revision)
})
