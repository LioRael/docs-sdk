import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { createProject } from "../packages/create/src/index.ts"

test("create-docs-sdk makes a project that validates, checks clean and builds", async () => {
  const checkout = process.cwd()
  await mkdir(resolve(checkout, ".docs-sdk"), { recursive: true })
  const scratch = await mkdtemp(resolve(checkout, ".docs-sdk/create-"))
  try {
    const root = join(scratch, "My Docs")
    const written = await createProject(root)
    assert.deepEqual(written, [".gitignore", "AGENTS.md", "README.md", "content/pages/guide/_meta.json", "content/pages/guide/introduction.md",
      "content/pages/guide/writing.md", "content/project.ts", "package.json"])
    const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8")) as { name: string; dependencies: Record<string, string> }
    const version = (JSON.parse(await readFile("packages/create/package.json", "utf8")) as { version: string }).version
    assert.deepEqual([pkg.name, pkg.dependencies], ["my-docs", { "@docs-sdk-dev/cli": version, "@docs-sdk-dev/solid": version }],
      "the folder names the package; dependencies are this release")
    assert.match(await readFile(join(root, "content/project.ts"), "utf8"), /title: "my-docs"/)
    assert.match(await readFile(join(root, ".gitignore"), "utf8"), /^node_modules\/$/m)

    await symlink(resolve(checkout, "node_modules"), join(root, "node_modules"), "dir")
    const docs = (...args: string[]) => JSON.parse(execFileSync(process.execPath, [resolve(checkout, "packages/cli/dist/cli.js"), ...args, "--root", root],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }))
    assert.deepEqual(docs("validate"), { valid: true, documents: 2 })
    assert.equal(docs("check").status, "pass")
    assert.equal(docs("build").documents, 2)
    const home = await readFile(join(root, "dist/site/index.html"), "utf8")
    assert.match(home, /<title>Introduction · my-docs<\/title>/)
    assert.match(home, /href="\/guide\/writing\/">Writing pages<\/a>/, "the relative link resolves")

    await assert.rejects(createProject(root), /is not empty/)
    await writeFile(join(scratch, "taken"), "")
    await assert.rejects(createProject(scratch), /is not empty/)
  } finally {
    await rm(scratch, { recursive: true, force: true })
  }
})
