import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { createProject } from "../packages/create/src/index.ts"

test("create-docs-sdk creates a type-checkable starter and refuses to overwrite existing files", async () => {
  const checkout = process.cwd()
  await mkdir(resolve(checkout, ".docs-sdk"), { recursive: true })
  const scratch = await mkdtemp(resolve(checkout, ".docs-sdk/create-"))
  try {
    const root = join(scratch, "My Docs")
    await createProject(root)
    const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8")) as {
      name: string
    }
    assert.equal(pkg.name, "my-docs")
    await symlink(resolve(checkout, "node_modules"), join(root, "node_modules"), "dir")
    execFileSync(
      process.execPath,
      [resolve(checkout, "node_modules/typescript/bin/tsc"), "--noEmit"],
      { cwd: root, stdio: "pipe" },
    )

    await assert.rejects(createProject(root), /is not empty/)
    await writeFile(join(scratch, "taken"), "")
    await assert.rejects(createProject(scratch), /is not empty/)
  } finally {
    await rm(scratch, { recursive: true, force: true })
  }
})
