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

test("an HTTPS Registry resolves pinned non-React file bytes through the CLI", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-published-registry-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const origin = "https://docs.example.test/r/"
  const catalog = origin + "registry.json"
  const shared = "https://docs.example.test/shared/reference.json"
  const entry = (name: string, target: string, content: string, dependencies?: string[]) => ({
    type: "registry:item",
    name,
    files: [{ type: "registry:file", path: name + ".md", target, content }],
    ...(dependencies && { registryDependencies: dependencies }),
  })
  const entries = [
    entry("setup", "content/setup.md", "# Setup\n", ["reference", shared]),
    entry("reference", "content/reference.md", "# Reference\n"),
    entry("outside", "../outside.md", "Outside"),
  ]
  const documents = new Map<string, unknown>([
    [
      catalog,
      {
        $schema: "https://ui.shadcn.com/schema/registry.json",
        name: "docs-fixtures",
        homepage: origin,
        items: entries.map(({ name, type }) => ({ name, type })),
      },
    ],
    ...entries.map((value) => [origin + value.name + ".json", value] as const),
    [shared, entry("reference", "content/shared.md", "# Shared reference\n")],
  ])
  t.mock.method(globalThis, "fetch", async (url: URL | string, init: RequestInit) => {
    assert.equal(init.redirect, "error")
    const value = documents.get(String(url))
    return value === undefined ? new Response(null, { status: 404 }) : Response.json(value)
  })
  const command = (...args: string[]) =>
    execute(root, parseCommand("add", [...args, "--registry", catalog])!)
  const listed = await command()
  assert.equal(listed.status, "ok", JSON.stringify(listed.diagnostics))
  const preview = await command("setup")
  assert.equal(preview.status, "ok", JSON.stringify(preview.diagnostics))
  const { review } = preview.result as { review: string }
  const original = documents.get(shared)
  documents.set(shared, entry("reference", "content/shared.md", "Changed"))
  assert.notEqual((await command("setup", "--apply", review)).status, "ok")
  await assert.rejects(readFile(join(root, "content/setup.md")), { code: "ENOENT" })
  documents.set(shared, original)
  const applied = await command("setup", "--apply", review)
  assert.equal(applied.status, "ok", JSON.stringify(applied.diagnostics))
  assert.equal(await readFile(join(root, "content/reference.md"), "utf8"), "# Reference\n")
  assert.equal(await readFile(join(root, "content/setup.md"), "utf8"), "# Setup\n")
  assert.equal(await readFile(join(root, "content/shared.md"), "utf8"), "# Shared reference\n")
  const replay = await command("setup", "--apply", review)
  assert.equal((replay.result as { status: string }).status, "already-current")
  assert.notEqual((await command("outside")).status, "ok")
  documents.set(
    shared,
    entry("reference", "content/shared.md", "# Shared reference\n", [origin + "setup.json"]),
  )
  assert.match(JSON.stringify((await command("setup")).diagnostics), /cyclic/)
  documents.set(
    shared,
    entry("reference", "content/shared.md", "# Shared reference\n", [
      "https://another.example.test/r/untrusted.json",
    ]),
  )
  assert.match(JSON.stringify((await command("setup")).diagnostics), /same-origin HTTPS/)
})
