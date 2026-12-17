import { readCollection } from "./fixtures/read-collection.ts"
import { inlineSource } from "@docs-sdk-dev/core/sources"
import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { setImmediate } from "node:timers/promises"
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import {
  buildSemanticIndex,
  canonicalJson,
  createCompiler,
  encodeSemanticShards,
  shardKey,
  createManifest,
  markdown,
  type Document,
  type EntityInput,
} from "@docs-sdk-dev/core"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import { buildSourceIndex } from "@docs-sdk-dev/core"
import { createReader, createSemanticLoader, createSemanticReader } from "@docs-sdk-dev/reader"
import { componentReference, propsTable } from "../packages/solid/src/component-reference.ts"

const digest = (text: string) => createHash("sha256").update(text).digest("hex")
const compiler = createCompiler(async (path) => ({
  text: path === "plain.md" ? "Just prose." : "Fragment",
  revision: `rev:${path}`,
}))
const component = (context: Record<string, string>, name = "Widget"): EntityInput => ({
  id: "component:ui/widget",
  type: "component",
  context,
  data: { name },
  provenance: [
    {
      source: "src/widget.tsx",
      revision: "r1",
      range: { start: 1, end: 3 },
      evidence: "extracted",
    },
  ],
})
const template = defineTemplate<{ text: string }>({
  id: "t",
  source: "t.ts",
  sections: [
    {
      id: "overview",
      title: "Overview",
      build: ({ data, source }) => ({
        ...markdown(data.text, source),
        derivedFrom: ["component:ui/widget"],
      }),
    },
  ],
})
const collection = defineCollection({
  id: "ui",
  scope: "ui",
  template,
  source: "entries.ts",
  from: inlineSource<never>([]),
})
async function editions(entities: (locale: string) => EntityInput[]) {
  return compiler.collection(
    collection,
    ["en", "fr"].map((locale) => ({
      id: "widget",
      title: `Widget ${locale}`,
      dimensions: { version: "v1", locale },
      data: { text: `Text ${locale}` },
      entities: entities(locale),
    })),
    { definitionRevision: "d" },
  )
}

test("plain Markdown stays simple: one document entity and one body section", async () => {
  const doc = await compiler.page({ scope: "guide", id: "intro", title: "Intro", file: "plain.md" })
  const { index, diagnostics } = buildSemanticIndex([doc], { digest })
  assert.deepEqual(diagnostics, [])
  assert.deepEqual(
    index.entities.map((entity) => entity.id),
    ["document:guide/intro", "section:guide/intro#body"],
  )
  assert.deepEqual(
    index.relations.map((relation) => relation.id),
    ["contains:document:guide/intro->section:guide/intro#body"],
  )
  assert.equal(index.entities[0]!.variants[0]!.variantId, "document:guide/intro")
})

test("editions are variants of one entity; locale-independent facts merge across them", async () => {
  const docs = await editions(() => [component({ version: "v1" })])
  const { index, diagnostics } = buildSemanticIndex(docs, { digest })
  assert.deepEqual(diagnostics, [])
  const document = index.entities.find((entity) => entity.id === "document:ui/widget")!
  assert.deepEqual(
    document.variants.map((variant) => variant.variantId),
    ["document:ui/widget@locale=en,version=v1", "document:ui/widget@locale=fr,version=v1"],
  )
  const widget = index.entities.find((entity) => entity.id === "component:ui/widget")!
  assert.equal(widget.variants.length, 1)
  assert.equal(index.relations.filter((relation) => relation.type === "derivedFrom").length, 2)
  assert.equal(
    document.variants[0]!.provenance[0]!.source,
    "entries.ts",
    "entry provenance names where entries are declared",
  )

  const reader = createSemanticReader(index)
  const fr = reader.resolve("component:ui/widget", { version: "v1", locale: "fr" })
  assert.equal(fr.status, "exact")
  assert.deepEqual(reader.resolve("component:ui/widget", { version: "v2" }), {
    status: "unsupported-context",
    available: [{ version: "v1" }],
  })
  assert.deepEqual(reader.resolve("component:ui/none"), { status: "not-found" })
  const ambiguous = reader.resolve("document:ui/widget", { version: "v1" })
  assert.equal(
    ambiguous.status,
    "unsupported-context",
    "a partial request never silently picks a locale",
  )
  assert.deepEqual(
    reader.relations("component:ui/widget", { direction: "in" }).map((relation) => relation.source),
    ["section:ui/widget#overview", "section:ui/widget#overview"],
  )
  assert.deepEqual(
    reader
      .relations("component:ui/widget", {
        direction: "in",
        context: { locale: "fr", version: "v1" },
      })
      .map((relation) => relation.context),
    [{ locale: "fr", version: "v1" }],
  )
})

