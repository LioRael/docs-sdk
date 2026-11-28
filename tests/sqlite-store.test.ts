import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { promisify } from "node:util"

const run = promisify(execFile)
const args = ["--experimental-sqlite", "--import", "tsx", "tests/fixtures/sqlite-publication.ts"]

test("SQLite passes store contracts, arbitrates writers and serves a pinned feed after restart", async t => {
  const directory = await mkdtemp(join(tmpdir(), "docs-sdk-sqlite-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const file = join(directory, "content.sqlite")
  const { stdout } = await run(process.execPath, [...args, file, "prepare"])
  const original = stdout.trim()
  const writers = await Promise.all(["left", "right"].map(name => run(process.execPath, [...args, file, "edit", original, name])))
  assert.deepEqual(writers.map(result => result.stdout.trim()).sort(), ["committed", "conflict"])
  await run(process.execPath, [...args, file, "verify", original])
})

test("SQLite recovers from interrupted transactions in both journal modes", async () => {
  const { stdout } = await run(process.execPath, ["--experimental-sqlite", "--import", "tsx", "tests/fixtures/sqlite-recovery.ts"])
  assert.deepEqual(stdout.trim().split(/\s+/), ["delete", "wal"])
})
