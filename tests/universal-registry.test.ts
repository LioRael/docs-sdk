import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { createHash } from "node:crypto"
import { canonicalJson } from "@docs-sdk-dev/core"
import { tmpdir } from "node:os"
import test from "node:test"
import { execute, parseCommand } from "@docs-sdk-dev/cli"

test("the installed Site serves its editable entries through the universal catalog", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-installed-registry-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const command = (...args: string[]) =>
    execute(root, parseCommand("registry", [...args, "--package", "@docs-sdk-dev/site"])!)
  const listed = await command("list")
  assert.equal(listed.status, "ok", JSON.stringify(listed.diagnostics))
  assert.ok(JSON.stringify(listed.result).includes('"name":"theme","kind":"registry:item"'))
  const preview = await command("preview", "theme")
  assert.equal(preview.status, "ok", JSON.stringify(preview.diagnostics))
  const { review } = preview.result as { review: string }
  const applied = await command("apply", "theme", "--review", review)
  assert.equal(applied.status, "ok", JSON.stringify(applied.diagnostics))
  const expected = await readFile(
    new URL("../packages/site/assets/registry/theme.tsx", import.meta.url),
    "utf8",
  )
  assert.equal(await readFile(join(root, "site/theme.tsx"), "utf8"), expected)
})

test("a package that declares only a universal Registry file lists, previews and installs", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-universal-package-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const name = "universal-registry-package"
  await cp(
    new URL("fixtures/universal-registry-package", import.meta.url),
    join(root, "node_modules", name),
    { recursive: true },
  )
  const command = (...args: string[]) =>
    execute(root, parseCommand("add", [...args, "--package", name])!)
  const listed = await command()
  assert.equal(listed.status, "ok", JSON.stringify(listed.diagnostics))
  assert.deepEqual(listed.result, {
    package: name,
    version: "1.0.0",
    entries: [{ name: "support", kind: "registry:item" }],
  })
  const unknown = await command("missing")
  assert.match(JSON.stringify(unknown.diagnostics), /Unknown registry entry/)
  const preview = await command("support")
  assert.equal(preview.status, "ok", JSON.stringify(preview.diagnostics))
  const { review, status } = preview.result as { review: string; status: string }
  assert.equal(status, "new")
  await assert.rejects(readFile(join(root, "content/support.md")), { code: "ENOENT" })
  const applied = await command("support", "--apply", review)
  assert.equal(applied.status, "ok", JSON.stringify(applied.diagnostics))
  assert.equal(
    await readFile(join(root, "content/support.md"), "utf8"),
    await readFile(
      new URL("fixtures/universal-registry-package/registry/support.md", import.meta.url),
      "utf8",
    ),
  )
})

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
  const { review, files, pin } = preview.result as {
    review: string
    files: { file: string; before: string | null; after: string }[]
    pin: { revision: string }
  }
  await assert.rejects(() => readFile(join(root, "content/setup.md")), { code: "ENOENT" })
  assert.notEqual((await command("outside")).status, "ok")
  assert.notEqual((await command("binary")).status, "ok")
  const journal = join(root, ".docs-sdk/refactors", review + ".json")
  await mkdir(join(root, ".docs-sdk/refactors"), { recursive: true })
  const recorded = files.filter(({ before, after }) => before !== after)
  await writeFile(
    journal,
    JSON.stringify({
      review,
      snapshot: pin.revision,
      files: recorded,
      state: "pending",
      operation: "registry.install",
    }),
  )
  await writeFile(join(root, "content/setup.md"), "Externally edited pending file.")
  assert.notEqual((await command("setup", "--apply", review)).status, "ok")
  await writeFile(join(root, "content/setup.md"), recorded[0]!.after)
  const applied = await command("setup", "--apply", review)
  assert.equal(applied.status, "ok", JSON.stringify(applied.diagnostics))
  assert.equal(JSON.parse(await readFile(journal, "utf8")).state, "applied")
  assert.equal(
    await readFile(join(root, "content/setup.md"), "utf8"),
    "# Setup\n\nShared instructions.\n",
  )
  assert.equal(
    await readFile(join(root, "content/reference.md"), "utf8"),
    "# Reference\n\nExpected commands.\n",
  )
  const undo = await execute(root, parseCommand("rename", ["undo", review])!)
  assert.notEqual(undo.status, "ok")
  assert.match(JSON.stringify(undo.diagnostics), /No journal matches this refactor review/)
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