test("variants that match equally are ambiguous, not guessed", () => {
  const reader = createSemanticReader({
    schemaVersion: 1,
    relations: [],
    entities: [
      {
        id: "api:x",
        type: "api",
        variants: [
          {
            variantId: "api:x@framework=solid",
            context: { framework: "solid" },
            revision: "a",
            data: {},
            provenance: [],
          },
          {
            variantId: "api:x@version=v1",
            context: { version: "v1" },
            revision: "b",
            data: {},
            provenance: [],
          },
        ],
      },
    ],
  })
  assert.deepEqual(reader.resolve("api:x", { framework: "solid", version: "v1" }), {
    status: "ambiguous",
    candidates: [{ framework: "solid" }, { version: "v1" }],
  })
})

test("conflicting facts, unknown targets and malformed IDs are diagnostics", async () => {
  const conflict = await editions((locale) => [component({ version: "v1" }, `Widget ${locale}`)])
  assert.deepEqual(
    buildSemanticIndex(conflict, { digest }).diagnostics.map((item) => item.code),
    ["DOCS_ENTITY_CONFLICT"],
  )
  const dangling = await editions(() => [])
  assert.deepEqual(
    [...new Set(buildSemanticIndex(dangling, { digest }).diagnostics.map((item) => item.code))],
    ["DOCS_RELATION_UNKNOWN"],
  )
  const malformed = await editions(() => [{ ...component({ version: "v1" }), id: "widget" }])
  assert.ok(
    buildSemanticIndex(malformed, { digest }).diagnostics.some(
      (item) => item.code === "DOCS_ENTITY_INVALID_ID",
    ),
  )
})

test("revisions are deterministic and change only with the facts they cover", async () => {
  const build = async (text: string) => {
    const docs = await compiler.collection(
      collection,
      [{ id: "widget", title: "Widget", data: { text }, entities: [component({})] }],
      { definitionRevision: "d" },
    )
    return buildSemanticIndex(docs, { digest }).index
  }
  const first = await build("One")
  assert.equal(canonicalJson(first), canonicalJson(await build("One")))
  const second = await build("Two")
  const revision = (index: typeof first, id: string) =>
    index.entities.find((entity) => entity.id === id)!.variants[0]!.revision
  assert.notEqual(
    revision(first, "section:ui/widget#overview"),
    revision(second, "section:ui/widget#overview"),
  )
  assert.equal(revision(first, "component:ui/widget"), revision(second, "component:ui/widget"))
  // The document's authored revision covers the prose people wrote, which translations track.
  assert.notEqual(revision(first, "document:ui/widget"), revision(second, "document:ui/widget"))
})

test("evidence revisions use canonical order without changing source attribution", () => {
  const z = { source: "z.ts", revision: "1" }
  const a = { source: "a.ts", revision: "1" }
  const entity: EntityInput = {
    ...component({}),
    provenance: [z, a, { revision: "1", source: "z.ts" }],
    relations: [{ type: "references", target: "api:target" }],
  }
  const target = { id: "api:target", type: "api", data: {}, provenance: [] }
  const build = (...inputs: EntityInput[]) => {
    const { index, diagnostics } = buildSemanticIndex([], { digest, entities: [...inputs, target] })
    assert.deepEqual(diagnostics, [])
    const variant = index.entities.find(({ id }) => id === entity.id)!.variants[0]!
    return [variant, index.relations[0]!]
  }
  for (const item of build(entity)) {
    assert.deepEqual(item.provenance, [z, a])
    assert.equal(item.provenanceRevision, digest(canonicalJson([a, z])))
  }
  const b = { source: "b.ts", revision: "1" }
  for (const item of build(entity, { ...entity, provenance: [b, a] })) {
    assert.deepEqual(item.provenance, [a, b, z])
    assert.equal(item.provenanceRevision, digest(canonicalJson([a, b, z])))
  }
})

