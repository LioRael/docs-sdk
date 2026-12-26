import assert from "node:assert/strict"
import { lstatSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import { watchInputs, watchProjectInputs } from "../packages/node/src/watch-inputs.ts"

test("content writes and atomic directory updates publish the final inputs", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-watch-inputs-"))
  let stop: (() => Promise<void>) | undefined
  t.after(async () => {
    await stop?.()
    await rm(root, { recursive: true, force: true })
  })
  const chapter = join(root, "chapter")
  const page = join(chapter, "page.md")
  mkdirSync(chapter)
  writeFileSync(page, "Initial title")

  const built: string[] = []
  stop = await watchProjectInputs(root, async () => {
    built.push(await readFile(page, "utf8"))
  })
  async function waitForBuilds(count: number) {
    for (let attempt = 0; built.length < count && attempt < 400; attempt++) await delay(10)
    assert.equal(built.length, count)
  }

  assert.deepEqual(built, ["Initial title"])
  // A completed initial build does not prove the OS is delivering file events yet.
  for (let attempt = 0; built.at(-1) !== "Watcher ready" && attempt < 30; attempt++) {
    await writeFile(page, "Watcher ready")
    for (let poll = 0; built.at(-1) !== "Watcher ready" && poll < 10; poll++) await delay(10)
  }
  assert.equal(built.at(-1), "Watcher ready")
  const ready = built.length

  writeFileSync(page, "Interim title")
  writeFileSync(page, "Final title")
  await waitForBuilds(ready + 1)
  assert.deepEqual(built.slice(ready), ["Final title"])

  // Replace the watched directory in one turn, then continue editing files within it.
  const replacement = join(root, "replacement")
  const directoryIdentity = (path: string) =>
    [lstatSync(path, { bigint: true }), statSync(path, { bigint: true })].map(
      ({ ino, mtimeNs, birthtimeNs }) => [ino, mtimeNs, birthtimeNs].map(String),
    )
  const before = process.platform === "win32" ? directoryIdentity(chapter) : undefined
  mkdirSync(replacement)
  writeFileSync(join(replacement, "page.md"), "Moved title")
  renameSync(chapter, join(root, "archived"))
  renameSync(replacement, chapter)
  rmSync(join(root, "archived"), { recursive: true })
  try {
    await waitForBuilds(ready + 2)
  } catch (error) {
    if (before)
      t.diagnostic(
        JSON.stringify({
          before,
          after: directoryIdentity(chapter),
          built,
          current: await readFile(page, "utf8"),
        }),
      )
    throw error
  }
  assert.equal(built.at(-1), "Moved title")

  await writeFile(page, "Edited replacement")
  await waitForBuilds(ready + 3)
  assert.equal(built.at(-1), "Edited replacement")
})

test("atomic file replacement is observed without following external directory links", async (t) => {
  const base = await mkdtemp(join(tmpdir(), "docs-watch-links-"))
  let stop: (() => Promise<void>) | undefined
  t.after(async () => {
    await stop?.()
    await rm(base, { recursive: true, force: true })
  })

  const root = join(base, "project")
  const outside = join(base, "outside")
  await mkdir(root)
  await mkdir(outside)
  const page = join(root, "page.md")
  const externalPage = join(outside, "page.md")
  await writeFile(page, "Initial")
  await writeFile(externalPage, "External")
  await symlink(outside, join(root, "linked"), process.platform === "win32" ? "junction" : "dir")

  const built: string[] = []
  stop = await watchProjectInputs(root, async () => {
    built.push(await readFile(page, "utf8"))
  })

  const staged = join(base, "staged.md")
  await writeFile(staged, "Replacement")
  renameSync(staged, page)
  for (let poll = 0; built.at(-1) !== "Replacement" && poll < 400; poll++) await delay(10)
  assert.equal(built.at(-1), "Replacement")

  await delay(250)
  const settled = built.length
  await writeFile(externalPage, "Edited external page")
  const generated = join(root, "dist")
  await mkdir(generated)
  await writeFile(join(generated, "index.html"), "Generated page")
  await delay(350)
  assert.equal(built.length, settled)
})

