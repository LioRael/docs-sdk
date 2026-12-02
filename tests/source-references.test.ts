import assert from "node:assert/strict"
import test from "node:test"
import { defineExample, source } from "@docs-sdk-dev/core"
import { components } from "@docs-sdk-dev/typescript"

test("typed component references resolve verified installed declarations and refuse version drift", async () => {
  const files: Record<string, string> = {
    "/node_modules/demo/package.json": JSON.stringify({ name: "demo", version: "1.0.0", exports: { ".": { types: "./index.d.ts" } } }),
    "/node_modules/demo/index.d.ts": "export interface Props { title: string }; export declare function Button(props: Props): any;",
  }
  const context = { scope: "api", files: [], glob: () => [], stat: async () => undefined,
    read: async () => { throw Error("Unexpected project source read") },
    readDeclaration(path: string) { const text = files[path]; return text === undefined ? undefined : { text, revision: "fixture-revision" } } }
  const ref = source.package("demo", { version: "1.0.0", export: "Button" })
  const [entry] = await components({ entry: ref })(context)
  assert.equal(entry?.id, "button")
  assert.equal(entry?.source, "node_modules/demo/index.d.ts")
  assert.ok(entry?.entities?.some(entity => entity.type === "prop"))
  await assert.rejects(components({ entry: { ...ref, version: "2.0.0" } })(context), { code: "DOCS_SOURCE_REFERENCE" })
  await assert.rejects(components({ entry: { ...ref, export: "Absent" } })(context), { code: "DOCS_TYPESCRIPT_ENTRY" })
})
test("example definitions preserve named executable exports and portable content", () => {
  const example = defineExample({ id: "basic", source: source.module("./examples/button.tsx", { export: "Primary" }), markdown: "Primary button." })
  assert.equal(example.markdown, "Primary button.")
  assert.deepEqual(example.example, { id: "basic", source: "examples/button.tsx", export: "Primary" })
  assert.throws(() => source.file("../secret.ts"), { code: "DOCS_SOURCE_REFERENCE" })
})
