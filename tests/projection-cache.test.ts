import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { appendFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import test from "node:test"
import { promisify } from "node:util"
import { createProjectionCache, type Provenance } from "@docs-sdk-dev/core"
import { capture, loadProject, project } from "../packages/cli/src/project.ts"

const cli = resolve("packages/cli/dist/cli.js")
const run = promisify(execFile)
type Build = { buildRevision: string; inventoryRevision: string; projectionCache?: { hits: number; misses: number } }

async function build(root: string, command = cli, enabled = true): Promise<Build> {
  const { stdout } = await run(process.execPath, [command, "build", "--root", root], {
    env: { ...process.env, DOCS_SDK_PROJECTION_CACHE: enabled ? "on" : "off" },
  })
  return JSON.parse(stdout)
}

test("independent builds reuse verified projections and recover from a damaged cache", async t => {
  const workspace = resolve(".docs-sdk")
  await mkdir(workspace, { recursive: true })
  const root = await mkdtemp(resolve(workspace, "projections-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const pages = resolve(root, "content/pages/guide")
  await mkdir(pages, { recursive: true })
  await writeFile(resolve(pages, "first.md"), "# First\n\nRead [Target](./target.md#details).\n")
  await writeFile(resolve(pages, "target.md"), "# Target\n\n## Details\n\nOriginal text.\n")

  const cold = await build(root)
  assert.deepEqual(cold.projectionCache, { hits: 0, misses: 2 })
  assert.deepEqual(await build(root), { ...cold, projectionCache: { hits: 2, misses: 0 }, webCache: "hit" })
  await appendFile(resolve(pages, "target.md"), "\nA new paragraph.\n")
  const edited = await build(root)
  assert.deepEqual(edited.projectionCache, { hits: 1, misses: 1 })
  assert.notEqual(edited.buildRevision, cold.buildRevision)

  await writeFile(resolve(pages, "target.md"), "---\nslug: renamed\n---\n# Target\n\n## Details\n\nOriginal text.\n")
  const rerouted = await build(root)
  assert.deepEqual(rerouted.projectionCache, { hits: 0, misses: 2 })
  assert.match(await readFile(resolve(root, "dist/site/content/guide/first/index.md"), "utf8"), /\[Target\]\(\/guide\/renamed\/#details\)/)

  const cache = resolve(root, ".docs-sdk/cache/projections/v1.json")
  await appendFile(cache, "damaged")
  const repaired = await build(root)
  assert.deepEqual(repaired.projectionCache, { hits: 0, misses: 2 })
  assert.equal(repaired.inventoryRevision, rerouted.inventoryRevision)
  assert.deepEqual((await build(root)).projectionCache, { hits: 2, misses: 0 })
  const independent = await build(root, cli, false)
  assert.equal(independent.projectionCache, undefined)
  assert.equal(independent.inventoryRevision, repaired.inventoryRevision)
})

test("a change in the installed compiler bytes invalidates the persistent projection cache", async t => {
  const workspace = resolve(".docs-sdk")
  await mkdir(workspace, { recursive: true })
  const root = await mkdtemp(resolve(workspace, "projection-compiler-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(resolve(root, "content/pages/guide/example.md"), "# Example\n\nRead this.\n")
  const host = resolve(root, ".docs-sdk/host")
  await mkdir(host, { recursive: true })
  await cp("packages/cli/dist", resolve(host, "dist"), { recursive: true })
  for (const name of ["package.json", "config-inputs.mjs"]) await cp(resolve("packages/cli", name), resolve(host, name))
  const core = resolve(host, "node_modules/@docs-sdk-dev/core")
  await mkdir(core, { recursive: true })
  await cp("packages/core/dist", resolve(core, "dist"), { recursive: true })
  await cp("packages/core/package.json", resolve(core, "package.json"))
  const command = resolve(host, "dist/cli.js")
  assert.deepEqual((await build(root, command)).projectionCache, { hits: 0, misses: 1 })
  assert.deepEqual((await build(root, command)).projectionCache, { hits: 1, misses: 0 })
  await appendFile(resolve(core, "dist/markdown.js"), "\n// Changed installed compiler bytes.\n")
  assert.deepEqual((await build(root, command)).projectionCache, { hits: 0, misses: 1 })
})

test("a remounted page cannot reuse a projection resolving a different Git origin", async t => {
  const workspace = resolve(".docs-sdk")
  await mkdir(workspace, { recursive: true })
  const root = await mkdtemp(resolve(workspace, "projection-origin-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const page = "content/pages/guide/first.md"
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(resolve(root, page), "# Image\n\n![Diagram](./image.svg)\n")
  await mkdir(resolve(root, "public"))
  await writeFile(resolve(root, "public/one.svg"), "<svg/>")
  await writeFile(resolve(root, "public/two.svg"), "<svg/>")
  const snapshot = await capture(root)
  const definition = await loadProject(root, snapshot)
  const origin = (source: string, path: string): Provenance["git"] => ({ source, path, commit: "c", ownership: "upstream" })
  snapshot.files.get("public/one.svg")!.git = origin("one", "guide/image.svg")
  snapshot.files.get("public/two.svg")!.git = origin("two", "guide/image.svg")
  const projections = createProjectionCache()
  snapshot.files.get(page)!.git = origin("one", "guide/first.md")
  const [first] = await project(snapshot, definition, undefined, projections).compile()
  assert.match(first!.sections[0]!.artifacts[0]!.html, /src="\/one\.svg"/)
  snapshot.files.get(page)!.git = origin("two", "guide/first.md")
  const [second] = await project(snapshot, definition, undefined, projections).compile()
  assert.match(second!.sections[0]!.artifacts[0]!.html, /src="\/two\.svg"/)
  assert.deepEqual(projections.stats(), { hits: 0, misses: 2, size: 2 })
})
