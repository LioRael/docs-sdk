import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { buildSemanticIndex, canonicalJson, createCompiler, createManifest, defineCollection, defineTemplate, markdown,
  type Document, type EntityInput } from "@docs-sdk-dev/core"
import { createReader, createSemanticReader } from "@docs-sdk-dev/core/reader"
import { componentReference, propsTable } from "../packages/solid/src/component-reference.ts"

const digest = (text: string) => createHash("sha256").update(text).digest("hex")
const compiler = createCompiler(async path => ({ text: path === "plain.md" ? "Just prose." : "Fragment", revision: `rev:${path}` }))
const component = (context: Record<string, string>, name = "Widget"): EntityInput => ({
  id: "component:ui/widget", type: "component", context, data: { name },
  provenance: [{ source: "src/widget.tsx", revision: "r1", range: { start: 1, end: 3 }, evidence: "extracted" }],
})
const template = defineTemplate<{ text: string }>({ id: "t", source: "t.ts", sections: [
  { id: "overview", title: "Overview", build: ({ data, source }) => ({ ...markdown(data.text, source), derivedFrom: ["component:ui/widget"] }) },
] })
const collection = defineCollection({ id: "ui", scope: "ui", template, source: "entries.ts", load: () => [] })
async function editions(entities: (locale: string) => EntityInput[]) {
  return compiler.collection(collection, ["en", "fr"].map(locale => ({
    id: "widget", title: `Widget ${locale}`, dimensions: { version: "v1", locale }, data: { text: `Text ${locale}` },
    entities: entities(locale),
  })), { definitionRevision: "d" })
}

test("plain Markdown stays simple: one document entity and one body section", async () => {
  const doc = await compiler.page({ scope: "guide", id: "intro", title: "Intro", file: "plain.md" })
  const { index, diagnostics } = buildSemanticIndex([doc], { digest })
  assert.deepEqual(diagnostics, [])
  assert.deepEqual(index.entities.map(entity => entity.id), ["document:guide/intro", "section:guide/intro#body"])
  assert.deepEqual(index.relations.map(relation => relation.id), ["contains:document:guide/intro->section:guide/intro#body"])
  assert.equal(index.entities[0]!.variants[0]!.variantId, "document:guide/intro")
})

test("editions are variants of one entity; locale-independent facts merge across them", async () => {
  const docs = await editions(() => [component({ version: "v1" })])
  const { index, diagnostics } = buildSemanticIndex(docs, { digest })
  assert.deepEqual(diagnostics, [])
  const document = index.entities.find(entity => entity.id === "document:ui/widget")!
  assert.deepEqual(document.variants.map(variant => variant.variantId),
    ["document:ui/widget@locale=en,version=v1", "document:ui/widget@locale=fr,version=v1"])
  const widget = index.entities.find(entity => entity.id === "component:ui/widget")!
  assert.equal(widget.variants.length, 1)
  assert.equal(index.relations.filter(relation => relation.type === "derivedFrom").length, 2)
  assert.equal(document.variants[0]!.provenance[0]!.source, "entries.ts", "entry provenance names where entries are declared")

  const reader = createSemanticReader(index)
  const fr = reader.resolve("component:ui/widget", { version: "v1", locale: "fr" })
  assert.equal(fr.status, "exact")
  assert.deepEqual(reader.resolve("component:ui/widget", { version: "v2" }),
    { status: "unsupported-context", available: [{ version: "v1" }] })
  assert.deepEqual(reader.resolve("component:ui/none"), { status: "not-found" })
  const ambiguous = reader.resolve("document:ui/widget", { version: "v1" })
  assert.equal(ambiguous.status, "unsupported-context", "a partial request never silently picks a locale")
  assert.deepEqual(reader.relations("component:ui/widget", { direction: "in" }).map(relation => relation.source),
    ["section:ui/widget#overview", "section:ui/widget#overview"])
  assert.deepEqual(reader.relations("component:ui/widget", { direction: "in", context: { locale: "fr", version: "v1" } })
    .map(relation => relation.context), [{ locale: "fr", version: "v1" }])
})

test("variants that match equally are ambiguous, not guessed", () => {
  const reader = createSemanticReader({ schemaVersion: 1, relations: [], entities: [{ id: "api:x", type: "api", variants: [
    { variantId: "api:x@framework=solid", context: { framework: "solid" }, revision: "a", data: {}, provenance: [] },
    { variantId: "api:x@version=v1", context: { version: "v1" }, revision: "b", data: {}, provenance: [] },
  ] }] })
  assert.deepEqual(reader.resolve("api:x", { framework: "solid", version: "v1" }),
    { status: "ambiguous", candidates: [{ framework: "solid" }, { version: "v1" }] })
})

