import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { promisify } from "node:util"

const run = promisify(execFile)
for (const journal of ["delete", "wal"]) test(`SQLite recovers interrupted batch, publication and rollback transactions in ${journal} mode`, async t => {
  const { DatabaseSync } = await import("node:sqlite")
  const { sqlitePublicationStore } = await import("../../examples/content/src/sqlite-store.ts")
  const directory = await mkdtemp(join(tmpdir(), "docs-sdk-sqlite-crash-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const file = join(directory, "content.sqlite")
  const markdown = (source: string) => ({ format: "markdown" as const, source })
  let db = new DatabaseSync(file)
  t.after(() => db.close())
  assert.equal(db.prepare(`PRAGMA journal_mode = ${journal}`).get()?.journal_mode, journal)
  let store = sqlitePublicationStore(db)
  const first = await store.commit("guide", null, markdown("Original"))
  const initial = store.publish(null, { guide: first.revision })
  const writes = [
    { id: "guide", expected: first.revision, value: markdown("Updated") },
    { id: "fragment", expected: null, value: markdown("Shared") },
  ]
  async function interrupt(operation: "commitBatch" | "publish" | "rollback", args: unknown[]) {
    db.close()
    try {
      await assert.rejects(run(process.execPath, ["--experimental-sqlite", "--import", "tsx",
        "tests/fixtures/interrupt-sqlite-write.mjs", file, operation, JSON.stringify(args)]),
      { signal: "SIGKILL", stdout: "wrote " + (operation === "commitBatch" ? "content_heads" : "content_live") + "\n" })
    } finally {
      db = new DatabaseSync(file)
      store = sqlitePublicationStore(db)
    }
    assert.equal(db.prepare("PRAGMA integrity_check").get()?.integrity_check, "ok")
  }

  await interrupt("commitBatch", [writes])
  assert.deepEqual(await store.read("guide"), first)
  assert.equal(await store.read("fragment"), null)
  assert.equal(db.prepare("SELECT count(*) AS count FROM content_history").get()?.count, 1)
  const [guide, fragment] = await store.commitBatch(writes)
  const selection = { guide: guide!.revision, fragment: fragment!.revision }

  await interrupt("publish", [initial.revision, selection])
  assert.deepEqual(store.release(), initial)
  assert.deepEqual(store.readPublished("guide"), first)
  assert.equal(store.readPublished("fragment"), null)
  assert.equal(db.prepare("SELECT count(*) AS count FROM content_releases").get()?.count, 1)
  const updated = store.publish(initial.revision, selection)
  assert.deepEqual(store.readPublished("fragment"), fragment)

  await interrupt("rollback", [updated.revision, initial.revision])
  assert.deepEqual(store.release(), updated)
  assert.deepEqual(store.readPublished("guide"), guide)
  assert.deepEqual(store.readPublished("guide", initial.revision), first)
  assert.deepEqual(store.rollback(updated.revision, initial.revision), initial)
  assert.equal(store.readPublished("fragment"), null)
  assert.deepEqual(await store.read("fragment"), fragment)
})
