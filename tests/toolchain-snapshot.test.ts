import assert from "node:assert/strict"
import test from "node:test"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { buildSite } from "../packages/cli/src/operations.ts"
import { impact } from "../packages/cli/src/impact.ts"
import { capture, digest, toolchainState } from "../packages/node/src/project.ts"

test("publish and diff all supported root lockfiles with a compatible single-file digest", async (t) => {
  const dir = resolve(".docs-sdk")
  await mkdir(dir, { recursive: true })
  const root = await mkdtemp(resolve(dir, "locks-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(
    resolve(root, "docs.config.ts"),
    "export const collections = () => ({})\nexport default { collections: Object.values(collections()) }\n",
  )
  await writeFile(resolve(root, "content/pages/guide/start.md"), "# Start")
  await writeFile(resolve(root, "yarn.lock"), "yarn-one")
  assert.equal(toolchainState((await capture(root)).files).toolchain, digest("yarn-one"))
  await writeFile(resolve(root, "pnpm-lock.yaml"), "pnpm-one")
  await buildSite(root)
  const manifest = JSON.parse(await readFile(resolve(root, "dist/site/manifest.json"), "utf8")) as {
    snapshot: { lockfiles: Record<string, string>; toolchain: string }
  }
  assert.deepEqual(manifest.snapshot.lockfiles, {
    "pnpm-lock.yaml": digest("pnpm-one"),
    "yarn.lock": digest("yarn-one"),
  })
  await writeFile(resolve(root, "pnpm-lock.yaml"), "pnpm-two")
  await rm(resolve(root, "yarn.lock"))
  await writeFile(resolve(root, "bun.lockb"), new Uint8Array([255, 0, 12]))
  assert.notEqual(
    toolchainState((await capture(root)).files).toolchain,
    manifest.snapshot.toolchain,
  )
  const report = await impact(root, { against: "dist/site" })
  assert.equal(report.mode, "semantic")
  assert.deepEqual(
    report.changes.map((item) => [item.path, item.change]),
    [
      ["bun.lockb", "added"],
      ["pnpm-lock.yaml", "modified"],
      ["yarn.lock", "removed"],
    ],
  )
})