test("editor requests join one watch notification and never wait on a closed watcher", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-watch-editor-"))
  let count = 0
  const watcher = watchInputs(
    root,
    () => true,
    () => count++,
  )
  t.after(async () => {
    watcher.close()
    await rm(root, { recursive: true, force: true })
  })
  watcher.refresh()
  await Promise.all([watcher.requestChange(), watcher.requestChange()])
  assert.equal(count, 1)
  await watcher.requestChange()
  assert.equal(count, 2)
  const pending = watcher.requestChange()
  watcher.close()
  await pending
  await watcher.requestChange()
  assert.equal(count, 2)
})

test("exhausted watches switch to polling without queuing another initial build", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-watch-limit-"))
  let attempts = 0
  let changes = 0
  const watcher = watchInputs(
    root,
    (path) => path === "page.md",
    () => {
      changes++
    },
    () => {
      attempts++
      throw Object.assign(new Error("Watch limit"), { code: "EMFILE" })
    },
  )
  t.after(async () => {
    watcher.close()
    await rm(root, { recursive: true, force: true })
  })
  await writeFile(join(root, "page.md"), "Initial")
  watcher.refresh()
  await writeFile(join(root, "ignored"), "Generated")
  watcher.poll()
  await delay(150)
  assert.equal(changes, 0)
  await writeFile(join(root, "page.md"), "Changed")
  for (let n = 0; !changes && n < 80; n++) await delay(25)
  assert.equal(changes, 1)
  assert.equal(attempts, 1)
})

async function watchWithPolling(root: string, value: "1" | "true", prepare: () => Promise<void>) {
  const previous = process.env.CHOKIDAR_USEPOLLING
  process.env.CHOKIDAR_USEPOLLING = value
  try {
    return await watchProjectInputs(root, prepare)
  } finally {
    if (previous === undefined) delete process.env.CHOKIDAR_USEPOLLING
    else process.env.CHOKIDAR_USEPOLLING = previous
  }
}

test("polling ignores generated output during the initial build", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-watch-idle-"))
  const output = join(root, ".docs-sdk")
  await mkdir(output)
  await writeFile(join(root, "page.md"), "Initial")
  let builds = 0
  const stop = await watchWithPolling(root, "1", async () => {
    await writeFile(join(output, "generated"), String(++builds))
  })
  t.after(async () => {
    await stop()
    await rm(root, { recursive: true, force: true })
  })

  await delay(600)
  assert.equal(builds, 1)
})

test("opt-in polling tracks only selected inputs, refreshes the selection and stops", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-watch-poll-"))
  let stop: (() => Promise<void>) | undefined
  t.after(async () => {
    await stop?.()
    await rm(root, { recursive: true, force: true })
  })
  const select = (include: string[]) =>
    writeFile(join(root, "docs.inputs.json"), JSON.stringify({ schemaVersion: 1, include }))
  const notes = join(root, "notes")
  const page = join(notes, "page.md")
  await mkdir(notes)
  await select([])
  let builds = 0
  stop = await watchWithPolling(root, "true", async () => {
    builds++
  })
  async function waitForBuilds(count: number) {
    for (let attempt = 0; builds < count && attempt < 400; attempt++) await delay(10)
    assert.equal(builds, count)
  }

  await writeFile(page, "Ignored")
  await delay(600)
  assert.equal(builds, 1)
  await select(["notes"])
  await waitForBuilds(2)
  await writeFile(page, "Changed")
  await waitForBuilds(3)
  await rm(page)
  await waitForBuilds(4)
  await mkdir(join(notes, "dist"))
  await writeFile(join(notes, "dist", "index.html"), "Generated")
  await delay(600)
  assert.equal(builds, 4)

  await stop()
  stop = undefined
  await writeFile(page, "After close")
  await delay(600)
  assert.equal(builds, 4)
})
