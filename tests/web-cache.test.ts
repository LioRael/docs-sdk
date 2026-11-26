import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { capture, loadProject, project } from "../packages/cli/src/project.ts"
import { publish } from "../packages/cli/src/web.ts"

async function tree(directory: string): Promise<Record<string, string>> {
  const files: Record<string, string> = {}
  for (const entry of await readdir(directory, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile()) continue
    const path = join(entry.parentPath, entry.name)
    files[path.slice(directory.length)] = createHash("sha256").update(await readFile(path)).digest("hex")
  }
  return files
}

test("the web build cache reuses identical builds and misses on any bundled source edit", async () => {
  const source = process.cwd()
  await mkdir(resolve(source, ".docs-sdk"), { recursive: true })
  const fixture = await mkdtemp(resolve(source, ".docs-sdk/cache-"))
  try {
    await Promise.all(["content", "site", "package.json", "bun.lock", "packages/cli/src"].map(file => cp(resolve(source, file), resolve(fixture, file), { recursive: true })))
    await symlink(resolve(source, "node_modules"), resolve(fixture, "node_modules"), "dir")
    const build = async () => {
      const snapshot = await capture(fixture)
      const definition = await loadProject(fixture, snapshot)
      const result = await publish(fixture, snapshot, await project(snapshot, definition).compile(), { contracts: definition.contracts })
      return { cache: result.webCache, files: await tree(resolve(fixture, "dist/site/")) }
    }
    const first = await build()
    assert.equal(first.cache, "miss")
    const second = await build()
    assert.equal(second.cache, "hit")
    assert.deepEqual(second.files, first.files, "a cached build publishes the same bytes")

    const card = resolve(fixture, "site/card.tsx")
    const original = await readFile(card, "utf8")
    await writeFile(card, original.replace("<strong>", "<strong data-edited=\"\">"))
    const edited = await build()
    assert.equal(edited.cache, "miss", "card.tsx is only imported by an example, and still invalidates")
    await writeFile(card, original)
    assert.equal((await build()).cache, "hit", "reverting finds the earlier entry")

    process.env.DOCS_SDK_WEB_CACHE = "off"
    try { assert.equal((await build()).cache, "off") } finally { delete process.env.DOCS_SDK_WEB_CACHE }
  } finally {
    await rm(fixture, { recursive: true, force: true })
  }
})

test("a build's identity covers what it ships, so a changed adapter style or script is a new revision", async () => {
  const { buildSite } = await import("@docs-sdk-dev/solid")
  const source = process.cwd()
  await mkdir(resolve(source, ".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(source, ".docs-sdk/identity-"))
  try {
    const cache = { directory: join(root, "cache"), toolchain: "t" }
    const build = async (css: string) => {
      const stage = await mkdtemp(join(root, "stage-"))
      return buildSite(source, stage, css, [], cache)
    }
    const first = await build("body { color: red }")
    const again = await build("body { color: red }")
    assert.deepEqual([first.cache, again.cache], ["miss", "hit"])
    assert.equal(again.identity, first.identity, "a cached build of the same inputs has the same identity")
    assert.notEqual((await build("body { color: blue }")).identity, first.identity, "a different stylesheet is a different build")
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
