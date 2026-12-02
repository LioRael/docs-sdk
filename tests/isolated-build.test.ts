import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { setTimeout as delay } from "node:timers/promises"
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import test from "node:test"
import { execute, parseCommand } from "@docs-sdk-dev/cli"
import { serveDev } from "../packages/cli/src/dev.ts"

test("independent builds and retrieval evaluation keep the active dev publication and baseline stable", async t => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/parallel-check-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await mkdir(join(root, "content/evals"), { recursive: true })
  const file = join(root, "content/pages/guide/start.md")
  await writeFile(file, "# Start\n\n## Operational checklist\n\nVerify the release before shipping.\n")
  await writeFile(join(root, "content/evals/retrieval.json"), JSON.stringify({ schemaVersion: 1, questions: [
    { id: "release", question: "Operational checklist", expect: { section: "section:guide/start#body" } },
  ] }))
  // An external marker lets the test cancel an actual CLI process during project loading.
  await writeFile(join(root, "docs.config.ts"), `import { writeFile } from "node:fs/promises"
export default async () => {
  if (process.env.DOCS_TEST_BUILD_MARKER) {
    await writeFile(process.env.DOCS_TEST_BUILD_MARKER, "started")
    await new Promise(done => setTimeout(done, 60000))
  }
  return {}
}`)
  const dev = await serveDev(root, { port: 0, log() {} })
  t.after(() => dev.close())
  const active = await realpath(join(root, "dist/site"))
  const baseline = await readFile(join(root, ".docs-sdk/snapshot.json"), "utf8")
  const build = () => execute(root, parseCommand("build", ["--isolated"])!)
  const [a, b, check] = await Promise.all([build(), build(), execute(root, parseCommand("check", [])!)])
  assert.deepEqual([a.status, b.status, check.status], ["ok", "ok", "ok"])
  const first = a.result as { directory: string; inventoryRevision: string; run: string }
  const second = b.result as typeof first
  assert.notEqual(first.run, second.run)
  assert.equal(first.inventoryRevision, JSON.parse(baseline).inventoryRevision)
  assert.equal(first.inventoryRevision, second.inventoryRevision)
  assert.notEqual(await realpath(join(root, first.directory)), active)
  const evaluation = await execute(root, parseCommand("eval", ["--run", first.run])!)
  assert.equal(evaluation.status, "ok")
  assert.equal((evaluation.result as { status: string }).status, "pass")
  assert.equal(await realpath(join(root, "dist/site")), active)
  assert.equal(await readFile(join(root, ".docs-sdk/snapshot.json"), "utf8"), baseline)
  const marker = join(root, ".docs-sdk/cancel-test")
  const paused = spawn(process.execPath, [resolve("packages/cli/dist/cli.js"), "build", "--isolated", "--root", root],
    { env: { ...process.env, DOCS_TEST_BUILD_MARKER: marker }, stdio: "ignore" })
  const exit = once(paused, "exit")
  try {
    let started = false
    for (let i = 0; i < 200 && !started; i++) {
      started = await readFile(marker, "utf8").then(value => value === "started", () => false)
      if (!started) await delay(50)
    }
    assert.ok(started)
  } finally { paused.kill("SIGTERM"); await exit }
  assert.equal(await readFile(join(root, ".docs-sdk/snapshot.json"), "utf8"), baseline)
  const bad = await execute(root, { operation: "docs.build.isolated", input: { expectedSnapshot: "f".repeat(64) } })
  assert.notEqual(bad.status, "ok")
  assert.equal(await realpath(join(root, "dist/site")), active)
})
