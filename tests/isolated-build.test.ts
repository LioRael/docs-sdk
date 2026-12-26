import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { setTimeout as delay } from "node:timers/promises"
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import test from "node:test"
import { execute, parseCommand } from "@docs-sdk-dev/cli"
import { serveDev } from "../packages/cli/src/dev.ts"

test(
  "stopping Studio during a rebuild finishes publication and releases its lock",
  {
    skip: process.platform === "win32",
  },
  async (t) => {
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/studio-stop-"))
    t.after(() => rm(root, { recursive: true, force: true }))
    await mkdir(join(root, "content/pages"), { recursive: true })
    await mkdir(join(root, ".docs-sdk"))
    const file = join(root, "content/pages/start.md")
    await writeFile(file, "# Before\n")
    // Signal the real CLI at exactly the second exclusive lock acquisition.
    // Polling this short window from the parent would race fast filesystems.
    const hook = join(root, ".docs-sdk/stop.mjs")
    await writeFile(
      hook,
      `import fs from "node:fs/promises"
import { syncBuiltinESMExports } from "node:module"
const open = fs.open
let publications = 0
fs.open = async function(path, ...args) {
  const file = await open.call(this, path, ...args)
  if (String(path).endsWith("/.docs-sdk/publication.lock") && args[0] === "wx" && ++publications === 2) {
    process.kill(process.pid, "SIGTERM")
    await new Promise(done => setImmediate(done))
  }
  return file
}
syncBuiltinESMExports()`,
    )
    const child = spawn(
      process.execPath,
      [
        "--import",
        hook,
        resolve("packages/cli/dist/cli.js"),
        "studio",
        "--root",
        root,
        "--port",
        "0",
      ],
      {
        stdio: ["ignore", "ignore", "pipe"],
        timeout: 45_000,
        killSignal: "SIGKILL",
      },
    )
    const closed = once(child, "close")
    let log = ""
    let saved = false
    for await (const chunk of child.stderr) {
      log += String(chunk)
      if (!saved && log.includes("Docs Studio at ")) {
        saved = true
        await writeFile(file, "# After\n")
      }
    }
    assert.deepEqual(await closed, [143, null], log)
    assert.equal(saved, true, log)
    await assert.rejects(readFile(join(root, ".docs-sdk/publication.lock")), { code: "ENOENT" })
    assert.match(await readFile(join(root, "dist/site/start/index.html"), "utf8"), /<h1[^>]*>After/)
  },
)

