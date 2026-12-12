import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { basename, resolve } from "node:path"
import test from "node:test"
import ts from "typescript"
import { extractSdkExports } from "@docs-sdk-dev/typescript"
import { createSemanticLoader, openPinnedReader } from "@docs-sdk-dev/reader"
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

test("public contracts preserve declared defaults, overloads and compound component members", () => {
  const file = "/contract.ts"
  const text = [
    "export interface Options {",
    "  /** Maximum number of results. @defaultValue 10 */",
    "  limit?: 10 | 20",
    "  changed?(state: { status: 'ready' | 'error' }): void",
    "}",
    "export declare function open(config: Options): { readonly pending: boolean }",
    "export declare function open(query: string): string",
    "export declare const Panel: { Root(props: Options): void }",
    "interface Box<T> { value: T }",
    "export declare function pair(left: Box<string>, right: Box<number>): void",
  ].join("\n")
  const options = { noLib: true, declaration: true, emitDeclarationOnly: true, types: [] }
  const host: ts.CompilerHost = {
    ...ts.createCompilerHost(options),
    fileExists: (name) => name === file,
    getSourceFile: (name) =>
      name === file ? ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true) : undefined,
  }
  const program = ts.createProgram([file], options, host)
  const facts = extractSdkExports(
    program,
    { source: file, scope: "example", includeMembers: true },
    () => ({ source: "contract.ts", revision: digest(text) }),
  )
  const option = facts.find(({ data }) => data.name === "Options")?.data.members
  const panel = facts.find(({ data }) => data.name === "Panel")?.data.members
  const open = facts.find(({ data }) => data.name === "open")?.data.members
  assert.ok(option?.some((row) => row.path === "limit" && row.optional && row.default === "10"))
  assert.ok(option?.some((row) => row.path === "changed().state.status"))
  assert.ok(panel?.some((row) => row.path === "Root().props.limit" && row.type.includes("20")))
  assert.ok(open?.some((row) => row.path === "(1).pending" && row.kind === "property"))
  assert.ok(open?.some((row) => row.path === "(2).query" && row.type === "string"))
  const pair = facts.find(({ data }) => data.name === "pair")?.data.members
  assert.deepEqual(
    pair?.filter((row) => row.kind === "property").map(({ path, type }) => [path, type]),
    [
      ["().left.value", "string"],
      ["().right.value", "number"],
    ],
  )
})

test("nested third-party declarations stay in the host's type contract", () => {
  const file = "/node_modules/create-docs-sdk/dist/index.d.ts"
  const hostTypes = "/node_modules/create-docs-sdk/node_modules/host/dist/index.d.ts"
  const sources = new Map([
    [file, "export interface Options extends HostOptions { project: string }"],
    [hostTypes, "interface HostOptions { hostSetting: string }"],
  ])
  const options = { noLib: true, types: [] }
  const host: ts.CompilerHost = {
    ...ts.createCompilerHost(options),
    fileExists: (name) => sources.has(name),
    getSourceFile: (name) => {
      const source = sources.get(name)
      return source === undefined
        ? undefined
        : ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true)
    },
  }
  const program = ts.createProgram([...sources.keys()], options, host)
  const [fact] = extractSdkExports(
    program,
    { source: file, scope: "example", includeMembers: true },
    () => ({ source: "index.d.ts", revision: "fixture" }),
  )
  assert.deepEqual(
    fact?.data.members?.map(({ path }) => path),
    ["project"],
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
    "packages/site/dist/config.d.ts",
  ])
  const markdown = await publication.readText("content/sdk/site-config/index.md")
  assert.match(markdown, /declare function defineConfig\(config: DocsConfig\): DocsConfig/)
  assert.match(
    markdown,
    /declare function defineConfig\(config: DocsConfigFactory\): DocsConfigFactory/,
  )
  assert.match(markdown, /export type DocsConfig = ProjectConfig &/)
  assert.match(
    await publication.readText("sdk/site-config/index.html"),
    /<h2[^>]*><a [^>]*href="#theme-preset"[^>]*>ThemePreset<\/a><\/h2>/,
  )
})
