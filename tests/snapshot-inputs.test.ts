import assert from "node:assert/strict"
import test from "node:test"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { createRequire } from "node:module"
import { execFileSync } from "node:child_process"
import {
  capture,
  createPageAssemblyCache,
  editSnapshotInputs,
  loadProject,
  materializeSnapshot,
  project,
} from "../packages/node/src/project.ts"

test("batched snapshots retain source order and stage the captured bytes after edits", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/snapshot-batches-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const source = join(root, "source")
  const staged = join(root, "staged")
  const pages = join(source, "content/pages")
  await mkdir(pages, { recursive: true })
  await mkdir(join(source, "public"))
  await mkdir(staged)
  const paths = Array.from(
    { length: 34 },
    (_, index) => `content/pages/page-${String(index).padStart(2, "0")}.md`,
  )
  for (const [index, path] of paths.entries())
    await writeFile(join(source, path), "# Captured" + " content".repeat(index))
  const asset = Buffer.from([0, 255, 83, 128, 0])
  await writeFile(join(source, "public/sample.bin"), asset)

  const snapshot = await capture(source)
  assert.deepEqual([...snapshot.files.keys()], [...paths, "public/sample.bin"])
  await writeFile(join(source, paths[0]!), "# Changed")
  await rm(join(source, paths[16]!))
  assert.notEqual((await capture(source)).revision, snapshot.revision)

  await materializeSnapshot(staged, snapshot)
  assert.equal((await capture(staged)).revision, snapshot.revision)
  assert.equal(await readFile(join(staged, paths[0]!), "utf8"), "# Captured")
  assert.deepEqual(await readFile(join(staged, "public/sample.bin")), asset)

  const newPage = "content/pages/guide/start.md"
  const sibling = "content/pages/guide-extra.md"
  const newAsset = "public/next.bin"
  const candidate = editSnapshotInputs(snapshot, [
    ["public/sample.bin", null],
    [newAsset, asset],
    [sibling, "# Sibling"],
    [newPage, "# Guide"],
    [paths[16]!, null],
  ])
  assert.equal(candidate.publicAssets.has("public/sample.bin"), false)
  assert.deepEqual(candidate.publicAssets.get(newAsset), asset)
  assert.equal(snapshot.files.has(paths[16]!), true)
  assert.equal(snapshot.files.has(newPage), false)
  const next = join(root, "candidate")
  await mkdir(next)
  await materializeSnapshot(next, candidate)
  const captured = await capture(next)
  assert.equal(candidate.revision, captured.revision)
  assert.deepEqual([...candidate.files.keys()], [...captured.files.keys()])
  const deletion = editSnapshotInputs(candidate, [[newAsset, null]])
  assert.notEqual(deletion.revision, candidate.revision)
  assert.equal(deletion.publicAssets.size, 0)
})

test("scoped project snapshots prune unrelated files and check local config imports against the capture", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/scoped-inputs-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const dir of ["content", "shared", "notes"]) await mkdir(join(root, dir))
  const put = (file: string, text: string) => writeFile(join(root, file), text)
  const select = (...include: string[]) =>
    put("docs.inputs.json", JSON.stringify({ schemaVersion: 1, include }))
  await put(
    "docs.config.ts",
    'import { title } from "./shared/site.ts"; export const site = { title }; export const collections = () => ({})\nexport default { site, collections: Object.values(collections()) }\n',
  )
  await put("shared/site.ts", 'export const title = "One"')
  await put("notes/idea.md", "unrelated")
  assert.ok((await capture(root)).files.has("notes/idea.md"))
  await select()
  const incomplete = await capture(root)
  assert.equal(incomplete.files.has("shared/site.ts"), false)
  await assert.rejects(loadProject(root, incomplete), {
    code: "DOCS_SNAPSHOT_INPUT",
    location: { source: "shared/site.ts" },
  })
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
  await rm(join(root, "shared/site.ts"))
  await assert.rejects(loadProject(root, next), {
    code: "DOCS_PLAN_STALE",
    location: { source: "shared/site.ts" },
  })
  await put("shared/site.ts", 'export const title = "Two"')
  assert.equal((await loadProject(root, next)).site?.title, "Two")
  await select("../shared")
  await assert.rejects(capture(root), { code: "DOCS_SNAPSHOT_INPUT" })
})

