import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { promisify } from "node:util"

const run = promisify(execFile)
test("independent help builds reuse assets and relations and invalidate only providers owning a changed input", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-cached-help-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await cp("examples/content/content/sources", join(root, "content/sources"), { recursive: true })
  async function build(id = "release-a", file = "help.sqlite") {
    const { stdout } = await run(process.execPath, [
      "--experimental-sqlite",
      "--import",
      "tsx",
      "examples/content/src/cached-help.ts",
      root,
      join(root, file),
      id,
    ])
    return JSON.parse(stdout) as {
      collected: string[]
      revision: string
      assets: [string, ...unknown[]][]
    }
  }
  const cold = await build()
  assert.deepEqual(cold.collected, ["help", "support-directory"])
  assert.equal(cold.assets[0][0], "downloads/sessions.openapi.json")
  await writeFile(join(root, "unrelated.md"), "# Another article")
  assert.deepEqual(await build(), { ...cold, collected: [] })
  const relations = join(root, "content/sources/related-help.json")
  const initial = await readFile(relations, "utf8")
  await writeFile(relations, "[]")
  const changed = await build()
  assert.deepEqual(changed.collected, ["support-directory"])
  assert.notEqual(changed.revision, cold.revision)
  assert.deepEqual(changed.assets, cold.assets)
  assert.deepEqual(await build("release-a", "fresh.sqlite"), {
    ...changed,
    collected: cold.collected,
  })
  assert.deepEqual(await build("release-b"), { ...changed, collected: cold.collected })
  await writeFile(relations, initial)
  assert.deepEqual(await build("release-b"), { ...cold, collected: ["support-directory"] })
})