test("extracted facts and authored prose can share a source without sharing revision policy", async () => {
  const file = "ui/mixed.mdx"
  const source = createCompiler(async () => ({ text: "", revision: "r" }))
  const entity = {
    ...component({}),
    provenance: [{ source: file, evidence: "extracted" as const }],
  }
  async function revision(prose: string, generated: string) {
    const doc = await source.page({
      scope: "ui",
      id: "mixed",
      title: "Mixed content",
      file,
      parts: [
        { markdown: prose, source: file },
        { markdown: generated, source: file, evidence: "extracted" },
      ],
    })
    const { index } = buildSemanticIndex([{ ...doc, entities: [entity] }], { digest })
    const item = index.entities.find(({ id }) => id === "document:ui/mixed")!
    return item.variants[0]!.data as { authored: string; contentRevision: string }
  }
  const first = await revision("Handwritten", "First extraction")
  const generated = await revision("Handwritten", "Second extraction")
  const authored = await revision("Edited prose", "Second extraction")
  assert.equal(first.authored, generated.authored)
  assert.notEqual(first.contentRevision, generated.contentRevision)
  assert.notEqual(generated.authored, authored.authored)
})

test("document reader explains a miss instead of returning a different edition", async () => {
  const manifest = createManifest(await editions(() => [component({ version: "v1" })]), "build")
  const reader = createReader(manifest, async () => "")
  assert.equal(
    reader.resolve({ scope: "ui", id: "widget", dimensions: { version: "v1", locale: "en" } })
      .status,
    "exact",
  )
  assert.deepEqual(
    reader.resolve({ scope: "ui", id: "widget", dimensions: { version: "v2", locale: "en" } }),
    {
      status: "unsupported-context",
      available: [
        { version: "v1", locale: "en" },
        { version: "v1", locale: "fr" },
      ],
    },
  )
  assert.deepEqual(reader.resolve({ scope: "ui", id: "nothing" }), { status: "not-found" })
})

test("component reference extracts typed props from real source and traces them to line ranges", async () => {
  const read = async (path: string) => {
    const text = await readFile("apps/playground/" + path, "utf8")
    return { text, revision: digest(text) }
  }
  const collection = componentReference({
    id: "components",
    scope: "components",
    source: "content/project.ts",
    entries: [
      {
        id: "disclosure",
        title: "Disclosure",
        dimensions: { version: "v1", locale: "en" },
        data: {
          source: "site/disclosure.tsx",
          export: "Disclosure",
          example: "site/disclosure-example.tsx",
          summary: "Reveal content.",
          accessibility: "Keyboard operable.",
        },
      },
    ],
  })
  const [doc] = (await createCompiler(read).collection(
    collection,
    await readCollection(collection, read),
    {
      definitionRevision: "d",
    },
  )) as [Document]
  const { index, diagnostics } = buildSemanticIndex([doc], { digest })
  assert.deepEqual(diagnostics, [])
  const reader = createSemanticReader(index)
  const props = reader
    .relations("component:components/disclosure", { type: "contains" })
    .map((relation) => reader.resolve(relation.target, { version: "v1" }))
    .map((result) =>
      result.status === "exact" ? result.value : assert.fail(JSON.stringify(result)),
    )
  assert.deepEqual(
    props.map((prop) => prop.data),
    [
      {
        name: "title",
        type: "string",
        required: true,
        description: "Text of the disclosure summary.",
      },
      {
        name: "children",
        type: "JSX.Element",
        required: true,
        description: "Content revealed when the disclosure opens.",
      },
      {
        name: "defaultOpen",
        type: "boolean",
        required: false,
        description: "Whether the disclosure starts expanded.",
      },
    ],
  )
  const source = (await readFile("apps/playground/site/disclosure.tsx", "utf8")).split("\n")
  for (const prop of props) {
    const { range, symbol } = prop.provenance[0]!
    assert.match(
      source[range!.start - 1]!,
      new RegExp(`^\\s*${(prop.data as { name: string }).name}\\??:`),
    )
    assert.equal(symbol, `DisclosureProps.${(prop.data as { name: string }).name}`)
  }
  const table = doc.sections.find((section) => section.id === "props")!.artifacts[0]!.markdown
  assert.equal(
    table,
    propsTable(props.map((prop) => prop.data as Parameters<typeof propsTable>[0][number])),
    "the Markdown table is a projection of the extracted facts in declaration order",
  )
  const trace = reader.trace("section:components/disclosure#examples", {
    version: "v1",
    locale: "en",
  })
  assert.equal(trace.status, "exact")
  if (trace.status === "exact")
    assert.deepEqual(
      trace.value.map((step) => step.entity),
      ["section:components/disclosure#examples", "example:site/disclosure-example.tsx"],
    )
  assert.deepEqual(
    reader
      .relations("example:site/disclosure-example.tsx")
      .map((relation) => [relation.type, relation.target]),
    [["demonstrates", "component:components/disclosure"]],
  )
  assert.equal(doc.provenance[0]!.source, "content/project.ts")
})