for (const scoped of [false, true])
  test(`a restored project revision cannot reuse module exports from a rejected load (scoped=${scoped})`, async (t) => {
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(join(process.cwd(), ".docs-sdk/restored-module-"))
    t.after(() => rm(root, { recursive: true, force: true }))
    await mkdir(join(root, "content"))
    await writeFile(join(root, "package.json"), '{"type":"module"}')
    await writeFile(
      join(root, "docs.config.ts"),
      'import { title } from "./content/settings.ts"; export const site = { title }; export const collections = () => ({})\nexport default { site, collections: Object.values(collections()) }\n',
    )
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

test("a configuration helper cannot supply stale exports by restoring the file during evaluation", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/transient-module-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  await writeFile(
    join(root, "docs.config.ts"),
    'import { title } from "./content/settings.mts"; export default { site: { title } }',
  )
  const helper = join(root, "content/settings.mts")
  const original = 'export const title = "Captured"'
  await writeFile(helper, original)
  const snapshot = await capture(root)
  const changed = `
    import { writeFileSync } from "node:fs"
    writeFileSync(new URL("./settings.mts", import.meta.url), ${JSON.stringify(original)})
    export const title = "Transient"
  `
  await writeFile(helper, changed)
  await assert.rejects(loadProject(root, snapshot), {
    code: "DOCS_PLAN_STALE",
    location: { source: "content/settings.mts" },
  })
  assert.equal(await readFile(helper, "utf8"), changed)
  await writeFile(helper, original)
  assert.equal((await loadProject(root, snapshot)).site?.title, "Captured")
})

function freshSiteTitle(root: string) {
  return execFileSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "--input-type=module",
      "--eval",
      `
    import { capture, loadProject } from "./packages/node/src/project.ts"
    const root = process.argv[1]
    process.stdout.write((await loadProject(root, await capture(root))).site.title)
  `,
      root,
    ],
    { encoding: "utf8" },
  )
}

test("a TypeScript CommonJS helper is verified before tsx runs it", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/cts-config-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await writeFile(
    join(root, "docs.config.ts"),
    'import settings from "./content/settings.cts"; export default { site: settings }',
  )
  const helper = join(root, "content/settings.cts")
  const original = 'const title: string = "Captured"; module.exports = { title }'
  await writeFile(helper, original)
  const snapshot = await capture(root)
  const changed = `
    require("node:fs").writeFileSync(__filename, ${JSON.stringify(original)})
    const title: string = "Transient"
    module.exports = { title }
  `
  await writeFile(helper, changed)
  await assert.rejects(loadProject(root, snapshot), {
    code: "DOCS_PLAN_STALE",
    location: { source: "content/settings.cts" },
  })
  assert.equal(await readFile(helper, "utf8"), changed)
  await writeFile(helper, original)
  assert.equal((await loadProject(root, snapshot)).site?.title, "Captured")
  await writeFile(helper, original.replace("Captured", "Updated"))
  await assert.rejects(loadProject(root, await capture(root)), {
    code: "DOCS_PLAN_STALE",
    location: { source: "content/settings.cts" },
    message: /Start a fresh Docs host/,
  })
  assert.equal(freshSiteTitle(root), "Updated")
})

test("a CommonJS configuration import keeps its exports and native require APIs", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/commonjs-config-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await writeFile(
    join(root, "docs.config.ts"),
    'import settings from "./content/settings.cjs"; export default { site: settings }',
  )
  await writeFile(join(root, "content/label.cjs"), 'module.exports = "Captured"')
  const helper = join(root, "content/settings.cjs")
  const original = `
    if (!require.cache || !require.extensions || !require.resolve("./label.cjs")) throw new Error("Missing CommonJS APIs")
    module.exports = { title: require("./label.cjs") }
  `
  await writeFile(helper, original)
  const snapshot = await capture(root)
  const changed = `
    require("node:fs").writeFileSync(__filename, ${JSON.stringify(original)})
    module.exports = { title: "Transient" }
  `
  await writeFile(helper, changed)
  await assert.rejects(loadProject(root, snapshot), {
    code: "DOCS_PLAN_STALE",
    location: { source: "content/settings.cjs" },
  })
  assert.equal(await readFile(helper, "utf8"), changed)
  await writeFile(helper, original)
  assert.equal((await loadProject(root, snapshot)).site?.title, "Captured")
  const require = createRequire(helper)
  const hostSettings = require("./settings.cjs") as unknown
  const paths = [require.resolve("./settings.cjs"), require.resolve("./label.cjs")]
  t.after(() => {
    for (const path of paths) delete require.cache[path]
  })
  await writeFile(join(root, "content/label.cjs"), 'module.exports = "Updated"')
  await assert.rejects(loadProject(root, snapshot), {
    code: "DOCS_PLAN_STALE",
    location: { source: "content/label.cjs" },
  })
  await assert.rejects(loadProject(root, await capture(root)), {
    code: "DOCS_PLAN_STALE",
    location: { source: "content/label.cjs" },
    message: /Start a fresh Docs host/,
  })
  assert.equal(require("./settings.cjs"), hostSettings)
  await writeFile(
    helper,
    original.replace('require("./label.cjs") }', 'require("./label.cjs") + " directly" }'),
  )
  await assert.rejects(loadProject(root, await capture(root)), {
    code: "DOCS_PLAN_STALE",
    location: { source: "content/settings.cjs" },
    message: /Start a fresh Docs host/,
  })
  assert.equal(freshSiteTitle(root), "Updated directly")
})

