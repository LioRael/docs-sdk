import assert from "node:assert/strict"
import test from "node:test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { capture, loadProject } from "../packages/cli/src/project.ts"

test("scoped project snapshots prune unrelated files and check local config imports against the capture", async t => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/scoped-inputs-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const dir of ["content", "shared", "notes"]) await mkdir(join(root, dir))
  const put = (file: string, text: string) => writeFile(join(root, file), text)
  const select = (...include: string[]) => put("docs.inputs.json", JSON.stringify({ schemaVersion: 1, include }))
  await put("content/project.ts", 'import { title } from "../shared/site.ts"; export const site = { title }; export const collections = () => ({})')
  await put("shared/site.ts", 'export const title = "One"')
  await put("notes/idea.md", "unrelated")
  assert.ok((await capture(root)).files.has("notes/idea.md"))
  await select()
  const incomplete = await capture(root)
  assert.equal(incomplete.files.has("shared/site.ts"), false)
  await assert.rejects(loadProject(root, incomplete), { code: "DOCS_SNAPSHOT_INPUT", location: { source: "shared/site.ts" } })
  await select("shared/site.ts")
  const first = await capture(root)
  await put("notes/idea.md", "independent update")
  assert.equal((await capture(root)).revision, first.revision)
  assert.equal((await loadProject(root, first)).site?.title, "One")
  await put("shared/site.ts", 'export const title = "Two"')
  await assert.rejects(loadProject(root, first), { code: "DOCS_PLAN_STALE" })
  const next = await capture(root)
  assert.notEqual(next.revision, first.revision)
  assert.equal((await loadProject(root, next)).site?.title, "Two")
  await select("../shared")
  await assert.rejects(capture(root), { code: "DOCS_SNAPSHOT_INPUT" })
})

for (const scoped of [false, true]) test(`a restored project revision cannot reuse module exports from a rejected load (scoped=${scoped})`, async t => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/restored-module-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await writeFile(join(root, "content/project.ts"), 'import { title } from "./settings.ts"; export const site = { title }; export const collections = () => ({})')
  if (scoped) await writeFile(join(root, "docs.inputs.json"), '{"schemaVersion":1,"include":[]}')
  const helper = join(root, "content/settings.ts")
  const original = 'export const title = "Captured"'
  await writeFile(helper, original)
  const snapshot = await capture(root)
  await writeFile(helper, 'export const title = "Transient"')
  await assert.rejects(loadProject(root, snapshot), { code: "DOCS_PLAN_STALE" })
  await writeFile(helper, original)
  assert.equal((await loadProject(root, snapshot)).site?.title, "Captured")
})
