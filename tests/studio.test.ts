import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import test from "node:test"
import { applyArchive, archivedPages, previewArchive } from "@docs-sdk-dev/node/internal/site-build"
import { studioHost } from "../packages/cli/src/studio.ts"

test("a Studio archive cannot break local links, remove a stale page or overwrite a later replacement", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-archive-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const file = "content/guide/later.md"
  const current = join(root, "content/guide/start.md")
  const later = join(root, file)
  const source = "# More\r\n\r\nKeep the line endings.\r\n"
  await mkdir(join(root, "content/guide"), { recursive: true })
  await writeFile(current, "# Start\n\n[Read this](/guide/later/)")
  await writeFile(later, source)
  await assert.rejects(previewArchive(root, file), /later/)
  await writeFile(current, "# Start")
  const plan = await previewArchive(root, file)
  assert.deepEqual(plan.removed, ["/guide/later/"])
  await writeFile(later, source + "Changed\n")
  await assert.rejects(applyArchive(root, file, plan.review), /Review/)
  await writeFile(later, source)
  assert.equal((await applyArchive(root, file, plan.review)).status, "archived")
  assert.equal((await applyArchive(root, file, plan.review)).status, "already-current")
  assert.deepEqual(await archivedPages(root), [{ file, review: plan.review }])
  await assert.rejects(previewArchive(root, "content/guide/start.md"))
  await writeFile(later, "# Different page")
  await assert.rejects(applyArchive(root, file, plan.review, true), /different page/)
  assert.equal(await readFile(later, "utf8"), "# Different page")
  await rm(later)
  assert.equal((await applyArchive(root, file, plan.review, true)).status, "restored")
  assert.equal((await applyArchive(root, file, plan.review, true)).status, "already-current")
  assert.equal(await readFile(later, "utf8"), source)
  assert.deepEqual(await archivedPages(root), [])
})

test("Studio binds execution permissions to the reviewed startup settings and never exposes command arguments", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-studio-settings-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const config = (secret: string) =>
    writeFile(
      join(root, "docs.autopilot.json"),
      JSON.stringify({
        schemaVersion: 1,
        mode: "markdown",
        include: ["."],
        agent: { command: [process.execPath, secret] },
        checks: [[process.execPath, secret]],
      }),
    )
  await config("fixture-argument")
  const host = await studioHost(root, { agent: true, allowExecute: true })
  const invoke = (action: string, input: unknown) =>
    host(action, input, new AbortController().signal)
  const authorized = JSON.stringify(await invoke("settings", {}))
  assert.match(authorized, /"permissions":\{"agent":true,"checks":true\}/)
  assert.doesNotMatch(authorized, /fixture-argument/)
  await config("new-argument")
  await assert.rejects(invoke("run", { agent: true }), /restart Studio/)
  await assert.rejects(invoke("run", { allowExecute: true }), /restart Studio/)
  await assert.rejects(invoke("run", { against: "/external" }), /advanced/)
})