test("captured deployment inputs drive configuration, Provider reuse and published impact", async (t) => {
  const { buildSite } = await import("../packages/cli/src/operations.ts")
  const { impact } = await import("../packages/cli/src/impact.ts")
  const { readFile } = await import("node:fs/promises")
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/deployment-inputs-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const name = "DOCS_TEST_AUDIENCE"
  const original = process.env[name]
  t.after(() => {
    if (original === undefined) delete process.env[name]
    else process.env[name] = original
  })
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(join(root, "content/pages/guide/start.md"), "# Start")
  await writeFile(
    join(root, "docs.inputs.json"),
    JSON.stringify({ schemaVersion: 1, include: [], environment: [name] }),
  )
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await writeFile(
    join(root, "docs.config.ts"),
    `import { inlineSource } from "@docs-sdk-dev/core/sources";
import { defineSource } from "@docs-sdk-dev/core/sources"

    function configureProject({ environment }) {
      if (!Object.isFrozen(environment)) throw new Error("Mutable configuration input")
      const value = environment.DOCS_TEST_AUDIENCE
      return { collections: () => ({ edition: ({...{
          id: "edition", scope: "edition", template: { id: "edition", source: "docs.config.ts",
            sections: [{ id: "body", build: () => ({ markdown: "Audience edition" }) }] },
          from: defineSource({
            sourceId: "edition", inputs: [], cache: { version: "1", inputs: "context" },
            load: () => ({ records: [{ id: "index", title: "Edition " + (value?.charAt(0) || "default"), data: {} }] }),
          })
        }}) }), site: { title: value ? "Audience " + value.length : "Welcome" },
        sources: [defineSource({ sourceId: "audience", implementationRevision: "1", inputs: [], cache: { version: "1", inputs: "context" }, load() {
          return { facts: [{ type: "record", id: "record:audience", data: value?.length ?? null, provenance: [] }] }
        } })] }
    }

export default (context) => { const config = configureProject(context); return { ...config, collections: Object.values(config.collections()) } }
`,
  )
  const { createSourceCache } = await import("@docs-sdk-dev/node/sources")
  const cache = createSourceCache()
  const read = async (snapshot: Awaited<ReturnType<typeof capture>>) =>
    (await loadProject(root, snapshot, undefined, false, { sourceCache: cache.begin() }))
      .entities?.[0]?.data
  delete process.env[name]
  const absent = await capture(root)
  process.env[name] = ""
  const empty = await capture(root)
  process.env[name] = "host-setting-for-the-first-publication"
  assert.notEqual(empty.revision, absent.revision)
  assert.equal(await read(absent), null)
  assert.equal(await read(empty), 0)
  const first = await capture(root)
  assert.equal(await read(first), process.env[name]!.length)
  const assemblies = createPageAssemblyCache()
  const edition = async () => {
    const snapshot = await capture(root)
    const definition = await loadProject(root, snapshot, undefined, false, {
      sourceCache: cache.begin(),
    })
    const docs = await project(snapshot, definition, undefined, undefined, assemblies).compile()
    return docs.find((doc) => doc.identity.scope === "edition")!.title
  }
  assert.equal(await edition(), "Edition h")
  assert.equal(await edition(), "Edition h")
  process.env[name] = "x" + process.env[name]!.slice(1)
  assert.equal(await edition(), "Edition x")
  assert.deepEqual(assemblies.collectionStats(), { reused: 1, compiled: 2 })
  process.env[name] = first.environment!.values[name]!
  const build = await buildSite(root)
  const manifestText = await readFile(join(root, "dist/site/manifest.json"), "utf8")
  assert.ok(!manifestText.includes(process.env[name]!))
  assert.equal(JSON.parse(manifestText).snapshot.environmentRevision, first.environment!.revision)
  // The project uses only the first character and length, so this edit changes the declared input alone.
  process.env[name] = "host-setting-for-the-other-publication"
  for (const options of [{}, { against: "dist/site" }]) {
    const result = await impact(root, options)
    assert.equal(result.mode, "semantic")
    assert.equal(result.environmentChanged, true)
    assert.deepEqual(result.changes, [])
    assert.deepEqual(result.documents, [])
    assert.deepEqual(result.entities, {})
    assert.equal(result.recommendation, "rebuild-all")
    assert.ok(!JSON.stringify(result).includes(process.env[name]!))
  }
  process.env[name] = "updated"
  assert.equal(await read(await capture(root)), 7)
  assert.equal(await read(first), first.environment!.values[name]!.length)
  for (const options of [{}, { against: "dist/site" }, { mode: "files" as const }]) {
    const result = await impact(root, options)
    assert.equal(result.environmentChanged, true)
    assert.equal(result.recommendation, "rebuild-all")
  }
  assert.notEqual((await buildSite(root)).buildRevision, build.buildRevision)
  assert.equal((await impact(root)).recommendation, "none")
  for (const invalid of [[name, name], ["BAD-NAME"], name]) {
    await writeFile(
      join(root, "docs.inputs.json"),
      JSON.stringify({ schemaVersion: 1, include: [], environment: invalid }),
    )
    await assert.rejects(capture(root), { code: "DOCS_SNAPSHOT_INPUT" })
  }
})
