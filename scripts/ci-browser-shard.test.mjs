import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import { readdirSync } from "node:fs"
import { test } from "node:test"
import { distributeBrowserSpecs } from "./ci-browser-shard.mjs"

test("puts expensive specs in separate shards, with stable coverage for new specs", () => {
  const files = [
    "tests/official-ui-reference.spec.ts",
    "tests/site-renderers.spec.ts",
    "tests/official-navigation.spec.ts",
    "tests/new.spec.ts",
  ]
  const shards = distributeBrowserSpecs(files, 3)
  assert.deepEqual(shards, distributeBrowserSpecs(files.toReversed(), 3))
  assert.deepEqual(
    shards.map((files) => files[0]),
    files.slice(0, 3),
  )
  assert.deepEqual(shards.flat().sort(), files.sort())
})

test("the full suite places Workbench and official UI reference on different runners", () => {
  const files = readdirSync("tests", { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".spec.ts"))
    .map((entry) => entry.parentPath + "/" + entry.name)
  const shards = distributeBrowserSpecs(files, 4)
  const workbench = shards.findIndex((shard) => shard.includes("tests/workbench.spec.ts"))
  const reference = shards.findIndex((shard) =>
    shard.includes("tests/official-ui-reference.spec.ts"),
  )
  assert.ok(workbench >= 0 && reference >= 0)
  assert.notEqual(workbench, reference)
})

test("Playwright filters cover each current spec exactly once in both CI modes", () => {
  const files = readdirSync("tests", { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".spec.ts"))
    .map((entry) => entry.parentPath + "/" + entry.name)
  for (const [siteOnly, count] of [
    ["false", 4],
    ["true", 2],
  ]) {
    const patterns = Array.from({ length: count }, (_, index) =>
      execFileSync(process.execPath, ["scripts/ci-browser-shard.mjs", index + 1 + "/" + count], {
        env: { ...process.env, SITE_ONLY: siteOnly },
        encoding: "utf8",
      })
        .trim()
        .split("\n")
        .map((pattern) => new RegExp(pattern)),
    ).flat()
    for (const file of files) {
      const expected = siteOnly === "false" || /^tests\/official-/.test(file) ? 1 : 0
      assert.equal(
        patterns.filter((pattern) => pattern.test("/checkout/" + file)).length,
        expected,
        file,
      )
    }
  }
  const invalid = spawnSync(process.execPath, ["scripts/ci-browser-shard.mjs", "5/4"])
  assert.notEqual(invalid.status, 0)
})
