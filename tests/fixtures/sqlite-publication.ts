import { once } from "node:events"
import assert from "node:assert/strict"
import { DatabaseSync } from "node:sqlite"
import { verifyStoreCapabilities } from "@docs-sdk-dev/core/testing"
import { createAudienceFeed } from "../../examples/content/src/audience-feed.ts"
import { sqlitePublicationStore } from "../../examples/content/src/sqlite-store.ts"
import { createFetchServer } from "../../examples/react/src/node-server.ts"

const [file, action, expected, text] = process.argv.slice(2)
const db = new DatabaseSync(file!)
const store = sqlitePublicationStore(db)
try {
  if (action === "prepare") {
    const fixtures: DatabaseSync[] = []
    try {
      const verified = await verifyStoreCapabilities(() => {
        const fresh = new DatabaseSync(":memory:")
        fixtures.push(fresh)
        return sqlitePublicationStore(fresh)
      })
      assert.deepEqual(verified, { drafts: true, atomicDrafts: true, publication: true })
    } finally { for (const fixture of fixtures) fixture.close() }
    const first = await store.commit("guide", null, { format: "markdown", source: "Original guide" })
    const secret = await store.commit("staff", null, { format: "markdown", source: "Staff only" })
    store.publish(null, { guide: first.revision, staff: secret.revision })
    console.log(first.revision)
  } else if (action === "edit") {
    try {
      await store.commitBatch([
        { id: "fragment:" + text, expected: null, value: { format: "markdown", source: text! } },
        { id: "guide", expected: expected!, value: { format: "markdown", source: text! } },
      ])
      console.log("committed")
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "DOCS_REVISION_CONFLICT")) throw error
      console.log("conflict")
    }
  } else if (action === "prepare-releases") {
    const draft = await store.commit("guide", null, { format: "markdown", source: "First" })
    const first = store.publish(null, { guide: draft.revision })
    const next = await store.commit("guide", draft.revision, { format: "markdown", source: "Second" })
    const second = store.publish(first.revision, { guide: next.revision })
    const latest = await store.commit("guide", next.revision, { format: "markdown", source: "Third" })
    console.log(JSON.stringify({ first: first.revision, second: second.revision, latest: latest.revision }))
  } else if (action === "publish" || action === "rollback") {
    assert.equal(store.release()?.revision, expected)
    const start = once(process, "message")
    process.send!("ready")
    await start
    try {
      const result = action === "publish" ? store.publish(expected!, { guide: text! }) : store.rollback(expected!, text!)
      process.send!({ revision: result.revision })
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "DOCS_REVISION_CONFLICT")) throw error
      process.send!({ conflict: true })
    } finally { process.disconnect() }
  } else if (action === "verify-release") {
    assert.equal(store.release()?.revision, expected)
    assert.deepEqual(store.readPublished("guide")?.value, { format: "markdown", source: text })
    assert.deepEqual((await store.read("guide"))?.value, { format: "markdown", source: "Third" })
  } else if (action === "missing-records") {
    const draft = await store.commit("guide", null, { format: "markdown", source: "Published" })
    const selected = store.publish(null, { guide: draft.revision })
    assert.equal(store.readPublished("unknown"), null)
    assert.equal(store.readPublished("guide", "unknown"), null)
    db.prepare("DELETE FROM content_history WHERE revision = ?").run(draft.revision)
    assert.equal(await store.read("guide", draft.revision), null)
    await assert.rejects(store.read("guide"), { code: "DOCS_STORE_INTEGRITY" })
    assert.throws(() => store.readPublished("guide"), { code: "DOCS_STORE_INTEGRITY" })
    assert.throws(() => store.readPublished("guide", selected.revision), { code: "DOCS_STORE_INTEGRITY" })
    db.prepare("DELETE FROM content_releases WHERE revision = ?").run(selected.revision)
    assert.throws(() => store.release(), { code: "DOCS_STORE_INTEGRITY" })
    assert.throws(() => store.readPublished("guide"), { code: "DOCS_STORE_INTEGRITY" })
  } else {
    const release = store.release()!
    const draft = (await store.read("guide"))!
    assert.notEqual(draft.revision, expected)
    assert.ok(draft.value.format === "markdown")
    assert.ok(await store.read("fragment:" + draft.value.source))
    assert.equal(await store.read("fragment:" + (draft.value.source === "left" ? "right" : "left")), null)
    assert.equal(store.readPublished("guide")?.revision, expected)
    const feed = createAudienceFeed(store, async () => ["guide"])
    const server = createFetchServer("http://localhost", feed)
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve))
    try {
      const address = server.address()
      assert.ok(address && typeof address === "object")
      const get = async () => (await fetch(`http://127.0.0.1:${address.port}/feed`)).json()
      const before = await get()
      assert.deepEqual(before.map((doc: { id: string }) => doc.id), ["guide"])
      assert.match(JSON.stringify(before), /Original guide/)
      const next = store.publish(release.revision, { guide: draft.revision })
      assert.deepEqual((await get())[0].value, draft.value)
      store.rollback(next.revision, release.revision)
      assert.deepEqual(await get(), before)
      assert.deepEqual(await store.read("guide"), draft)
    } finally { await new Promise<void>(resolve => server.close(() => resolve())) }
  }
} finally { db.close() }
