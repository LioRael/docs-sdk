import { once } from "node:events"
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

test("a saved block address survives moves, reopen and edits while a missing target aborts its whole batch", async () => {
  const dir = await mkdtemp(join(tmpdir(), "docs-block-address-"))
  try {
    const store = createFileContentStore(dir)
    const original = await store.commit("guide", null, { format: "blocks", content: { schemaVersion: 1, blocks: [
      { type: "markdown", blockId: "hours", value: "Weekdays" }, { type: "markdown", value: "Contact us" },
    ] } })
    const session = createEditSession(original, store)
    const move = { type: "blocks.move" as const, index: 0, count: 1, destination: 1 }
    const edit = { type: "block.replace" as const, blockId: "hours", block: { type: "markdown" as const, value: "Daily" } }
    assert.throws(() => session.apply([move, { ...edit, blockId: "deleted" }]), { code: "DOCS_EDIT_INVALID" })
    assert.deepEqual(session.preview(), original.value)
    assert.throws(() => session.apply([{ type: "blocks.splice", index: 0, remove: 0, insert: [{ ...edit.block, blockId: "hours" }] }]), { code: "DOCS_EDIT_INVALID" })
    session.apply([move])
    const saved = await session.commit()
    const reopened = createFileContentStore(dir)
    const resumed = createEditSession((await reopened.read("guide", saved.revision))!, reopened)
    resumed.apply([edit])
    const updated = await resumed.commit()
    assert.ok(updated.value.format === "blocks")
    assert.deepEqual(updated.value.content.blocks[1], { ...edit.block, blockId: "hours" })
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test("recover a pinned release after a writer dies before advancing the live pointer", { timeout: 15_000 }, async t => {
  const { fork } = await import("node:child_process")
  const { readdir } = await import("node:fs/promises")
  const { recoverFileContentRelease } = await import("@docs-sdk-dev/cli/store")
  const parent = await mkdtemp(join(tmpdir(), "docs-interrupted-"))
  t.after(() => rm(parent, { recursive: true, force: true }))
  const directory = join(parent, "original")
  const store = createFileContentStore(directory)
  const first = await store.commit("guide", null, { format: "markdown", source: "Published guide" })
  const old = await store.publish(null, { guide: first.revision })
  const next = await store.commit("guide", first.revision, { format: "markdown", source: "Unpublished edit" })
  const child = fork(new URL("./fixtures/interrupt-store-publication.mjs", import.meta.url), [directory, old.revision, next.revision],
    { execArgv: [], stdio: ["ignore", "ignore", "inherit", "ipc"] })
  t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL") })
  const exit = once(child, "exit")
  assert.deepEqual(await Promise.race([once(child, "message"), exit]), ["before-pointer", undefined])
  child.kill("SIGKILL")
  await exit
  assert.deepEqual(await store.release(), old)
  await assert.rejects(store.publish(old.revision, { guide: next.revision }), { code: "DOCS_WRITE_CONFLICT" })
  const restored = await recoverFileContentRelease(directory, old.revision, parent)
  const writable = createFileContentStore(restored.directory)
  assert.deepEqual(await writable.readPublished("guide"), first)
  assert.deepEqual(await writable.read("guide"), first)
  await writable.commit("guide", first.revision, { format: "markdown", source: "Recovered edit" })
  assert.deepEqual(await store.read("guide"), next)
  const entries = await readdir(parent)
  const history = join(directory, "history", createHash("sha256").update("guide").digest("hex"), first.revision)
  await writeFile(history, "corrupt")
  await assert.rejects(recoverFileContentRelease(directory, old.revision, parent), { code: "DOCS_STORE_INTEGRITY" })
  assert.deepEqual(await readdir(parent), entries)
})