test("shards round-trip the index and load only the subjects a query touches", async () => {
  const read = async (path: string) => {
    const text = await readFile("apps/playground/" + path, "utf8")
    return { text, revision: digest(text) }
  }
  const collection = componentReference({
    id: "components",
    scope: "components",
    source: "content/project.ts",
    entries: [
      {
        id: "disclosure",
        title: "Disclosure",
        dimensions: { version: "v1" },
        data: {
          source: "site/disclosure.tsx",
          export: "Disclosure",
          example: "site/disclosure-example.tsx",
          summary: "Reveal content.",
          accessibility: "Keyboard operable.",
        },
      },
      {
        id: "callout",
        title: "Callout",
        dimensions: { version: "v1" },
        data: {
          source: "site/card.tsx",
          export: "Callout",
          example: "site/examples/callout.tsx",
          summary: "Note.",
          accessibility: "Readable.",
        },
      },
    ],
  })
  const docs = await createCompiler(read).collection(
    collection,
    await readCollection(collection, read),
    {
      definitionRevision: "d",
    },
  )
  const { index } = buildSemanticIndex(docs, { digest })
  const { pointer, files } = encodeSemanticShards(index, { digest })
  assert.throws(
    () => encodeSemanticShards(index, { digest: () => "0".repeat(64) }),
    /Semantic shard path collision/,
  )
  assert.equal(shardKey("prop:components/disclosure#title"), "components/disclosure")
  assert.equal(shardKey("symbol:site/disclosure.tsx#Disclosure"), "site/disclosure.tsx")
  assert.deepEqual(Object.keys(pointer.shards).sort(), [
    "components/callout",
    "components/disclosure",
    "site/card.tsx",
    "site/disclosure-example.tsx",
    "site/disclosure.tsx",
    "site/examples/callout.tsx",
  ])
  assert.ok(files.every((file) => /^semantic\/[0-9a-f]{20}\.json$/.test(file.path)))
  assert.ok(
    files.reduce((total, file) => total + file.text.length, 0) < canonicalJson(index).length,
    "shared source tables and derived IDs make shards smaller than the expanded index",
  )

  const byPath = new Map(files.map((file) => [file.path, file.text]))
  const reads: string[] = []
  const loader = createSemanticLoader(pointer, async (path) => {
    reads.push(path)
    return byPath.get(path)!
  })
  const props = await loader.relations("component:components/disclosure", { type: "contains" })
  assert.deepEqual(
    props.map((relation) => relation.target.split("#")[1]),
    ["title", "children", "defaultOpen"],
  )
  assert.deepEqual(loader.loaded(), ["components/disclosure"])
  const start = "section:components/disclosure#source"
  assert.throws(
    () => createSemanticReader(index).trace(start, { version: "v1" }, { maxSteps: 0 }),
    { code: "DOCS_TRACE_LIMIT" },
  )
  await assert.rejects(loader.trace(start, { version: "v1" }, { maxSteps: 1 }), {
    code: "DOCS_TRACE_LIMIT",
  })
  assert.deepEqual(
    loader.loaded(),
    ["components/disclosure"],
    "the limit stops traversal before fetching the target shard",
  )
  const trace = await loader.trace(start, { version: "v1" }, { maxSteps: 2 })
  assert.equal(trace.status, "exact")
  if (trace.status === "exact")
    assert.deepEqual(
      trace.value.map((step) => [step.entity, step.provenance[0]?.range?.start]),
      [
        ["section:components/disclosure#source", undefined],
        ["symbol:site/disclosure.tsx#Disclosure", 12],
      ],
    )
  assert.deepEqual(
    loader.loaded().sort(),
    ["components/disclosure", "site/disclosure.tsx"],
    "trace reads the symbol shard only",
  )
  assert.deepEqual(await loader.resolve("component:missing/thing"), { status: "not-found" })
  assert.equal(reads.length, 2, "unknown subjects and repeat queries read nothing")
  assert.equal(
    canonicalJson(await loader.loadAll()),
    canonicalJson(index),
    "all shards decode to the original index",
  )
})