test("conflicting facts, unknown targets and malformed IDs are diagnostics", async () => {
  const conflict = await editions(locale => [component({ version: "v1" }, `Widget ${locale}`)])
  assert.deepEqual(buildSemanticIndex(conflict, { digest }).diagnostics.map(item => item.code), ["DOCS_ENTITY_CONFLICT"])
  const dangling = await editions(() => [])
  assert.deepEqual([...new Set(buildSemanticIndex(dangling, { digest }).diagnostics.map(item => item.code))], ["DOCS_RELATION_UNKNOWN"])
  const malformed = await editions(() => [{ ...component({ version: "v1" }), id: "widget" }])
  assert.ok(buildSemanticIndex(malformed, { digest }).diagnostics.some(item => item.code === "DOCS_ENTITY_INVALID_ID"))
})

test("revisions are deterministic and change only with the facts they cover", async () => {
  const build = async (text: string) => {
    const docs = await compiler.collection(collection, [{ id: "widget", title: "Widget", data: { text },
      entities: [component({})] }], { definitionRevision: "d" })
    return buildSemanticIndex(docs, { digest }).index
  }
  const first = await build("One")
  assert.equal(canonicalJson(first), canonicalJson(await build("One")))
  const second = await build("Two")
  const revision = (index: typeof first, id: string) => index.entities.find(entity => entity.id === id)!.variants[0]!.revision
  assert.notEqual(revision(first, "section:ui/widget#overview"), revision(second, "section:ui/widget#overview"))
  assert.equal(revision(first, "component:ui/widget"), revision(second, "component:ui/widget"))
  assert.equal(revision(first, "document:ui/widget"), revision(second, "document:ui/widget"))
})

test("document reader explains a miss instead of returning a different edition", async () => {
  const manifest = createManifest(await editions(() => [component({ version: "v1" })]), "build")
  const reader = createReader(manifest, async () => "")
  assert.equal(reader.resolve({ scope: "ui", id: "widget", dimensions: { version: "v1", locale: "en" } }).status, "exact")
  assert.deepEqual(reader.resolve({ scope: "ui", id: "widget", dimensions: { version: "v2", locale: "en" } }), {
    status: "unsupported-context", available: [{ version: "v1", locale: "en" }, { version: "v1", locale: "fr" }] })
  assert.deepEqual(reader.resolve({ scope: "ui", id: "nothing" }), { status: "not-found" })
})

test("component reference extracts typed props from real source and traces them to line ranges", async () => {
  const read = async (path: string) => {
    const text = await readFile(path, "utf8")
    return { text, revision: digest(text) }
  }
  const collection = componentReference({ id: "components", scope: "components", source: "content/project.ts", entries: [{
    id: "disclosure", title: "Disclosure", dimensions: { version: "v1", locale: "en" },
    data: { source: "site/disclosure.tsx", export: "Disclosure", example: "site/disclosure-example.tsx",
      summary: "Reveal content.", accessibility: "Keyboard operable." },
  }] }, read)
  const [doc] = await createCompiler(read).collection(collection, await collection.load(), { definitionRevision: "d" }) as [Document]
  const { index, diagnostics } = buildSemanticIndex([doc], { digest })
  assert.deepEqual(diagnostics, [])
  const reader = createSemanticReader(index)
  const props = reader.relations("component:components/disclosure", { type: "contains" })
    .map(relation => reader.resolve(relation.target, { version: "v1" }))
    .map(result => result.status === "exact" ? result.value : assert.fail(JSON.stringify(result)))
  assert.deepEqual(props.map(prop => prop.data), [
    { name: "title", type: "string", required: true, description: "Text of the disclosure summary." },
    { name: "children", type: "JSX.Element", required: true, description: "Content revealed when the disclosure opens." },
    { name: "defaultOpen", type: "boolean", required: false, description: "Whether the disclosure starts expanded." },
  ])
  const source = (await readFile("site/disclosure.tsx", "utf8")).split("\n")
  for (const prop of props) {
    const { range, symbol } = prop.provenance[0]!
    assert.match(source[range!.start - 1]!, new RegExp(`^\\s*${(prop.data as { name: string }).name}\\??:`))
    assert.equal(symbol, `DisclosureProps.${(prop.data as { name: string }).name}`)
  }
  const table = doc.sections.find(section => section.id === "props")!.artifacts[0]!.markdown
  assert.equal(table, propsTable(props.map(prop => prop.data as Parameters<typeof propsTable>[0][number])),
    "the Markdown table is a projection of the extracted facts in declaration order")
  const trace = reader.trace("section:components/disclosure#examples", { version: "v1", locale: "en" })
  assert.equal(trace.status, "exact")
  if (trace.status === "exact") assert.deepEqual(trace.value.map(step => step.entity),
    ["section:components/disclosure#examples", "example:site/disclosure-example.tsx"])
  assert.deepEqual(reader.relations("example:site/disclosure-example.tsx").map(relation => [relation.type, relation.target]),
    [["demonstrates", "component:components/disclosure"]])
  assert.equal(doc.provenance[0]!.source, "content/project.ts")
})
