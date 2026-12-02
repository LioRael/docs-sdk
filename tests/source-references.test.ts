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

test("an MDX Example reference resolves the same named asset and keeps its fallback in portable reads", async () => {
  const { componentRegistry } = await import("@docs-sdk-dev/core")
  const example = defineExample({ id: "button-basic", source: source.module("examples/button.tsx", { export: "Primary" }), markdown: "A **primary** button." })
  const registry = componentRegistry([], [], "docs.config.ts", [example])
  const { compileMarkdown } = await import("../packages/core/src/markdown.ts")
  const compiled = compileMarkdown('<Example ref="button-basic" />', "guide.mdx", undefined, 1, undefined, undefined, registry)
  assert.match(compiled.html, /data-docs-example="examples\/button.tsx"/)
  assert.match(compiled.markdown, /A \*\*primary\*\* button/)
  assert.deepEqual(compiled.embeddedExamples, [example.example])
  assert.throws(() => compileMarkdown('<Example ref="missing" />', "guide.mdx", undefined, 1, undefined, undefined, registry), { code: "DOCS_EXAMPLE_INVALID" })
})

test("registered islands preserve the named source export and legacy module path", async () => {
  const { componentRegistry } = await import("@docs-sdk-dev/core")
  const { compileMarkdown } = await import("../packages/core/src/markdown.ts")
  const registry = componentRegistry([
    { name: "Named", web: source.module("site/widgets.tsx", { export: "Panel" }), markdown: () => "Panel" },
    { name: "Legacy", web: "site/panel.tsx", markdown: () => "Legacy panel" },
  ])
  const page = compileMarkdown("<Named />\n\n<Legacy />", "guide.mdx", undefined, 1, undefined, undefined, registry)
  assert.deepEqual(page.islands, [
    { name: "Legacy", module: "site/panel.tsx" },
    { name: "Named", module: "site/widgets.tsx", export: "Panel" },
  ])
})

test("an explicitly filtered component extracts real named properties from open or union props and rejects missing names", async () => {
  const declaration = 'type Props = { [key: string]: unknown; action: string } | { action: number }; export declare function Button(props: Props): void;'
  const ctx = { scope:"ui", files:["ui.d.ts"], glob:()=>[], stat:async()=>undefined, read:async()=>({text:declaration,revision:"pin"}) }
  const options={ entry:"ui.d.ts",select:["Button"] }
  await assert.rejects(components(options)(ctx),/Expected concrete object props/)
  const [record]=await components({...options,props:{Button:["action"]}})(ctx)
  assert.deepEqual(record?.entities?.filter(e=>e.type==="prop").map(e=>e.id),["prop:ui/button#action"])
  await assert.rejects(components({...options,props:{Button:["sketch"]}})(ctx),/Missing selected prop sketch/)
})