test("relation constraints refine the declaring edition and detect disjoint local targets", () => {
  const source: EntityInput = {
    ...component({ version: "v1" }),
    relations: [
      { type: "requires", target: "api:value", context: { locale: "en" } },
      { type: "references", target: "api:value", context: { version: "v2" } },
      { type: "contains", target: "api:old" },
      { type: "supersedes", target: "api:old" },
    ],
  }
  const { index, diagnostics } = buildSemanticIndex([], {
    digest,
    entities: [
      source,
      { id: "api:value", type: "api", context: { framework: "solid" }, data: {}, provenance: [] },
      { id: "api:old", type: "api", context: { version: "v0" }, data: {}, provenance: [] },
    ],
  })
  assert.deepEqual(
    diagnostics.map((item) => item.code),
    ["DOCS_RELATION_CONTEXT", "DOCS_RELATION_CONTEXT"],
  )
  assert.match(diagnostics[0]!.message, /contradicts the source edition/)
  assert.match(diagnostics[1]!.message, /No edition of api:old/)
  const reader = createSemanticReader(index)
  assert.equal(
    reader.relations(source.id, { type: "requires", context: { version: "v2", locale: "en" } })
      .length,
    0,
  )
  const [edge] = reader.relations(source.id, {
    type: "requires",
    context: { version: "v1", locale: "en", framework: "solid" },
  })
  assert.deepEqual(edge?.context, { version: "v1", locale: "en" })
  assert.equal(reader.relations(source.id, { type: "references" }).length, 0)
})

test("pinned relation targets distinguish editions in both directions and survive shard transport", async () => {
  const target = "api:manual"
  const source: EntityInput = {
    ...component({ locale: "fr" }),
    relations: [
      { type: "derivesFrom", target, targetContext: { locale: "en" } },
      { type: "derivesFrom", target, targetContext: { locale: "de" } },
    ],
  }
  const entities = [
    source,
    ...["en", "de"].map((locale) => ({
      id: target,
      type: "api",
      context: { locale },
      data: locale,
      provenance: [],
    })),
  ]
  const { index, diagnostics } = buildSemanticIndex([], { digest, entities })
  assert.deepEqual(diagnostics, [])
  const { pointer, files } = encodeSemanticShards(index, { digest })
  const loader = createSemanticLoader(
    pointer,
    async (path) => files.find((file) => file.path === path)!.text,
  )
  for (const reader of [createSemanticReader(index), loader]) {
    const outgoing = await reader.relations(source.id, { context: { locale: "fr" } })
    assert.equal(new Set(outgoing.map((edge) => edge.id)).size, 2)
    const incoming = await reader.relations(target, { context: { locale: "de" }, direction: "in" })
    assert.equal(incoming.length, 1)
    assert.deepEqual(incoming[0]!.targetContext, { locale: "de" })
    assert.equal(
      (await reader.relations(target, { context: { locale: "fr" }, direction: "in" })).length,
      0,
    )
  }
  const invalid: NonNullable<EntityInput["relations"]> = [
    { type: "requires", target, targetContext: { locale: "en" } },
    { type: "variantOf", target, targetContext: {} },
  ]
  for (const relation of invalid)
    assert.equal(
      buildSemanticIndex([], {
        digest,
        entities: [...entities, { ...source, relations: [relation] }],
      }).diagnostics[0]?.code,
      "DOCS_RELATION_CONTEXT",
    )
})

