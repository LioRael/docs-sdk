import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { basename, resolve } from "node:path"
import test from "node:test"
import ts from "typescript"
import { extractSdkExports } from "@docs-sdk-dev/typescript"
import { createSemanticLoader, openPinnedReader } from "@docs-sdk-dev/core/reader"
import { buildSite } from "../packages/cli/src/operations.ts"
import { digest } from "../packages/node/src/project.ts"

test("the SDK reference extracts emitted overloads, inferred declarations and public aliases from a host Program", async (t) => {
  const workspace = resolve(".docs-sdk")
  await mkdir(workspace, { recursive: true })
  const dir = await mkdtemp(resolve(workspace, "sdk-program-"))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const source = resolve(dir, "entry.ts")
  await writeFile(
    source,
    [
      'export { lookup as find, config, type Lookup } from "./internal.js"',
      'export * as internals from "./internal.js"',
      "export default { active: true }",
    ].join("\n"),
  )
  await writeFile(
    resolve(dir, "internal.ts"),
    [
      "/** Look up an item. */",
      "export function lookup(id: number): number",
      "export function lookup(id: string): string",
      "export function lookup(id: number | string) { return id }",
      "export const config = { ready: true }",
      "export type Lookup = { id: number }",
    ].join("\n"),
  )
  const program = ts.createProgram([source], {
    module: ts.ModuleKind.NodeNext,
    declaration: true,
    emitDeclarationOnly: true,
    types: [],
  })
  const locate = (file: ts.SourceFile) => ({
    source: basename(file.fileName),
    revision: digest(file.text),
  })
  const facts = extractSdkExports(
    program,
    { source, scope: "demo", exports: ["find", "config", "Lookup", "internals", "default"] },
    locate,
  )
  assert.deepEqual(
    facts.map((fact) => fact.id),
    ["find", "config", "Lookup", "internals", "default"].map((name) => "symbol:demo/" + name),
  )
  const find = facts[0]!
  assert.equal(find.data.declarationName, "lookup")
  assert.equal(find.data.description, "Look up an item.")
  assert.match(find.data.declaration, /lookup\(id: number\): number/)
  assert.match(find.data.declaration, /lookup\(id: string\): string/)
  assert.doesNotMatch(find.data.declaration, /return id/)
  assert.deepEqual(
    find.provenance.map((item) => [item.source, item.symbol, item.range?.start]),
    [
      ["entry.ts", "find", 1],
      ["internal.ts", "lookup", 2],
      ["internal.ts", "lookup", 3],
      ["internal.ts", "lookup", 4],
    ],
  )
  assert.match(facts[1]!.data.declaration, /ready: boolean/)
  assert.match(facts[2]!.data.declaration, /type Lookup/)
  assert.match(facts[3]!.data.declaration, /export \* as internals/)
  assert.match(facts[4]!.data.declaration, /active: boolean/)
  assert.throws(
    () => extractSdkExports(program, { source, scope: "demo", exports: ["private"] }, locate),
    { code: "DOCS_TYPESCRIPT_REFERENCE", message: 'Missing public export "private".' },
  )
})

test("the real Site configuration reference publishes declarations and traceable re-exports", async (t) => {
  const workspace = resolve(".docs-sdk")
  await mkdir(workspace, { recursive: true })
  const root = await mkdtemp(resolve(workspace, "sdk-reference-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const name of ["content", "docs.config.ts"])
    await cp(resolve("examples/sdk-reference", name), resolve(root, name), { recursive: true })
  const build = await buildSite(root)
  const site = resolve(root, build.directory)
  const publication = await openPinnedReader(build.inventoryRevision, {
    sha256: digest,
    readBytes: (path) => readFile(resolve(site, path)),
  })
  assert.ok(publication.manifest.semantic)
  const reader = createSemanticLoader(publication.manifest.semantic, publication.readText)
  const symbol = "symbol:sdk/site-config/defineConfig"
  assert.deepEqual(
    (await reader.relations("section:sdk/site-config#define-config", { type: "derivedFrom" })).map(
      (edge) => edge.target,
    ),
    [symbol],
  )
  const resolution = await reader.resolve(symbol)
  assert.equal(resolution.status, "exact")
  assert.deepEqual([...new Set(resolution.value.provenance.map((item) => item.source))].sort(), [
    "content/sources/site-config.json",
    "packages/cli/dist/config.d.ts",
    "packages/site/dist/config.d.ts",
  ])
  const markdown = await publication.readText("content/sdk/site-config/index.md")
  assert.match(markdown, /declare function defineConfig\(config: DocsConfig\): DocsConfig/)
  assert.match(
    markdown,
    /declare function defineConfig\(config: DocsConfigFactory\): DocsConfigFactory/,
  )
  assert.match(markdown, /Severity overrides and reasoned exceptions/)
  assert.match(
    await publication.readText("sdk/site-config/index.html"),
    /<h2[^>]*>ThemePreset<\/h2>/,
  )
})
