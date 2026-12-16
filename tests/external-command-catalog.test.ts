import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, readFile, rm } from "node:fs/promises"
import { resolve } from "node:path"
import test from "node:test"
import { createSemanticLoader, openPinnedReader } from "@docs-sdk-dev/reader"
import { commandCatalog } from "../examples/command-catalog/src/catalog.ts"
import { buildSite } from "../packages/cli/src/operations.ts"
import { digest } from "../packages/node/src/project.ts"

const example = "examples/command-catalog"
const source = "content/sources/acme.json"

test("external CLI discovery publishes exact alias metadata and traces its workflow contract", async (t) => {
  const workspace = resolve(".docs-sdk")
  await mkdir(workspace, { recursive: true })
  const root = await mkdtemp(resolve(workspace, "command-catalog-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const name of ["content", "src", "docs.config.ts"])
    await cp(resolve(example, name), resolve(root, name), { recursive: true })

  const build = await buildSite(root)
  const site = resolve(root, build.directory)
  const publication = await openPinnedReader(build.inventoryRevision, {
    sha256: digest,
    readBytes: (path) => readFile(resolve(site, path)),
  })
  const original = await readFile(resolve(root, source), "utf8")
  const acme = (JSON.parse(original) as { commands: unknown[] }).commands[0]
  const lenso = (
    JSON.parse(await readFile(resolve(root, "content/sources/lenso.json"), "utf8")) as {
      commands: unknown[]
    }
  ).commands[0]
  assert.equal(publication.manifest.documents.length, 16)
  assert.ok(publication.manifest.semantic)
  const semantic = createSemanticLoader(publication.manifest.semantic, publication.readText)
  const hello = await semantic.resolve("command:acme/hello")
  assert.equal(hello.status, "exact")
  assert.deepEqual(hello.value.data, acme)
  assert.deepEqual(hello.value.provenance, [
    { source, symbol: "/commands/0", revision: digest(original) },
  ])
  const cache = await semantic.resolve("command:lenso/cache/path")
  assert.equal(cache.status, "exact")
  assert.deepEqual(cache.value.data, lenso)
  assert.deepEqual(
    (await semantic.relations("section:acme/hello#contract", { type: "derivedFrom" })).map(
      (edge) => edge.target,
    ),
    ["command:acme/hello"],
  )

  const markdown = await publication.readText("content/acme/hello/index.md")
  assert.ok(markdown.includes("`--name` (text). Who to greet"))
  assert.ok(markdown.includes('"minLength": 1'))
  assert.ok(markdown.includes('"effects": []') && markdown.includes('"verification": null'))
  assert.ok(markdown.includes("Who should Acme greet?"))
  assert.match(await publication.readText("acme/hello/index.html"), /<code>acme\/hello<\/code>/)
  assert.match(
    await publication.readText("content/lenso/cache.path/index.md"),
    /did not declare a workflow contract/,
  )
})

test("the external catalog rejects malformed schemas and duplicate aliases with their source key", async () => {
  const { source: provider } = commandCatalog({ executable: "acme", scope: "acme", source })
  const text = await readFile(resolve(example, source), "utf8")
  const original = JSON.parse(text) as { commands: Record<string, unknown>[] }
  for (const [input, message] of [
    ["{", /Invalid command catalog JSON/],
    [
      JSON.stringify({ ...original, schema_version: 2 }),
      /Expected a schema-version-1 command catalog/,
    ],
    [
      JSON.stringify({
        ...original,
        commands: [{ ...original.commands[0], cli_input_schema: [] }],
      }),
      /\/commands\/0: Invalid command entry/,
    ],
    [
      JSON.stringify({ ...original, commands: [original.commands[0], original.commands[0]] }),
      /\/commands\/1: Duplicate command hello/,
    ],
  ] as const) {
    await assert.rejects(
      async () =>
        provider.load({
          scope: "test",
          files: [],
          glob: () => [],
          stat: async () => undefined,
          read: async () => ({ text: input, revision: "fixture" }),
        }),
      { code: "DOCS_COMMAND_CATALOG", location: { source }, message },
    )
  }
})
