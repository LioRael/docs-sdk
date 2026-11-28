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
