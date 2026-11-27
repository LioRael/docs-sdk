import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { capture, createPageAssemblyCache, project } from "../packages/cli/src/project.ts"

test("warm page assemblies match clean output through body, metadata, route changes and removal", async t => {
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-pages-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const dir = join(root, "content/pages/help")
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, "first.md"), "# First\n\n[Next](second.md)")
  const second = join(dir, "second.md")
  await writeFile(second, "# Second\n\nStart.")
  const cache = createPageAssemblyCache()
  const definition = { collections: () => ({}) }
  async function compare() {
    const snapshot = await capture(root)
    const warm = await project(snapshot, definition, undefined, undefined, cache).compile()
    assert.deepEqual(warm, await project(snapshot, definition).compile())
    return warm
  }
  const first = await compare()
  first[0]!.title = "Caller mutation"
  await compare()
  assert.deepEqual(cache.stats(), { reused: 2, compiled: 2 })
  await writeFile(second, "---\ndescription: Reader help\n---\n# Second\n\nRevised.")
  await compare()
  assert.deepEqual(cache.stats(), { reused: 3, compiled: 3 })
  await writeFile(second, "---\nslug: new-address\n---\n# Second")
  await compare()
  assert.deepEqual(cache.stats(), { reused: 3, compiled: 5 })
  await rm(second)
  await assert.rejects(compare, { code: "DOCS_REFERENCE_UNKNOWN" })
})