test("derivation declarations connect the two exact published editions of the same document", async () => {
  const docs = (await editions(() => [component({})])).map((doc) =>
    doc.identity.dimensions?.locale === "fr"
      ? { ...doc, derivedFrom: { document: "ui/widget", context: { locale: "en" } } }
      : doc,
  )
  const { index, diagnostics } = buildSemanticIndex(docs, { digest })
  assert.deepEqual(diagnostics, [])
  const reader = createSemanticReader(index)
  const id = "document:ui/widget"
  const [edge] = reader.relations(id, {
    type: "derivesFrom",
    context: { locale: "fr", version: "v1" },
  })
  assert.deepEqual(edge?.targetContext, { locale: "en", version: "v1" })
  assert.equal(
    reader.relations(id, {
      direction: "in",
      type: "derivesFrom",
      context: { locale: "en", version: "v1" },
    })[0]?.id,
    edge?.id,
  )
  const missing = docs.filter((doc) => doc.identity.dimensions?.locale !== "en")
  assert.equal(
    buildSemanticIndex(missing, { digest }).index.relations.some(
      (edge) => edge.type === "derivesFrom",
    ),
    false,
  )
})

test("external reference changes retain local facts and report distinct owner and publication pins", async () => {
  const { diffSemanticIndexes } = await import("@docs-sdk-dev/core")
  const ref = {
    project: "catalog",
    inventoryRevision: "a".repeat(64),
    entity: "api:status",
    context: {},
  }
  const build = (externalReferences: (typeof ref)[]) =>
    buildSemanticIndex([], { digest, entities: [{ ...component({}), externalReferences }] })
  const before = build([ref, ref]),
    next = { ...ref, inventoryRevision: "b".repeat(64) }
  const after = build([next])
  assert.deepEqual(before.diagnostics, [])
  assert.equal(before.index.entities[0]!.variants[0]!.externalReferences?.length, 1)
  assert.equal(
    before.index.entities[0]!.variants[0]!.factRevision,
    after.index.entities[0]!.variants[0]!.factRevision,
  )
  assert.notEqual(
    before.index.entities[0]!.variants[0]!.revision,
    after.index.entities[0]!.variants[0]!.revision,
  )
  assert.deepEqual(diffSemanticIndexes(before.index, after.index).externalReferences, [
    { source: component({}).id, target: ref, change: "removed" },
    { source: component({}).id, target: next, change: "added" },
  ])
  assert.equal(
    build([{ ...ref, inventoryRevision: "latest" }]).diagnostics[0]?.code,
    "DOCS_RELATION_UNKNOWN",
  )
})

test("cached shards match cold output when data, evidence, cross-subject edges and membership change", async () => {
  const { createSemanticShardEncoder } = await import("@docs-sdk-dev/core")
  const encoder = createSemanticShardEncoder({ digest })
  const entities: EntityInput[] = ["a", "b", "c"].map((id) => ({
    id: "fragment:" + id,
    type: "fragment",
    data: id,
    provenance: [],
  }))
  entities[0]!.relations = [{ type: "references", target: "fragment:b" }]
  const { index } = buildSemanticIndex([], { digest, entities })
  const compare = () =>
    assert.deepEqual(encoder.encode(index), encodeSemanticShards(index, { digest }))
  compare()
  compare()
  assert.deepEqual(encoder.stats(), { reused: 3, encoded: 3 })
  // Foreign indexes may have outdated revisions. The encoder checks the actual data and evidence.
  index.entities[0]!.variants[0]!.data = "changed"
  compare()
  assert.deepEqual(encoder.stats(), { reused: 5, encoded: 4 })
  index.relations[0]!.provenance = [{ source: "one" }, { source: "two" }]
  compare()
  assert.deepEqual(encoder.stats(), { reused: 6, encoded: 6 })
  index.relations[0]!.provenance.reverse()
  compare()
  assert.deepEqual(encoder.stats(), { reused: 7, encoded: 8 })
  index.relations.length = 0
  index.entities.pop()
  compare()
  assert.deepEqual(Object.keys(encoder.encode(index).pointer.shards), ["a", "b"])
})

