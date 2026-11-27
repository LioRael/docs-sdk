import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import ts from "typescript"
import { packageExportCoverage, resolvePackageEntries } from "@docs-sdk-dev/typescript"

test("conditional exports use the consumer's resolution mode and coverage keeps subpath aliases separate", async t => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "docs-sdk-exports-")))
  t.after(() => rm(root, { recursive: true, force: true }))
  const directory = join(root, "node_modules", "widgets")
  await mkdir(directory, { recursive: true })
  const manifest = { name: "widgets", exports: {
    ".": { import: "./entry.d.mts", require: "./entry.d.cts" },
    "./alias": "./alias.d.mts", "./private": null, "./feature/*": "./feature/*.d.ts",
  } }
  await writeFile(join(directory, "package.json"), JSON.stringify(manifest))
  await writeFile(join(directory, "entry.d.mts"), "export interface Options { label: string }\nexport declare const Button: string")
  await writeFile(join(directory, "entry.d.cts"), "export declare const Legacy: string")
  await writeFile(join(directory, "alias.d.mts"), 'export { Button as Action } from "./entry.mjs"')
  const options = { module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, noLib: true }
  const consumer = join(root, "consumer.mts")
  const esm = resolvePackageEntries(manifest, consumer, options, ts.sys, ts.ModuleKind.ESNext)
  const cjs = resolvePackageEntries(manifest, consumer, options, ts.sys, ts.ModuleKind.CommonJS)
  assert.equal(cjs.entries[0]?.source, join(directory, "entry.d.cts"))
  assert.equal(esm.entries[0]?.source, join(directory, "entry.d.mts"))
  assert.deepEqual(esm.diagnostics, [{ specifier: "widgets/feature/*", reason: "pattern" }])
  const program = ts.createProgram(esm.entries.map(entry => entry.source), options)
  const coverage = packageExportCoverage(program, esm.entries, [{ specifier: "widgets", name: "Button" }, { specifier: "widgets", name: "Action" }, { specifier: "widgets/feature/modal", name: "Modal" }])
  assert.deepEqual(coverage.unchecked, [{ specifier: "widgets/feature/modal", name: "Modal" }])
  assert.deepEqual(coverage.missing, [{ specifier: "widgets", name: "Options" }, { specifier: "widgets/alias", name: "Action" }])
  assert.deepEqual(coverage.stale, [{ specifier: "widgets", name: "Action" }])
})
