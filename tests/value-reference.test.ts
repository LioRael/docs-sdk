import assert from "node:assert/strict"
import test from "node:test"
import { componentRegistry, createCompiler, createSemanticReader, buildSemanticIndex, value, valueToken, resolveValue } from "@docs-sdk-dev/core"

test("the same entity-field reference produces escaped Markdown, MDX, JSON and typed template output with provenance", async () => {
  const ref = value.entity("component:button", "props.size")
  const token = valueToken(ref)
  const sources: Record<string, string> = { "a.md": "Value " + token + "\n\n`" + token + "`",
    "a.mdx": 'Value <Value ref="entity:component:button" select="props.size" />\n\n<Badge label={ref("data.version")} />',
    "a.json": "{}" }
  const read = async (file: string) => ({ text: sources[file]!, revision: "r1" })
  const components = componentRegistry([{ name: "Badge", props: { label: { type: "string" } }, markdown: ({props}) => String(props.label) }])
  for (const size of ["small", "<large>"]) {
    const index = buildSemanticIndex([], { digest: text => text, entities: [
      { id: "component:button", type: "component", data: { props: { size } }, provenance: [{source: "button.ts"}] },
    ] })
    const facts = createSemanticReader(index.index)
    const compiler = createCompiler(read, undefined, undefined, { facts, values: { data: {version: "v9"} }, components })
    const input = { id: "a", title: "A", scope: "guide" }
    const files = await Promise.all([
      compiler.page({...input, file: "a.md"}), compiler.page({...input, file: "a.mdx"}),
      compiler.page({...input, file: "a.json", content: {schemaVersion: 1, blocks: [{type: "paragraph", children: [{type: "text", value: token}]}]}}),
    ])
    const generated = await compiler.collection({id: "cards", scope: "guide", load: () => [], template: {
      id: "card", source: "template.ts", sections: [{id: "size", build: () => ({markdown: valueToken(ref)})}],
    }}, [{id: "card", title: "Card", data: {}}], {definitionRevision: "v1"})
    for (const doc of [...files, ...generated]) {
      const a = doc.sections[0]!.artifacts[0]!
      assert.ok(a.html.includes(size === "small" ? "small" : "&#x3C;large>") || a.html.includes("&lt;large"), a.html)
      assert.ok(a.derivedFrom?.includes("component:button"))
      assert.ok(a.provenance.some(p => p.source === "button.ts"))
    }
    assert.match(files[1]!.sections[0]!.artifacts[0]!.markdown, /v9/)
    assert.ok(files[0]!.sections[0]!.artifacts[0]!.markdown.includes(token))
  }
})
test("providers declare stable references and report nested missing values and cycles at the caller", () => {
  const at = { source: "guide.mdx", line: 4 }
  assert.throws(() => resolveValue(value.compute("version"), { computed: {version: (_, read) => ({value: read(value.compute("version"))})} }, at), {code: "DOCS_VALUE_CYCLE", location: at})
  assert.throws(() => resolveValue(value.data("field"), {data: {}}, at), {code: "DOCS_VALUE_MISSING", location: at})
})
test("writable MDX bindings require site authorization at the actual source line", async () => {
  const components = componentRegistry([{ name: "Slider", props: {value: {type: "number"}}, markdown: () => "Slider" }])
  const compiler = createCompiler(async () => ({text: '\n<Slider bind:value="context.radius" />', revision: "v1"}), undefined, undefined, {
    components, values: {context: {radius: 8}},
    contextBridge: {keys: [{id: "radius", default: 8}], grants: {Slider: {read: ["radius"]}}},
  })
  await assert.rejects(compiler.page({id: "radius", scope: "guide", title: "Radius", file: "guide.mdx"}),
    {code: "DOCS_CONTEXT_UNAUTHORIZED", location: {source: "guide.mdx", line: 2}})
})
test("JSON value descriptors resolve typed component attributes and included fragment parameters before projection", async () => {
  const {composeContent} = await import("@docs-sdk-dev/reader/composition")
  const {content} = await import("@docs-sdk-dev/core/content")
  const fragments = buildSemanticIndex([], {digest: text => text, entities: [{
    id: "fragment:install", type: "fragment", data: {schemaVersion: 1, parameters: {pkg: {type: "string"}}, blocks: [
      content.value(value.param("pkg")), {type: "custom", name: "radius", attrs: {radius: {$value: value.context("radius")}}},
    ]}, provenance: [{source: "install.json"}],
  }]})
  const actual = composeContent(content.group([{type: "include", target: "fragment:install", arguments: {pkg: "pnpm"}}]), {kind: "placement", placement: "doc"}, {},
    {value: ref => ref.key === "radius" ? 12 : "unknown", blocks: new Map([["radius", {project(attrs) {assert.deepEqual(attrs, {radius: 12}); return [content.paragraph("12px")]}}]])}, createSemanticReader(fragments.index))
  assert.deepEqual(actual.content.blocks, [content.paragraph("pnpm"), content.paragraph("12px")])
})