test("independent relation claims require a source edition and keep edge evidence separate from entity facts", () => {
  const entities = [
    component({ locale: "en" }),
    component({ locale: "fr" }),
    { id: "article:help", type: "article", data: {}, provenance: [] },
  ]
  const claim = {
    source: entities[0]!.id,
    sourceContext: { locale: "en" },
    type: "references" as const,
    target: "article:help",
    provenance: [{ source: "support.json", revision: "1" }],
  }
  const plain = buildSemanticIndex([], { entities, digest }).index
  const build = (relations: (typeof claim)[]) =>
    buildSemanticIndex([], { entities, relations, digest })
  const result = build([
    claim,
    { ...claim, provenance: [{ source: "catalog.json", revision: "2" }] },
  ])
  assert.deepEqual(result.diagnostics, [])
  assert.deepEqual(result.index.entities, plain.entities)
  const edge = result.index.relations.find(
    (edge) => edge.source === claim.source && edge.type === "references",
  )!
  assert.deepEqual(edge.provenance.map((item) => item.source).sort(), [
    "catalog.json",
    "support.json",
  ])
  assert.deepEqual(edge.context, { locale: "en" })
  assert.deepEqual(buildSourceIndex(result.index).sources["support.json"], {
    revisions: ["1"],
    variants: ["component:ui/widget@locale=en"],
  })
  assert.equal(
    build([{ ...claim, source: "api:absent" }]).diagnostics.at(-1)?.code,
    "DOCS_RELATION_UNKNOWN",
  )
  assert.equal(
    build([{ ...claim, sourceContext: { locale: "de" } }]).diagnostics.at(-1)?.code,
    "DOCS_RELATION_CONTEXT",
  )
  assert.equal(
    build([{ ...claim, target: "article:absent" }]).diagnostics.at(-1)?.code,
    "DOCS_RELATION_UNKNOWN",
  )
  assert.ok(
    buildSemanticIndex([], {
      digest,
      entities,
      relations: [claim, { ...claim, order: 1 }],
    }).diagnostics.some((issue) => issue.code === "DOCS_RELATION_CONFLICT"),
  )
})

test(
  "concurrent traces wait for shared dependency shards and retain breadth-first evidence",
  { timeout: 10_000 },
  async () => {
    const start = "fragment:root",
      left = "fragment:left",
      right = "fragment:right",
      leaf = "fragment:leaf",
      other = "fragment:other"
    const entity = (id: string, targets: string[]): EntityInput => ({
      id,
      type: "fragment",
      data: id,
      provenance: [{ source: id + ".md" }],
      relations: targets.map((target) => ({ type: "contains", target })),
    })
    const { index, diagnostics } = buildSemanticIndex([], {
      digest,
      entities: [
        entity(start, [left, right]),
        entity(left, [leaf, other]),
        entity(right, [leaf]),
        entity(leaf, []),
        entity(other, []),
      ],
    })
    assert.deepEqual(diagnostics, [])
    const { pointer, files } = encodeSemanticShards(index, { digest })
    const byPath = new Map(files.map((file) => [file.path, file.text]))
    let signal!: () => void, release!: () => void
    const arrived = new Promise<void>((resolve) => {
      signal = resolve
    })
    const resume = new Promise<void>((resolve) => {
      release = resolve
    })
    const reads: string[] = []
    const loader = createSemanticLoader(
      pointer,
      async (path) => {
        reads.push(path)
        if (path === pointer.shards.left!.path) {
          signal()
          await resume
        }
        return byPath.get(path)!
      },
      { digest },
    )
    await loader.entity(other)
    const first = loader.trace(start, {}, { maxSteps: 5 })
    await arrived
    const second = loader.trace(start, {}, { maxSteps: 5 })
    await setImmediate()
    release()
    const expected = createSemanticReader(index).trace(start, {}, { maxSteps: 5 })
    assert.equal(expected.status, "exact")
    assert.deepEqual(
      expected.value.map((step) => step.entity),
      [start, left, right, leaf, other],
    )
    assert.deepEqual(await Promise.all([first, second]), [expected, expected])
    assert.equal(reads.length, 5)
  },
)

