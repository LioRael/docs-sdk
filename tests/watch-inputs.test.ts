import assert from "node:assert/strict"
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { setTimeout as delay } from "node:timers/promises"
import { watchProjectInputs } from "../packages/node/src/watch-inputs.ts"

test("content writes and atomic directory updates publish the final inputs", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-watch-inputs-"))
  let stop: (() => void) | undefined
  t.after(async () => {
    stop?.()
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

  writeFileSync(page, "Interim title")
  writeFileSync(page, "Final title")
  await waitForBuilds(2)
  assert.deepEqual(built, ["Initial title", "Final title"])

  // Replace the watched directory in one turn, then continue editing files within it.
  const replacement = join(root, "replacement")
  mkdirSync(replacement)
  writeFileSync(join(replacement, "page.md"), "Moved title")
  renameSync(chapter, join(root, "archived"))
  renameSync(replacement, chapter)
  rmSync(join(root, "archived"), { recursive: true })
  await waitForBuilds(3)
  assert.equal(built.at(-1), "Moved title")

  await writeFile(page, "Edited replacement")
  await waitForBuilds(4)
  assert.equal(built.at(-1), "Edited replacement")
})
