import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { promisify } from "node:util"
import test from "node:test"

test("the public component and Reader guide runs every displayed example verbatim through package exports", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/experience-guide-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(
    join(root, "package.json"),
    JSON.stringify({ name: "design-guide", version: "1.0.0", type: "module" }),
  )
  const text = await readFile("examples/sdk-reference/publish-and-read.md", "utf8")
  const files = [...text.matchAll(/^### ([\w./-]+)\n\n```(?:ts|mdx|js)\n([\s\S]*?)^```$/gm)]
  assert.equal(files.length, text.match(/^```\w+/gm)?.length)
  for (const [, name, source] of files) {
    const path = join(root, name!)
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, source!)
  }
  const { stdout } = await promisify(execFile)(process.execPath, ["read.mjs"], { cwd: root })
  assert.equal(stdout.match(/Give the button a descriptive label\./g)?.length, 2)
  assert.match(stdout, /label/)
})