test("edition traces follow pinned variants, carry their context to dependencies and stop at cycles", async () => {
  const guide = "document:release-notes"
  const note = "fragment:note"
  const entities: EntityInput[] = ["fr", "en", "de"].flatMap((locale) => [
    {
      id: guide,
      type: "document",
      context: { locale },
      data: locale,
      provenance: [{ source: locale + ".md" }],
      relations:
        locale === "fr"
          ? ["en", "de"].map((language) => ({
              type: "derivesFrom",
              target: guide,
              targetContext: { locale: language },
            }))
          : [
              { type: "contains", target: note },
              { type: "variantOf", target: guide, targetContext: { locale: "fr" } },
            ],
    },
    {
      id: note,
      type: "fragment",
      context: { locale },
      data: locale,
      provenance: [{ source: locale + "-note.md" }],
    },
  ])
  const { index, diagnostics } = buildSemanticIndex([], { digest, entities })
  assert.deepEqual(diagnostics, [])
  const { pointer, files } = encodeSemanticShards(index, { digest })
  const loader = createSemanticLoader(
    pointer,
    async (path) => files.find((file) => file.path === path)!.text,
  )
  for (const reader of [createSemanticReader(index), loader]) {
    const base = await reader.trace(guide, { locale: "fr" })
    assert.equal(base.status === "exact" && base.value.length, 1)
    const trace = await reader.trace(
      guide,
      { locale: "fr" },
      { includeEditions: true, maxSteps: 5 },
    )
    assert.equal(trace.status, "exact")
    if (trace.status !== "exact") throw new Error("Expected trace")
    assert.deepEqual(trace.value.map((step) => step.provenance[0]?.source).sort(), [
      "de-note.md",
      "de.md",
      "en-note.md",
      "en.md",
      "fr.md",
    ])
    for (const step of trace.value.filter((step) => step.entity === note))
      assert.equal(step.via?.fromVariant, guide + "@locale=" + step.data)
    await assert.rejects(
      async () => reader.trace(guide, { locale: "fr" }, { includeEditions: true, maxSteps: 4 }),
      { code: "DOCS_TRACE_LIMIT" },
    )
  }
})

test("context selection handles a large candidate set and keeps only the most specific ties", async () => {
  const { resolveContext } = await import("@docs-sdk-dev/reader")
  const generic = { context: {} }
  const specific = { context: { locale: "en" } }
  assert.deepEqual(
    resolveContext([...Array<typeof generic>(150000).fill(generic), specific], { locale: "en" }),
    {
      status: "exact",
      value: specific,
    },
  )
  assert.deepEqual(resolveContext([generic, specific, specific], { locale: "en" }), {
    status: "ambiguous",
    candidates: [specific.context, specific.context],
  })
  assert.equal(
    resolveContext([specific], Object.create({ locale: "en" })).status,
    "unsupported-context",
  )
})

test("explicit variant priority survives publication and changes fact identity", async () => {
  const { buildSemanticIndex, encodeSemanticShards } = await import("@docs-sdk-dev/core")
  const { createSemanticLoader } = await import("@docs-sdk-dev/reader")
  const { createHash } = await import("node:crypto")
  const digest = (text: string) => createHash("sha256").update(text).digest("hex")
  const id = "example:fixture"
  const inputs: import("@docs-sdk-dev/core").EntityInput[] = [
    { id, type: "example", context: { framework: "solid" }, data: "a", provenance: [] },
    { id, type: "example", context: { style: "css" }, data: "b", provenance: [] },
  ]
  const original = buildSemanticIndex([], { entities: inputs, digest })
  const updated = buildSemanticIndex([], {
    entities: [{ ...inputs[0]!, priority: 2 }, inputs[1]!],
    digest,
  })
  assert.deepEqual(updated.diagnostics, [])
  assert.notEqual(
    original.index.entities[0]!.variants[0]!.factRevision,
    updated.index.entities[0]!.variants[0]!.factRevision,
  )
  const { pointer, files } = encodeSemanticShards(updated.index, { digest })
  const reader = createSemanticLoader(
    pointer,
    async (path) => files.find((f) => f.path === path)!.text,
    { digest },
  )
  const result = await reader.resolve(id, { framework: "solid", style: "css" })
  assert.equal(result.status, "exact")
  if (result.status === "exact") assert.equal(result.value.data, "a")
})
