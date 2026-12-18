import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, readlink, rm, symlink, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { createProject } from "../packages/create/src/index.ts"

test("create-docs-sdk creates a type-checkable starter and refuses to overwrite existing files", async () => {
  const checkout = process.cwd()
  await mkdir(resolve(checkout, ".docs-sdk"), { recursive: true })
  const scratch = await mkdtemp(resolve(checkout, ".docs-sdk/create-"))
  try {
    const root = join(scratch, "My Docs")
    await createProject(root)
    await assert.rejects(readFile(join(root, "docs.config.ts")), { code: "ENOENT" })
    const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8")) as {
      name: string
      devDependencies: { vite: string; typescript: string }
    }
    assert.equal(pkg.name, "my-docs")
    const site = JSON.parse(await readFile("packages/site/package.json", "utf8")) as {
      dependencies: { vite: string }
    }
    assert.equal(pkg.devDependencies.vite, site.dependencies.vite)
    const nativeCompiler = resolve(checkout, "node_modules/typescript-native")
    const compiler = JSON.parse(await readFile(join(nativeCompiler, "package.json"), "utf8")) as {
      version: string
    }
    assert.equal(pkg.devDependencies.typescript, compiler.version)
    await symlink(resolve(checkout, "node_modules"), join(root, "node_modules"), "dir")
    execFileSync(process.execPath, [join(nativeCompiler, "bin/tsc"), "--noEmit"], {
      cwd: root,
      stdio: "pipe",
    })
    // A TypeScript upgrade in the generator must not break consumers on the classic compiler.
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

test("an initialized Git directory is preserved byte for byte", async () => {
  const scratch = resolve(".docs-sdk")
  await mkdir(scratch, { recursive: true })
  const root = await mkdtemp(join(scratch, "create-git-"))
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, stdio: "pipe" })
  try {
    git("init")
    const binary = Buffer.from([0, 255, 0, 128, 123, 123, 110, 97, 109, 101, 125, 125])
    await writeFile(join(root, "tracked.bin"), binary)
    git("add", "tracked.bin")
    await rm(join(root, "tracked.bin"))
    const indexPath = join(root, ".git", "index")
    const index = await readFile(indexPath)
    const written = await createProject(root)
    assert.ok(written.includes(".gitignore"))
    assert.ok(written.every((path) => path !== ".git" && !path.startsWith(".git/")))
    assert.deepEqual(await readFile(indexPath), index)
    git("fsck", "--full")
    assert.deepEqual(git("show", ":tracked.bin"), binary)

    const userFile = join(root, "existing.bin")
    await writeFile(userFile, binary)
    await symlink("existing.bin", join(root, "existing-link"))
    await assert.rejects(createProject(root), /is not empty/)
    assert.deepEqual(await readFile(userFile), binary)
    assert.equal(await readlink(join(root, "existing-link")), "existing.bin")
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 3 })
  }
})
