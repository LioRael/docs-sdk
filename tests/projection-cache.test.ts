import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import {
  appendFile,
  cp,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  stat,
  utimes,
  writeFile,
} from "node:fs/promises"
import { resolve } from "node:path"
import test from "node:test"
import { promisify } from "node:util"
import { createProjectionCache, type Provenance } from "@docs-sdk-dev/core"
import { capture, loadProject, project } from "../packages/node/src/project.ts"
import { openBuildCache } from "../packages/node/src/projection-cache.ts"
import type { DevBuildReply } from "../packages/site/src/dev-builder.ts"

const cli = resolve("packages/cli/dist/cli.js")
const run = promisify(execFile)
type CacheStats = { hits: number; misses: number }
type Build = {
  buildRevision: string
  inventoryRevision: string
  projectionCache?: CacheStats
  searchTextCache?: CacheStats
  semanticShardCache?: CacheStats
}

async function build(root: string, command = cli, enabled = true, indexes = false): Promise<Build> {
  const { stdout } = await run(process.execPath, [command, "build", "--root", root], {
    env: {
      ...process.env,
      DOCS_SDK_PROJECTION_CACHE: enabled ? "on" : "off",
      DOCS_SDK_INDEX_CACHE: indexes ? "on" : "off",
    },
  })
  return JSON.parse(stdout) as Build
}

