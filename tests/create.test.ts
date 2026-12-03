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
    assert.deepEqual(written, [
      ".gitignore",
      "AGENTS.md",
      "README.md",
      "content/pages/guide/_meta.json",
      "content/pages/guide/introduction.md",
      "content/pages/guide/writing.md",
      "package.json",
      "tsconfig.json",
    ])
    const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8")) as {
      name: string
      dependencies: Record<string, string>
    }
    const version = (
      JSON.parse(await readFile("packages/create/package.json", "utf8")) as { version: string }
    ).version
    assert.deepEqual(
      [pkg.name, pkg.dependencies],
      [
        "my-docs",
        {
          "@docs-sdk-dev/site": version,
          "@docs-sdk-dev/cli": version,
          "@docs-sdk-dev/core": version,
          "@docs-sdk-dev/solid": version,
          "@solidjs/web": "2.0.3",
          "solid-js": "2.0.3",
        },
      ],
      "the folder names the package; dependencies are this release",
    )
    assert.match(await readFile(join(root, ".gitignore"), "utf8"), /^node_modules\/$/m)

    await symlink(resolve(checkout, "node_modules"), join(root, "node_modules"), "dir")
    execFileSync(
      process.execPath,
      [resolve(checkout, "node_modules/typescript/bin/tsc"), "--noEmit"],
      { cwd: root, stdio: "pipe" },
    )
    const docs = (...args: string[]) =>
      JSON.parse(
        execFileSync(
          process.execPath,
          [resolve(checkout, "packages/cli/dist/cli.js"), ...args, "--root", root],
          { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
        ),
      )
    const { valid, documents, snapshotRevision } = docs("validate")
    assert.equal(valid, true)
    assert.equal(documents, 2)
    assert.match(snapshotRevision, /^[0-9a-f]{64}$/)
    assert.equal(docs("check").status, "pass")
    const built = docs("build", "--expected-snapshot", snapshotRevision)
    assert.equal(built.documents, 2)
    assert.equal(built.snapshotRevision, snapshotRevision)
    const home = await readFile(join(root, "dist/site/index.html"), "utf8")
    assert.match(home, /<title>Introduction · Documentation<\/title>/)
    assert.match(home, /href="\/guide\/writing\/">Writing pages<\/a>/, "the relative link resolves")

    await assert.rejects(createProject(root), /is not empty/)
    await writeFile(join(scratch, "taken"), "")
    await assert.rejects(createProject(scratch), /is not empty/)
  } finally {
    await rm(scratch, { recursive: true, force: true })
  }
})