test("independent builds and retrieval evaluation keep the active dev publication and baseline stable", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/parallel-check-"))
  let dev: Awaited<ReturnType<typeof serveDev>> | undefined
  t.after(async () => {
    try {
      await dev?.close()
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await mkdir(join(root, "content/evals"), { recursive: true })
  const file = join(root, "content/pages/guide/start.md")
  await writeFile(
    file,
    "# Start\n\n## Operational checklist\n\nVerify the release before shipping.\n",
  )
  await writeFile(
    join(root, "content/evals/retrieval.json"),
    JSON.stringify({
      schemaVersion: 1,
      questions: [
        {
          id: "release",
          question: "Operational checklist",
          expect: { section: "section:guide/start#body" },
        },
      ],
    }),
  )
  // An external marker lets the test cancel an actual CLI process during project loading.
  await writeFile(
    join(root, "docs.config.ts"),
    `import { access, writeFile } from "node:fs/promises"
export default async () => {
  if (process.env.DOCS_TEST_BUILD_MARKER) {
    await writeFile(process.env.DOCS_TEST_BUILD_MARKER, "started")
    while (!(await access(process.env.DOCS_TEST_BUILD_MARKER + ".release").then(() => true, () => false)))
      await new Promise(done => setTimeout(done, 25))
  }
  return {}
}`,
  )
  dev = await serveDev(root, { port: 0, log() {} })
  const active = await realpath(join(root, "dist/site"))
  const baseline = await readFile(join(root, ".docs-sdk/snapshot.json"), "utf8")
  const build = (profile = false) =>
    execute(root, parseCommand("build", profile ? ["--isolated", "--profile"] : ["--isolated"])!)
  const [a, b, check] = await Promise.all([
    build(true),
    build(),
    execute(root, parseCommand("check", [])!),
  ])
  assert.deepEqual([a.status, b.status, check.status], ["ok", "ok", "ok"])
  const first = a.result as {
    directory: string
    inventoryRevision: string
    run: string
    phasesMs?: Record<string, number>
  }
  const second = b.result as typeof first
  assert.ok(first.phasesMs)
  assert.deepEqual(Object.keys(first.phasesMs), [
    "capture",
    "openCaches",
    "loadProject",
    "compile",
    "publish",
    "commitCaches",
  ])
  assert.ok(Object.values(first.phasesMs).every((ms) => Number.isFinite(ms) && ms >= 0))
  assert.equal(second.phasesMs, undefined)
  assert.notEqual(first.run, second.run)
  assert.equal(first.inventoryRevision, JSON.parse(baseline).inventoryRevision)
  assert.equal(first.inventoryRevision, second.inventoryRevision)
  assert.notEqual(await realpath(join(root, first.directory)), active)
  const evaluation = await execute(root, parseCommand("eval", ["--run", first.run])!)
  assert.equal(evaluation.status, "ok")
  assert.equal((evaluation.result as { status: string }).status, "pass")
  assert.equal(await realpath(join(root, "dist/site")), active)
  assert.equal(await readFile(join(root, ".docs-sdk/snapshot.json"), "utf8"), baseline)
  // Eval reads a pinned dataset without running project code. Gate only its exact input read.
  const hook = join(root, ".docs-sdk/pause-eval.mjs")
  await writeFile(
    hook,
    `import fs from "node:fs/promises"
import { syncBuiltinESMExports } from "node:module"
const read = fs.readFile
fs.readFile = async function(path, ...args) {
  if (path === process.env.DOCS_TEST_EVAL_DATASET) {
    await fs.writeFile(process.env.DOCS_TEST_BUILD_MARKER, "started")
    await new Promise(() => setInterval(() => {}, 1000))
  }
  return read.call(this, path, ...args)
}
syncBuiltinESMExports()`,
  )
  for (const [name, ...args] of [
    ["build", "--isolated"],
    ["check"],
    ["eval", "--run", first.run],
  ]) {
    const marker = join(root, ".docs-sdk/cancel-" + name)
    const paused = spawn(
      process.execPath,
      [
        ...(name === "eval" ? ["--import", hook] : []),
        resolve("packages/cli/dist/cli.js"),
        name!,
        ...args,
        "--root",
        root,
      ],
      {
        env: {
          ...process.env,
          DOCS_TEST_BUILD_MARKER: marker,
          DOCS_TEST_EVAL_DATASET: join(await realpath(root), "content/evals/retrieval.json"),
        },
        stdio: "ignore",
      },
    )
    const exit = once(paused, "exit")
    try {
      for (let i = 0; i < 900 && !(await readFile(marker, "utf8").catch(() => "")); i++)
        await delay(50)
      assert.equal(await readFile(marker, "utf8"), "started", name)
    } finally {
      paused.kill("SIGTERM")
      await exit
    }
    assert.equal(await realpath(join(root, "dist/site")), active)
    assert.equal(await readFile(join(root, ".docs-sdk/snapshot.json"), "utf8"), baseline)
  }
  const bad = await execute(root, {
    operation: "docs.build.isolated",
    input: { expectedSnapshot: "f".repeat(64) },
  })
  assert.notEqual(bad.status, "ok")
  assert.equal(await realpath(join(root, "dist/site")), active)
  // Hold a second private build after capture, edit a source, and allow dev to publish the edit.
  const gate = join(root, ".docs-sdk/edit-test")
  const racing = spawn(
    process.execPath,
    [resolve("packages/cli/dist/cli.js"), "build", "--isolated", "--root", root],
    { env: { ...process.env, DOCS_TEST_BUILD_MARKER: gate }, stdio: ["ignore", "pipe", "pipe"] },
  )
  let report = ""
  for (const stream of [racing.stdout, racing.stderr])
    stream.on("data", (chunk) => {
      report += chunk
    })
  const finished = once(racing, "exit")
  try {
    for (let i = 0; i < 900 && !(await readFile(gate, "utf8").catch(() => "")); i++) await delay(50)
    assert.equal(await readFile(gate, "utf8"), "started")
    await writeFile(file, "# Start\n\n## Operational checklist\n\nReview the signed release.\n")
    await writeFile(gate + ".release", "continue")
    assert.notEqual((await finished)[0], 0)
    assert.match(report, /Sources changed during build/)
  } finally {
    if (racing.exitCode === null && racing.signalCode === null) racing.kill("SIGTERM")
    await finished
  }
  for (let i = 0; i < 900 && (await realpath(join(root, "dist/site"))) === active; i++)
    await delay(50)
  assert.match(
    await readFile(join(root, "dist/site/guide/start/index.html"), "utf8"),
    /Review the signed release/,
  )
  assert.match(
    await readFile(join(root, first.directory, "guide/start/index.html"), "utf8"),
    /Verify the release before shipping/,
  )
  assert.equal((await execute(root, parseCommand("eval", ["--run", first.run])!)).status, "ok")
})
