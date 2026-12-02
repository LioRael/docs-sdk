import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import test from "node:test"
import { execute } from "@docs-sdk-dev/cli"

test("a plain Markdown directory builds without initialization and keeps relative file links and sources", async t => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/plain-guide-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "Tutorials"))
  await writeFile(join(root, "README.md"), "# My handbook\n\nRead [the overview](Tutorials/First%20steps.md).\n")
  await writeFile(join(root, "Tutorials/First steps.md"), "# First steps\n\nRead the setup.\n")
  await writeFile(join(root, "AGENTS.md"), "Editing instructions")
  const result = await execute(root, { operation: "docs.build" })
  assert.equal(result.status, "ok", JSON.stringify(result.diagnostics))
  const manifest = JSON.parse(await readFile(join(root, "dist/site/manifest.json"), "utf8"))
  assert.deepEqual(manifest.documents.map((p: { route: string }) => p.route).sort(), ["/guide/index/", "/guide/tutorials/first-steps/"])
  assert.match(await readFile(join(root, "dist/site/guide/index/index.html"), "utf8"), /href="\/guide\/tutorials\/first-steps\/"/)
  assert.ok(JSON.stringify(manifest.documents).includes("Tutorials/First steps.md"))
  const initialized = join(root, "new-project")
  const cli = resolve("packages/cli/dist/cli.js")
  const receipt = JSON.parse(execFileSync(process.execPath, [cli, "init", initialized], { encoding: "utf8" }))
  assert.ok(receipt.files.includes("package.json"))
  assert.equal(JSON.parse(await readFile(join(initialized, "package.json"), "utf8")).scripts.dev, "docs dev")
  assert.throws(() => execFileSync(process.execPath, [cli, "init", initialized], { stdio: "pipe" }))
})
