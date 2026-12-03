import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createFileContentStore } from "@docs-sdk-dev/cli/store"
import { createMemoryContentStore } from "@docs-sdk-dev/core/edit"
import { createAudienceFeed } from "../examples/content/src/audience-feed.ts"
import { createFetchServer } from "../examples/react/src/node-server.ts"

test("authorized conditional requests follow visible publication revisions across edits, revocation and rollback", async (t) => {
  const store = createMemoryContentStore((text) => createHash("sha256").update(text).digest("hex"))
  const publicDoc = await store.commit("guide", null, { format: "markdown", source: "Guide" })
  const staff = await store.commit("staff", null, { format: "markdown", source: "Staff help" })
  const first = store.publish(null, { guide: publicDoc.revision, staff: staff.revision })
  const sessions = new Map([
    ["member", ["guide"]],
    ["staff", ["guide", "staff"]],
  ])
  let reads = 0
  const feed = createAudienceFeed(
    {
      release: store.release,
      readPublished(id, revision) {
        reads++
        return store.readPublished(id, revision)
      },
    },
    async (request) => sessions.get(request.headers.get("Authorization") ?? "") ?? null,
  )
  const server = createFetchServer("https://help.example", feed)
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  t.after(() => new Promise<void>((done) => server.close(() => done())))
  const address = server.address()
  assert.ok(address && typeof address === "object")
  const get = (user: string, tag?: string, method = "GET") =>
    fetch("http://127.0.0.1:" + address.port + "/feed", {
      method,
      headers: { Authorization: user, ...(tag && { "If-None-Match": tag }) },
    })
  const member = await get("member")
  assert.deepEqual(
    (await member.json()).map((doc: { id: string }) => doc.id),
    ["guide"],
  )
  const memberTag = member.headers.get("etag")!
  const original = await get("staff", memberTag)
  assert.equal(original.status, 200)
  const staffTag = original.headers.get("etag")!
  assert.notEqual(memberTag, staffTag)
  const edit = await store.commit("staff", staff.revision, {
    format: "markdown",
    source: "Staff revision two",
  })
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

test("a file-backed HTTP export keeps the authorized batch on its original release during a publish", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "docs-audience-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const writer = createFileContentStore(directory)
  const reader = createFileContentStore(directory)
  const guide = await writer.commit("guide", null, { format: "markdown", source: "Original guide" })
  const sample = await writer.commit("sample", null, {
    format: "markdown",
    source: "Original sample",
  })
  const hidden = await writer.commit("staff", null, { format: "markdown", source: "Staff help" })
  const release = await writer.publish(null, {
    guide: guide.revision,
    sample: sample.revision,
    staff: hidden.revision,
  })
  const updatedGuide = await writer.commit("guide", guide.revision, {
    format: "markdown",
    source: "Updated guide",
  })
  const updatedSample = await writer.commit("sample", sample.revision, {
    format: "markdown",
    source: "Updated sample",
  })
  const batches: { ids: readonly string[]; pinned: string }[] = []
  const feed = createAudienceFeed(
    {
      release: reader.release,
      readPublished() {
        throw new Error("Expected a batch read")
      },
      async readPublishedBatch(ids, pinned) {
        batches.push({ ids, pinned })
        if (batches.length === 1)
          await writer.publish(release.revision, {
            guide: updatedGuide.revision,
            sample: updatedSample.revision,
            staff: hidden.revision,
          })
        return reader.readPublishedBatch(ids, pinned)
      },
    },
    async () => ["sample", "guide", "absent"],
  )
  const server = createFetchServer("https://help.example", feed)
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  t.after(() => new Promise<void>((done) => server.close(() => done())))
  const address = server.address()
  assert.ok(address && typeof address === "object")
  const url = "http://127.0.0.1:" + address.port + "/feed"
  const first = await fetch(url)
  assert.deepEqual(await first.json(), [guide, sample])
  assert.deepEqual(batches, [{ ids: ["guide", "sample"], pinned: release.revision }])
  const next = await fetch(url, { headers: { "If-None-Match": first.headers.get("etag")! } })
  assert.deepEqual(await next.json(), [updatedGuide, updatedSample])
  assert.equal(batches[1]?.pinned, (await reader.release())?.revision)
  assert.equal(
    (await fetch(url, { headers: { "If-None-Match": next.headers.get("etag")! } })).status,
    304,
  )
  assert.equal((await fetch(url, { method: "HEAD" })).status, 200)
  assert.equal(batches.length, 2)
})