test("independent builds reuse verified projections and recover from a damaged cache", async (t) => {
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
  assert.deepEqual(await build(root), {
    ...cold,
    projectionCache: { hits: 2, misses: 0 },
    webCache: "hit",
  })
  await appendFile(resolve(pages, "target.md"), "\nA new paragraph.\n")
  const edited = await build(root)
  assert.deepEqual(edited.projectionCache, { hits: 1, misses: 1 })
  assert.notEqual(edited.buildRevision, cold.buildRevision)

  await writeFile(
    resolve(pages, "target.md"),
    "---\nslug: renamed\n---\n# Target\n\n## Details\n\nOriginal text.\n",
  )
  const rerouted = await build(root)
  assert.deepEqual(rerouted.projectionCache, { hits: 0, misses: 2 })
  assert.match(
    await readFile(resolve(root, "dist/site/content/guide/first/index.md"), "utf8"),
    /\[Target\]\(\/guide\/renamed\/#details\)/,
  )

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

test("independent builds reuse search text and complete semantic shards", async (t) => {
  const workspace = resolve(".docs-sdk")
  await mkdir(workspace, { recursive: true })
  const root = await mkdtemp(resolve(workspace, "indexes-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const pages = resolve(root, "content/pages/guide")
  const config = resolve(root, "docs.config.ts")
  const page = resolve(pages, "first.md")
  const updateConfig = (searchCode: string, order: number) =>
    writeFile(
      config,
      `export default {
    site: { searchCode: ${JSON.stringify(searchCode)} },
    relations: [{ source: "document:guide/first", type: "references", target: "document:guide/target", provenance: [], order: ${order} }],
  }`,
    )
  const cached = () => build(root, cli, false, true)
  const content = "Original text.\n\n```text\nuniquefencedterm\n```\n"
  await mkdir(pages, { recursive: true })
  await writeFile(page, "# First\n\n" + content)
  await writeFile(resolve(pages, "target.md"), "# Target\n\nIndependent text.\n")
  await writeFile(resolve(pages, "third.md"), "# Third\n\nUnaffected text.\n")
  await updateConfig("exclude", 0)

  const cold = await cached()
  assert.deepEqual(cold.searchTextCache, { hits: 0, misses: 3 })
  assert.deepEqual(cold.semanticShardCache, { hits: 0, misses: 3 })
  const warm = await cached()
  assert.deepEqual(warm.searchTextCache, { hits: 3, misses: 0 })
  assert.deepEqual(warm.semanticShardCache, { hits: 3, misses: 0 })
  assert.equal(warm.inventoryRevision, cold.inventoryRevision)

  await writeFile(page, "---\nslug: renamed\n---\n# New title\n\n" + content)
  const rerouted = await cached()
  assert.deepEqual(rerouted.searchTextCache, { hits: 3, misses: 0 })
  const search = async () =>
    (
      JSON.parse(await readFile(resolve(root, "dist/site/search.json"), "utf8")) as {
        entries: { route: string; title: string; terms: Record<string, number> }[]
      }
    ).entries
  assert.ok(
    (await search()).some(
      (entry: { route: string; title: string }) =>
        entry.route === "/guide/renamed/#body" && entry.title === "New title",
    ),
  )

  await appendFile(page, "\nA new paragraph.\n")
  assert.deepEqual((await cached()).searchTextCache, { hits: 2, misses: 1 })
  await updateConfig("exclude", 1)
  assert.deepEqual((await cached()).semanticShardCache, { hits: 1, misses: 2 })

  await updateConfig("include", 1)
  const policy = await cached()
  assert.deepEqual(policy.searchTextCache, { hits: 0, misses: 3 })
  assert.ok(
    (await search()).some(
      (entry: { terms: Record<string, number> }) => entry.terms.uniquefencedterm,
    ),
  )
  await appendFile(resolve(root, ".docs-sdk/cache/semantic-shards/v1.json"), "damaged")
  const recovered = await cached()
  assert.deepEqual(recovered.searchTextCache, { hits: 3, misses: 0 })
  assert.deepEqual(recovered.semanticShardCache, { hits: 0, misses: 3 })
  assert.equal(recovered.inventoryRevision, policy.inventoryRevision)

  const uncached = await build(root, cli, false)
  assert.equal(uncached.searchTextCache, undefined)
  assert.equal(uncached.semanticShardCache, undefined)
  assert.equal(uncached.inventoryRevision, recovered.inventoryRevision)
})

test("a byte-bounded cache persists recent entries when the complete cache exceeds the limit", async (t) => {
  const workspace = resolve(".docs-sdk")
  await mkdir(workspace, { recursive: true })
  const root = await mkdtemp(resolve(workspace, "cache-byte-budget-"))
  t.after(() => rm(root, { force: true, recursive: true }))
  const open = () =>
    openBuildCache(root, "fixtures", (value): value is string => typeof value === "string")
  const first = await open()
  assert.ok(first)
  // Count UTF-8 bytes, including entries with many non-ASCII characters.
  const large = "文".repeat(6 * 1024 * 1024)
  first.cache.set("older", large)
  first.cache.set("newer", large)
  first.cache.set("small", "retained")
  await first.save()

  const reopened = await open()
  assert.ok(reopened)
  assert.equal(reopened.cache.get("older"), undefined)
  assert.equal(reopened.cache.get("newer"), large)
  assert.equal(reopened.cache.get("small"), "retained")
})

test("native host builds reuse semantic entities from a separate Site build", async (t) => {
  const workspace = resolve(".docs-sdk")
  await mkdir(workspace, { recursive: true })
  const root = await mkdtemp(resolve(workspace, "cross-host-entities-"))
  t.after(() => rm(root, { force: true, recursive: true }))
  const pages = resolve(root, "content/pages/guide")
  await mkdir(pages, { recursive: true })
  await writeFile(resolve(pages, "intro.md"), "# Intro\n\nConfigure the host.\n")
  const first = await build(root, cli, true, true)
  const entityFile = resolve(root, ".docs-sdk/cache/semantic-entities/v1.json")
  const old = new Date("2025-01-01T00:00:00Z")
  await utimes(entityFile, old, old)

  const compile = (indexes: "on" | "off") =>
    run(
      process.execPath,
      [
        "--input-type=module",
        "--eval",
        `import { compileWebPublication } from "./packages/node/dist/web-publication.js"
      console.log(JSON.stringify(await compileWebPublication(process.argv[1])))`,
        root,
      ],
      {
        env: { ...process.env, DOCS_SDK_INDEX_CACHE: indexes, DOCS_SDK_PROJECTION_CACHE: indexes },
      },
    )

  const warm = await compile("on")
  assert.equal((await stat(entityFile)).mtimeMs, +old)
  assert.equal(warm.stdout, (await compile("off")).stdout)
  assert.equal((await build(root, cli, true, true)).inventoryRevision, first.inventoryRevision)
})

test("native hosts with a live cache persist reusable work across processes", async (t) => {
  const workspace = resolve(".docs-sdk")
  await mkdir(workspace, { recursive: true })
  const root = await mkdtemp(resolve(workspace, "native-host-caches-"))
  t.after(() => rm(root, { force: true, recursive: true }))
  const pages = resolve(root, "content/pages/guide")
  await mkdir(pages, { recursive: true })
  const input = resolve(pages, "intro.md")
  await writeFile(input, "# Intro\n\nRead the host configuration.\n")
  const compile = () =>
    run(
      process.execPath,
      [
        "--input-type=module",
        "--eval",
        `import { compileWebPublication, createWebPublicationCache } from "./packages/node/dist/web-publication.js"
        const cache = createWebPublicationCache()
        const first = await compileWebPublication(process.argv[1], undefined, cache)
        const second = await compileWebPublication(process.argv[1], undefined, cache)
        if (JSON.stringify(first) !== JSON.stringify(second)) throw Error("Live cache changed the publication.")
        console.log(JSON.stringify(first))`,
        root,
      ],
      { env: { ...process.env, DOCS_SDK_INDEX_CACHE: "on", DOCS_SDK_PROJECTION_CACHE: "on" } },
    )

  const cold = await compile()
  const cacheFiles = ["semantic-entities", "search-text", "projections"].map((name) =>
    resolve(root, ".docs-sdk/cache", name, "v1.json"),
  )
  const before = await Promise.all(cacheFiles.map((path) => readFile(path, "utf8")))
  const old = new Date("2025-01-01T00:00:00Z")
  await Promise.all(cacheFiles.map((path) => utimes(path, old, old)))
  assert.equal((await compile()).stdout, cold.stdout)
  assert.deepEqual(
    await Promise.all(cacheFiles.map(async (path) => (await stat(path)).mtimeMs)),
    cacheFiles.map(() => +old),
  )

  await writeFile(input, "# Intro\n\nEdit the host configuration.\n")
  assert.notEqual((await compile()).stdout, cold.stdout)
  assert.notDeepEqual(await Promise.all(cacheFiles.map((path) => readFile(path, "utf8"))), before)
})

test("Site development shares compatible projections and indexes with native hosts across restarts", async (t) => {
  const workspace = resolve(".docs-sdk")
  await mkdir(workspace, { recursive: true })
  const root = await mkdtemp(resolve(workspace, "site-dev-caches-"))
  t.after(() => rm(root, { force: true, recursive: true }))
  const pages = resolve(root, "content/pages/guide")
  await mkdir(pages, { recursive: true })
  await mkdir(resolve(root, "site"))
  await writeFile(resolve(root, "site/theme.tsx"), "export default {}\n")
  await writeFile(
    resolve(pages, "intro.md"),
    "# Intro\n\n[Read the settings](settings.md#options).\n",
  )
  const target = resolve(pages, "settings.md")
  await writeFile(target, "# Settings\n\n## Options\n\nOriginal settings.\n")

  const execute = (source: string, enabled = true, assemblies = false) =>
    run(process.execPath, ["--input-type=module", "--eval", source, root], {
      env: {
        ...process.env,
        DOCS_SDK_PROJECTION_CACHE: enabled ? "on" : "off",
        DOCS_SDK_INDEX_CACHE: enabled ? "on" : "off",
        DOCS_SDK_ASSEMBLY_CACHE: assemblies ? "on" : "off",
      },
    })
  const native = `import { compileWebPublication } from "./packages/node/dist/web-publication.js"
    console.log(JSON.stringify(await compileWebPublication(process.argv[1])))`
  await execute(native)
  const buildDev = async (enabled = true, assemblies = false) => {
    const { stdout } = await execute(
      `import { createDevBuilder } from "./packages/site/dist/dev-builder.js"
      const result = await createDevBuilder(process.argv[1])()
      console.log(JSON.stringify(result.event))`,
      enabled,
      assemblies,
    )
    const event = JSON.parse(stdout) as DevBuildReply["event"]
    assert.ok(event.type === "built", stdout)
    return event
  }
  const cacheFiles = ["projections", "semantic-entities", "search-text"].map((name) =>
    resolve(root, ".docs-sdk/cache", name, "v1.json"),
  )
  const old = new Date("2025-01-01T00:00:00Z")
  await Promise.all(cacheFiles.map((path) => utimes(path, old, old)))
  const warm = await buildDev()
  assert.deepEqual(warm.projections, { reused: 2, compiled: 0 })
  assert.equal(warm.entities?.compiled, 0)
  assert.deepEqual(
    await Promise.all(cacheFiles.map(async (path) => (await stat(path)).mtimeMs)),
    cacheFiles.map(() => +old),
  )

  await appendFile(target, "\nUpdated settings.\n")
  const edited = await buildDev()
  assert.deepEqual(edited.projections, { reused: 1, compiled: 1 })
  const shards = resolve(root, ".docs-sdk/cache/semantic-shards/v1.json")
  await utimes(shards, old, old)
  assert.deepEqual((await buildDev()).projections, { reused: 2, compiled: 0 })
  assert.equal((await stat(shards)).mtimeMs, +old)
  const inventory = resolve(root, "dist/site/artifacts.json")
  const cached = await readFile(inventory)
  assert.deepEqual((await buildDev(false)).projections, { reused: 0, compiled: 2 })
  assert.deepEqual(await readFile(inventory), cached)

  const nativeCold = await execute(native, false, true)
  const assemblyFile = resolve(root, ".docs-sdk/cache/page-assemblies/v1.json")
  await utimes(assemblyFile, old, old)
  const loaded = await buildDev(false, true)
  assert.deepEqual(loaded.pages, { reused: 2, compiled: 0 })
  assert.deepEqual(loaded.projections, { reused: 0, compiled: 0 })
  assert.equal((await stat(assemblyFile)).mtimeMs, +old)
  assert.deepEqual(await readFile(inventory), cached)

  await appendFile(target, "\nA new revision.\n")
  assert.deepEqual((await buildDev(false, true)).pages, { reused: 1, compiled: 1 })
  await utimes(assemblyFile, old, old)
  const fromSite = await execute(native, false, true)
  assert.notEqual(fromSite.stdout, nativeCold.stdout)
  assert.equal(fromSite.stdout, (await execute(native, false)).stdout)
  assert.equal((await stat(assemblyFile)).mtimeMs, +old)

  await rm(resolve(root, "site/theme.tsx"))
  assert.deepEqual((await buildDev(false, true)).pages, { reused: 0, compiled: 2 })
})

test("persistent projections survive relocation and invalidate when compiler bytes change", async (t) => {
  const workspace = resolve(".docs-sdk")
  await mkdir(workspace, { recursive: true })
  const root = await mkdtemp(resolve(workspace, "projection-compiler-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(resolve(root, "content/pages/guide/example.md"), "# Example\n\nRead this.\n")
  const host = resolve(root, ".docs-sdk/host")
  await mkdir(host, { recursive: true })
  await cp("packages/cli/dist", resolve(host, "dist"), { recursive: true })
  await cp("packages/cli/package.json", resolve(host, "package.json"))
  const nodeHost = resolve(host, "node_modules/@docs-sdk-dev/node")
  await mkdir(nodeHost, { recursive: true })
  for (const name of ["dist", "package.json", "config-format.mjs", "config-inputs.mjs"]) {
    await cp(resolve("packages/node", name), resolve(nodeHost, name), { recursive: true })
  }
  const core = resolve(nodeHost, "node_modules/@docs-sdk-dev/core")
  await mkdir(core, { recursive: true })
  await cp("packages/core/dist", resolve(core, "dist"), { recursive: true })
  await cp("packages/core/package.json", resolve(core, "package.json"))
  const command = resolve(host, "dist/cli.js")
  assert.deepEqual((await build(root, command)).projectionCache, { hits: 0, misses: 1 })
  assert.deepEqual((await build(root, command)).projectionCache, { hits: 1, misses: 0 })
  const movedRoot = resolve(root, ".docs-sdk/moved")
  const movedHost = resolve(movedRoot, ".docs-sdk/host")
  await mkdir(resolve(movedRoot, ".docs-sdk"), { recursive: true })
  await cp(resolve(root, "content"), resolve(movedRoot, "content"), { recursive: true })
  await cp(resolve(root, ".docs-sdk/cache"), resolve(movedRoot, ".docs-sdk/cache"), {
    recursive: true,
  })
  await cp(host, movedHost, { recursive: true })
  const movedCommand = resolve(movedHost, "dist/cli.js")
  assert.deepEqual((await build(movedRoot, movedCommand)).projectionCache, { hits: 1, misses: 0 })

  await appendFile(
    resolve(
      movedHost,
      "node_modules/@docs-sdk-dev/node/node_modules/@docs-sdk-dev/core/dist/markdown.js",
    ),
    "\n// Changed installed compiler bytes.\n",
  )
  assert.deepEqual((await build(movedRoot, movedCommand)).projectionCache, { hits: 0, misses: 1 })
})

test("a remounted page cannot reuse a projection resolving a different Git origin", async (t) => {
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
  const origin = (source: string, path: string): Provenance["git"] => ({
    source,
    path,
    commit: "c",
    ownership: "upstream",
  })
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
