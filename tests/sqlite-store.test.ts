import assert from "node:assert/strict"
import { once } from "node:events"
import { execFile, fork } from "node:child_process"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { promisify } from "node:util"

const run = promisify(execFile)
const args = ["--experimental-sqlite", "--import", "tsx", "tests/fixtures/sqlite-publication.ts"]

test("SQLite passes store contracts, arbitrates writers and serves a pinned feed after restart", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "docs-sdk-sqlite-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const file = join(directory, "content.sqlite")
  const { stdout } = await run(process.execPath, [...args, file, "prepare"])
  const original = stdout.trim()
  const writers = await Promise.all(
    ["left", "right"].map((name) => run(process.execPath, [...args, file, "edit", original, name])),
  )
  assert.deepEqual(writers.map((result) => result.stdout.trim()).sort(), ["committed", "conflict"])
  await run(process.execPath, [...args, file, "verify", original])
})

test("SQLite recovers from interrupted transactions in both journal modes", async () => {
  const { stdout } = await run(process.execPath, [
    "--experimental-sqlite",
    "--import",
    "tsx",
    "tests/fixtures/sqlite-recovery.ts",
  ])
  assert.deepEqual(stdout.trim().split(/\s+/), ["delete", "wal"])
})

test("independent publish and rollback from the same live release select exactly one winner", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "docs-release-race-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const file = join(directory, "content.sqlite")
  const { stdout } = await run(process.execPath, [...args, file, "prepare-releases"])
  const { first, second, latest } = JSON.parse(stdout) as {
    first: string
    second: string
    latest: string
  }
  const writers = [
    ["publish", latest],
    ["rollback", first],
  ].map(([action, target]) => {
    const child = fork(args[3]!, [file, action, second, target], { execArgv: args.slice(0, 3) })
    const exited = once(child, "exit")
    const message = <T>() =>
      Promise.race([
        once(child, "message").then(([value]) => value as T),
        exited.then(([code]) => {
          throw new Error("Writer exited before its reply: " + code)
        }),
      ])
    return { child, ready: message<string>(), message, exited }
  })
  try {
    assert.deepEqual(await Promise.all(writers.map((writer) => writer.ready)), ["ready", "ready"])
    const results = await Promise.all(
      writers.map((writer) => {
        const result = writer.message<{ conflict?: true; revision?: string }>()
        writer.child.send("start")
        return result
      }),
    )
    assert.equal(results.filter((result) => result.conflict).length, 1)
    const winner = results.find((result) => result.revision)
    await run(process.execPath, [
      ...args,
      file,
      "verify-release",
      winner!.revision!,
      results[0].conflict ? "First" : "Third",
    ])
  } finally {
    for (const writer of writers) if (writer.child.exitCode === null) writer.child.kill()
    await Promise.all(writers.map((writer) => writer.exited))
  }
})

test("missing selected SQLite records report integrity errors on live reads", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "docs-release-integrity-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await run(process.execPath, [...args, join(directory, "content.sqlite"), "missing-records"])
})
