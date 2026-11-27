import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { createMemoryContentStore } from "@docs-sdk-dev/core/edit"
import { createAudienceFeed } from "../examples/content/src/audience-feed.ts"
import { createFetchServer } from "../examples/react/src/node-server.ts"

test("authorized conditional requests follow visible publication revisions across edits, revocation and rollback", async t => {
  const store = createMemoryContentStore(text => createHash("sha256").update(text).digest("hex"))
  const publicDoc = await store.commit("guide", null, { format: "markdown", source: "Guide" })
  const staff = await store.commit("staff", null, { format: "markdown", source: "Staff help" })
  const first = store.publish(null, { guide: publicDoc.revision, staff: staff.revision })
  const sessions = new Map([["member", ["guide"]], ["staff", ["guide", "staff"]]])
  let reads = 0
  const feed = createAudienceFeed({ release: store.release, readPublished(id, revision) { reads++; return store.readPublished(id, revision) } },
    async request => sessions.get(request.headers.get("Authorization") ?? "") ?? null)
  const server = createFetchServer("https://help.example", feed)
  await new Promise<void>(done => server.listen(0, "127.0.0.1", done))
  t.after(() => new Promise<void>(done => server.close(() => done())))
  const address = server.address()
  assert.ok(address && typeof address === "object")
  const get = (user: string, tag?: string, method = "GET") => fetch("http://127.0.0.1:" + address.port + "/feed", {
    method, headers: { Authorization: user, ...(tag && { "If-None-Match": tag }) },
  })
  const member = await get("member")
  assert.deepEqual((await member.json()).map((doc: { id: string }) => doc.id), ["guide"])
  const memberTag = member.headers.get("etag")!
  const original = await get("staff", memberTag)
  assert.equal(original.status, 200)
  const staffTag = original.headers.get("etag")!
  assert.notEqual(memberTag, staffTag)
  const edit = await store.commit("staff", staff.revision, { format: "markdown", source: "Staff revision two" })
  const next = store.publish(first.revision, { guide: publicDoc.revision, staff: edit.revision })
  reads = 0
  assert.equal((await get("member", memberTag.replace(/^W\//, ""))).status, 304)
  assert.equal((await get("staff", undefined, "HEAD")).status, 200)
  assert.equal(reads, 0)
  assert.match(await (await get("staff", staffTag)).text(), /Staff revision two/)
  sessions.delete("member")
  assert.equal((await get("member", memberTag)).status, 403)
  store.rollback(next.revision, first.revision)
  assert.equal((await get("staff", staffTag)).status, 304)
})