test("reviewed Registry migration detaches local copies and preserves their owned files", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-registry-migrate-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/templates"), { recursive: true })
  await mkdir(join(root, "examples"))
  const hash = (text: string) => createHash("sha256").update(text).digest("hex")
  const markdown = "---\ntitle: Setup\n---\n\n# Setup\n"
  const definition = { id: "reference", sections: [{ id: "body", markdown: "Reference body." }] }
  const example = "export default () => <button>Counter</button>\n"
  const files = [
    {
      file: "content/setup.md",
      after: markdown,
      before:
        markdown +
        "\n<!-- docs-sdk " +
        JSON.stringify({
          package: "fixture",
          name: "setup",
          version: "1",
          revision: hash(markdown),
        }) +
        " -->\n",
    },
    {
      file: "examples/counter.solid.tsx",
      after: example,
      before:
        "/* docs-sdk " +
        JSON.stringify({
          package: "fixture",
          name: "counter",
          version: "1",
          revision: hash(example),
        }) +
        " */\n" +
        example,
    },
    {
      file: "content/templates/reference.template.json",
      after: JSON.stringify(definition, null, 2) + "\n",
      before: JSON.stringify({
        registry: {
          package: "fixture",
          name: "reference",
          version: "1",
          mode: "copy",
          revision: hash(canonicalJson(definition)),
        },
        definition,
      }),
    },
  ]
  const migrate = (file: string, review?: string) =>
    execute(
      root,
      parseCommand("registry", ["migrate", file, ...(review ? ["--apply", review] : [])])!,
    )
  for (const { file, before, after } of files) {
    const source = join(root, file)
    await writeFile(source, before)
    const planned = await migrate(file)
    assert.equal(planned.status, "ok", JSON.stringify(planned.diagnostics))
    const preview = planned.result as { after: string; review: string }
    assert.equal(preview.after, after)
    assert.equal(await readFile(source, "utf8"), before)
    await writeFile(source, "Local edit\n" + before)
    assert.notEqual((await migrate(file, preview.review)).status, "ok")
    assert.equal(await readFile(source, "utf8"), "Local edit\n" + before)
    await writeFile(source, before)
    const applied = await migrate(file, preview.review)
    assert.equal(applied.status, "ok", JSON.stringify(applied.diagnostics))
    assert.equal(await readFile(source, "utf8"), after)
    const repeat = await migrate(file, preview.review)
    assert.equal((repeat.result as { status: string }).status, "already-current")
  }
})

test("installed Registry migrations verify extension, template and source bindings before removing pinning", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-registry-extension-migrate-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const inside = join(root, "node_modules/fixture-registry")
  await mkdir(inside, { recursive: true })
  const template = { id: "reference", sections: [{ id: "body", markdown: "Package reference." }] }
  await writeFile(
    join(inside, "package.json"),
    JSON.stringify({
      name: "fixture-registry",
      version: "1.0.0",
      type: "module",
      exports: { "./extension": "./extension.js" },
      docsSdkTemplates: { reference: template },
      docsSdkRegistry: {
        note: { kind: "source", source: "note.js", target: "content/sources/note.js" },
        fixture: {
          kind: "extension",
          source: "extension.js",
          target: "content/extensions/fixture.extension.ts",
          module: "fixture-registry/extension",
        },
      },
    }),
  )
  const module = join(inside, "extension.js")
  const original = 'export default { id: "fixture/registry", version: "1.0.0" }\n'
  await writeFile(module, original)
  await writeFile(join(inside, "note.js"), "export default null\n")
  const command = (name: string, args: string[]) => execute(root, parseCommand(name, args)!)
  const add = ["fixture", "--package", "fixture-registry"]
  const planned = await command("add", add)
  assert.equal(planned.status, "ok", JSON.stringify(planned.diagnostics))
  const { file, review } = planned.result as { file: string; review: string }
  const installed = await command("add", [...add, "--apply", review])
  assert.equal(installed.status, "ok", JSON.stringify(installed.diagnostics))
  const migration = await command("registry", ["migrate", file])
  assert.equal(migration.status, "ok", JSON.stringify(migration.diagnostics))
  const apply = ["migrate", file, "--apply", (migration.result as { review: string }).review]
  await writeFile(module, original + "// changed after review\n")
  assert.notEqual((await command("registry", apply)).status, "ok")
  await writeFile(module, original)
  const applied = await command("registry", apply)
  assert.equal(applied.status, "ok", JSON.stringify(applied.diagnostics))
  assert.equal(
    await readFile(join(root, file), "utf8"),
    'export { default } from "fixture-registry/extension"\n',
  )
  for (const [request, after] of [
    [["source", "note", "--package", "fixture-registry", "--mode", "package"], null],
    [
      ["template", "fixture-registry", "reference", "package"],
      JSON.stringify(template, null, 2) + "\n",
    ],
  ] as [string[], string | null][]) {
    const preview = await command("add", request)
    assert.equal(preview.status, "ok", JSON.stringify(preview.diagnostics))
    const { file, review } = preview.result as { file: string; review: string }
    assert.equal((await command("add", [...request, "--apply", review])).status, "ok")
    const plan = await command("registry", ["migrate", file])
    assert.equal(plan.status, "ok", JSON.stringify(plan.diagnostics))
    assert.equal((plan.result as { after: string | null }).after, after)
    const apply = ["migrate", file, "--apply", (plan.result as { review: string }).review]
    assert.equal((await command("registry", apply)).status, "ok")
    if (after === null) await assert.rejects(readFile(join(root, file)), { code: "ENOENT" })
    else assert.equal(await readFile(join(root, file), "utf8"), after)
    const repeated = await command("registry", apply)
    assert.equal((repeated.result as { status: string }).status, "already-current")
  }
  assert.equal(await readFile(join(inside, "note.js"), "utf8"), "export default null\n")
})
