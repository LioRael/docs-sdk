import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import test from "node:test"
import { execute, parseCommand } from "@docs-sdk-dev/cli"

test("universal Registry files resolve dependencies and apply reviewed non-React source bytes once", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-universal-registry-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "registry"))
  const item = (name: string, target: string, dependencies?: string[]) => ({
    name,
    type: "registry:item",
    files: [{ path: name + ".md", target, type: "registry:file" }],
    ...(dependencies && { registryDependencies: dependencies }),
  })
  await writeFile(
    join(root, "registry/catalog.json"),
    JSON.stringify({
      $schema: "https://ui.shadcn.com/schema/registry.json",
      name: "docs-fixtures",
      homepage: "https://docs.example.test",
      items: [
        item("setup", "content/setup.md", ["reference"]),
        item("reference", "content/reference.md"),
        item("outside", "../outside.md"),
        item("binary", "content/binary.md"),
      ],
    }),
  )
  await writeFile(join(root, "registry/setup.md"), "# Setup\n\nShared instructions.\n")
  await writeFile(join(root, "registry/reference.md"), "# Reference\n\nExpected commands.\n")
  await writeFile(join(root, "registry/outside.md"), "Outside")
  await writeFile(join(root, "registry/binary.md"), new Uint8Array([0xff]))
  await mkdir(join(root, "content"))
  await writeFile(join(root, "content/reference.md"), "# Reference\n\nExpected commands.\n")
  const command = (...args: string[]) =>
    execute(root, parseCommand("add", [...args, "--registry", "registry/catalog.json"])!)
  const listed = await command()
  assert.equal(listed.status, "ok", JSON.stringify(listed.diagnostics))
  const preview = await command("setup")
  assert.equal(preview.status, "ok", JSON.stringify(preview.diagnostics))
  const { review } = preview.result as { review: string }
  await assert.rejects(() => readFile(join(root, "content/setup.md")), { code: "ENOENT" })
  assert.notEqual((await command("outside")).status, "ok")
  assert.notEqual((await command("binary")).status, "ok")
  const applied = await command("setup", "--apply", review)
  assert.equal(applied.status, "ok", JSON.stringify(applied.diagnostics))
  assert.equal(
    await readFile(join(root, "content/setup.md"), "utf8"),
    "# Setup\n\nShared instructions.\n",
  )
  assert.equal(
    await readFile(join(root, "content/reference.md"), "utf8"),
    "# Reference\n\nExpected commands.\n",
  )
  const replay = await command("setup", "--apply", review)
  assert.equal(replay.status, "ok", JSON.stringify(replay.diagnostics))
  assert.equal((replay.result as { status: string }).status, "already-current")
  await writeFile(join(root, "content/setup.md"), "Local edit after review.\n")
  assert.notEqual((await command("setup", "--apply", review)).status, "ok")
  assert.equal(await readFile(join(root, "content/setup.md"), "utf8"), "Local edit after review.\n")
  await writeFile(join(root, "registry/setup.md"), "Local edit after review.\n")
  assert.notEqual((await command("setup", "--apply", review)).status, "ok")
})
