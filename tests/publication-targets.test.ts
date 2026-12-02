import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import test from "node:test"
import { openPinnedReader } from "@docs-sdk-dev/reader"
import { buildSite } from "../packages/cli/src/operations.ts"
import { digest } from "../packages/cli/src/project.ts"

test("a portable publication omits the web bundle, verifies custom delivery and preserves the last successful revision", async t => {
  const directory = resolve(".docs-sdk")
  await mkdir(directory, { recursive: true })
  const root = await mkdtemp(resolve(directory, "targets-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(resolve(root, "content/pages/guide/intro.md"), "# Intro\n\nRead me.\n")
  const config = (name: string) => `import { defineConfig, definePublication, publish } from "@docs-sdk-dev/cli/config"
export default defineConfig({ publication: definePublication({ targets: [publish.custom({ id: "titles", version: "1",
  requires: ["semantic"], async deliver(manifest) { return { [${JSON.stringify(name)}]: manifest.documents[0].title } } })] }) })`
  await writeFile(resolve(root, "docs.config.ts"), config("index.txt"))
  const build = await buildSite(root)
  const host = { sha256: digest, readBytes: (path: string) => readFile(resolve(root, build.directory, path)) }
  const reader = await openPinnedReader(build.inventoryRevision, host)
  assert.deepEqual(reader.projectionCatalog().catalog?.targets.map(entry => entry.target), ["markdown", "semantic"])
  assert.deepEqual(reader.projectionCatalog().catalog?.deliveries, [{ id: "titles", version: "1", requires: ["semantic"], files: ["delivery/titles/index.txt"] }])
  assert.equal(await reader.readText("delivery/titles/index.txt"), "Intro")
  assert.match((await reader.reader.read(reader.manifest.documents[0]!.identity))!.markdown, /Read me/)
  assert.ok(reader.manifest.semantic)
  assert.equal(reader.manifest.search, undefined)
  await assert.rejects(reader.readText("index.html"), { code: "DOCS_ARTIFACT_INTEGRITY" })
  assert.equal((await buildSite(root)).inventoryRevision, build.inventoryRevision)
  await writeFile(resolve(root, "docs.config.ts"), config("../index.txt"))
  await assert.rejects(buildSite(root), { code: "DOCS_PUBLICATION_INVALID" })
  assert.equal((await openPinnedReader(build.inventoryRevision, host)).buildRevision, build.buildRevision)
})

test("independent checkouts at different depths publish the same web inventory", async t => {
  const directory = resolve(".docs-sdk")
  await mkdir(directory, { recursive: true })
  const parent = await mkdtemp(resolve(directory, "portable-web-"))
  t.after(() => rm(parent, { recursive: true, force: true }))
  const revisions = []
  for (const project of [resolve(parent, "one"), resolve(parent, "nested/two")]) {
    await mkdir(resolve(project, "content/pages/guide"), { recursive: true })
    await writeFile(resolve(project, "content/pages/guide/intro.md"), "# Start here\n\nRead this first.\n")
    const build = await buildSite(project)
    const publication = await openPinnedReader(build.inventoryRevision, {
      sha256: digest, readBytes: path => readFile(resolve(project, build.directory, path)),
    })
    await assert.rejects(publication.readText(".vite/manifest.json"), { code: "DOCS_ARTIFACT_INTEGRITY" })
    revisions.push(build.inventoryRevision)
  }
  assert.equal(revisions[1], revisions[0])
})
