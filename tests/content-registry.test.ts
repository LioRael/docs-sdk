import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import {
  buildSemanticIndex,
  componentRegistry,
  defineComponent,
  portableSchema,
  schema,
} from "@docs-sdk-dev/core"
import {
  content,
  createRegistry,
  defineContentType,
  defineEntityType,
  defineExtension,
  defineRelationType,
  type Extension,
} from "@docs-sdk-dev/core/extensions"
import {
  createSemanticLoader,
  createSemanticReader,
  openDocs,
  openPinnedReader,
} from "@docs-sdk-dev/reader"
import { createDocsRuntime } from "@docs-sdk-dev/web/runtime"
import { composeContent } from "@docs-sdk-dev/reader/composition"
import { compileMarkdown } from "../packages/core/src/markdown.ts"
import { buildSite } from "../packages/cli/src/operations.ts"

const digest = (input: string | Uint8Array) => createHash("sha256").update(input).digest("hex")
const colorSchema = schema.object({ value: schema.string() })
const token = defineEntityType({ name: "design-token", version: 1, schema: colorSchema })
const usesToken = defineRelationType({
  name: "design/uses-token",
  from: "component",
  to: "design-token",
  impact: "dependants",
  context: "compatible",
  cardinality: "one",
})
const swatch = defineContentType({
  id: "design/swatch",
  name: "swatch",
  kind: "block",
  version: 1,
  schema: colorSchema,
  fallback: (data) => data.value,
  project: (data) => [content.paragraph(data.value)],
})
const design = defineExtension({
  id: "design",
  version: "1",
  contentTypes: [swatch],
  entityTypes: [token],
  relations: [usesToken],
})
const registry = createRegistry({
  extensions: [
    defineExtension({ id: "catalog", version: "1", extends: [design], requires: { design: "1" } }),
  ],
})

test("registered content builders are scoped, portable and validate data", () => {
  assert.deepEqual(
    registry.descriptor.map((d) => d.id),
    ["design", "catalog"],
  )
  assert.equal(registry.content.swatch({ value: "green" }).fallbackText, "green")
  // @ts-expect-error the registered data type is inferred from its schema
  assert.throws(() => registry.content.swatch({ value: 5 }), /design\/swatch/)
  const empty = createRegistry({ extensions: [] })
  // @ts-expect-error registries do not add global content builders
  assert.equal(empty.content.swatch, undefined)
  assert.throws(() => registry.content.extend([swatch]), /Conflicting content builder/)
  assert.throws(
    () => createRegistry({ extensions: [design, { ...design }] }),
    /Conflicting definitions/,
  )
  const cyclic: Extension = { id: "cycle", version: "1" }
  cyclic.extends = [cyclic]
  assert.throws(() => createRegistry({ extensions: [cyclic] }), /cycle/)
  assert.throws(
    () =>
      createRegistry({
        extensions: [{ id: "bad", version: "1", requires: { design: "2" } }, design],
      }),
    /requires design at 2/,
  )
})

test("registered entity data, references and relation endpoints are checked throughout the graph", async () => {
  const options = {
    digest,
    registry,
    entities: [
      registry.entity["design-token"].fact("color", { value: "green" }, { provenance: [] }),
      {
        id: "component:button",
        type: "component",
        data: {},
        provenance: [],
        relations: [{ type: usesToken.name, target: "design-token:color" }],
      },
    ],
  }
  const edge = registry.relation(
    "design/uses-token",
    { entity: "component:button" },
    registry.entity["design-token"].ref("color"),
    { provenance: [] },
  )
  assert.equal(edge.target, "design-token:color")
  assert.throws(() =>
    registry.relation(
      "design/uses-token",
      // @ts-expect-error relations retain their declared endpoint type
      { entity: "api:wrong" },
      { entity: "design-token:color" },
      { provenance: [] },
    ),
  )
  const compiled = buildSemanticIndex([], options)
  assert.deepEqual(compiled.diagnostics, [])
  const reader = createSemanticReader(compiled.index)
  const result = await registry.read(reader, registry.entity["design-token"].ref("color"))
  assert.equal(result.status, "exact")
  if (result.status === "exact") assert.equal(result.value.data.value.toUpperCase(), "GREEN")
  assert.equal(
    reader.relations("design-token:color", { direction: "in" })[0]?.propagatesImpact,
    true,
  )
  const traced = reader.trace("component:button")
  assert.ok(
    traced.status === "exact" && traced.value.some((step) => step.entity === "design-token:color"),
  )
  assert.equal(
    buildSemanticIndex([], {
      ...options,
      entities: [{ ...options.entities[0], data: { value: 4 } }],
    }).diagnostics[0]?.code,
    "DOCS_ENTITY_SCHEMA",
  )
  assert.equal(
    buildSemanticIndex([], {
      ...options,
      entities: [
        ...options.entities,
        {
          id: "api:wrong",
          type: "api",
          data: {},
          provenance: [],
          relations: [{ type: usesToken.name, target: "design-token:color" }],
        },
      ],
    }).diagnostics[0]?.code,
    "DOCS_RELATION_UNKNOWN",
  )
})

test("a single-valued relation rejects different targets in overlapping editions", () => {
  const red = registry.entity["design-token"].fact("red", { value: "#f00" }, { provenance: [] })
  const blue = registry.entity["design-token"].fact("blue", { value: "#00f" }, { provenance: [] })
  const component = { id: "component:button", type: "component", data: {}, provenance: [] }
  const edge = { source: component.id, type: usesToken.name, provenance: [] }
  const { diagnostics } = buildSemanticIndex([], {
    digest,
    registry,
    entities: [red, blue, component],
    relations: [
      { ...edge, target: red.id },
      { ...edge, context: { locale: "en" }, target: blue.id },
    ],
  })
  assert.equal(diagnostics[0]?.code, "DOCS_RELATION_CONFLICT")
})

test("registered component source policy runs before validating MDX props", () => {
  const internal = defineContentType({ ...swatch, mdx: "Swatch", allowsSource: () => false })
  const extension = createRegistry({
    extensions: [{ id: "private", version: "1", contentTypes: [internal] }],
  })
  const components = componentRegistry(extension.components)
  assert.throws(
    () =>
      compileMarkdown(
        "<Swatch invalid />",
        "guest.mdx",
        undefined,
        1,
        undefined,
        undefined,
        components,
      ),
    { code: "DOCS_CONTENT_BLOCK_SOURCE" },
  )
  const raw = content.group([extension.content.swatch({ value: "Unknown" })])
  const fallback = composeContent(
    raw,
    { kind: "placement", placement: "guest.json" },
    {},
    extension.projections,
  )
  assert.ok(fallback.content.losses?.every((loss) => loss.severity === "warning"))
})

test("versioned facts preserve producer bytes and migrate on typed reads", async () => {
  const length = portableSchema<string, number>(
    {
      "~standard": {
        vendor: "test",
        version: 1,
        validate(input) {
          return typeof input === "string"
            ? { value: input.length }
            : { issues: [{ message: "Expected a string." }] }
        },
      },
    },
    { type: "string" },
    { type: "number" },
  )
  const fact = defineEntityType({
    name: "label",
    version: 2,
    schema: length,
    migrations: new Map([[1, (old) => String(old)]]),
  })
  const registry = createRegistry({
    extensions: [defineExtension({ id: "labels", version: "2", entityTypes: [fact] })],
  })
  assert.deepEqual(registry.descriptor[0]!.entityTypes[0]!.outputSchema, { type: "number" })
  const missing = { ...fact, schema: { "~standard": length["~standard"] } }
  assert.throws(
    () => createRegistry({ extensions: [{ id: "missing", version: "1", entityTypes: [missing] }] }),
    { code: "DOCS_EXTENSION_SCHEMA" },
  )
  const created = registry.entity.label.fact("name", "hello", { provenance: [] })
  const compiled = buildSemanticIndex([], {
    digest,
    registry,
    entities: [created, { ...created, id: "label:legacy", data: 123, schemaVersion: 1 }],
  })
  assert.deepEqual(compiled.diagnostics, [])
  const raw = createSemanticReader(compiled.index)
  assert.equal(created.data, "hello")
  for (const [key, expected] of [
    ["name", 5],
    ["legacy", 3],
  ] as const) {
    const result = await registry.read(raw, registry.entity.label.ref(key))
    assert.ok(result.status === "exact")
    const value: number = result.value.data
    assert.equal(value, expected)
  }
  assert.deepEqual(
    compiled.index.entities.map((entity) => entity.variants[0]!.data),
    [123, "hello"],
  )
  assert.equal(
    buildSemanticIndex([], { digest, registry, entities: [{ ...created, schemaVersion: 3 }] })
      .diagnostics[0]?.code,
    "DOCS_ENTITY_SCHEMA",
  )
})

test("decorative wrappers and semantic component projections preserve nested islands and headings", () => {
  const definitions = componentRegistry([
    defineComponent({ name: "Frame", decorative: true }),
    defineComponent({
      name: "Panel",
      projection: { semantic: ({ children }) => [content.heading("Observed"), ...children] },
    }),
    defineComponent({
      name: "Gauge",
      web: "site/gauge.tsx",
      projection: { markdown: () => "Measured." },
    }),
  ])
  const result = compileMarkdown(
    "<Frame>\n<Panel>\n<Gauge />\n</Panel>\n</Frame>",
    "notes.mdx",
    undefined,
    1,
    undefined,
    undefined,
    definitions,
  )
  assert.ok(result.markdown.includes("## Observed") && result.markdown.includes("Measured."))
  assert.deepEqual(
    result.islands?.map((i) => i.name),
    ["Gauge"],
  )
  assert.match(result.html, /data-docs-island/)
})

test("semantic slots keep nested components, allow reordered content and reject undeclared slots", () => {
  const panel = defineComponent({
    name: "Panel",
    slots: ["Footer"],
    schema: schema.object({ title: schema.string() }),
    projection: {
      semantic: ({ props, children, slots }) => [
        content.heading(props.title.toUpperCase()),
        ...slots.Footer!,
        ...children,
      ],
    },
  })
  const definitions = componentRegistry([
    panel,
    defineComponent({ name: "Gauge", markdown: () => "Observed.", web: "site/gauge.tsx" }),
  ])
  const compile = (source: string) =>
    compileMarkdown(source, "notes.mdx", undefined, 1, undefined, undefined, definitions)
  const source =
    '<Panel title="Test">\n\nMain.\n\n<Panel.Footer>\n<Gauge />\n</Panel.Footer>\n\n</Panel>'
  const projected = compile(source)
  assert.match(projected.markdown, /TEST[\s\S]+Observed[\s\S]+Main/)
  assert.deepEqual(
    projected.islands?.map((island) => island.name),
    ["Gauge"],
  )
  assert.throws(
    () => compile(source.replaceAll("Panel.Footer", "Panel.Unknown")),
    /Invalid or duplicate slot/,
  )
  assert.throws(
    () => compile(source.replace("</Panel.Footer>", "</Panel.Footer>\n<Panel.Footer />")),
    /Invalid or duplicate slot/,
  )
})

test("registered dimensions infer values through scoped runtime registries", () => {
  const project = createRegistry({
    extensions: [
      {
        id: "reading",
        version: "1",
        dimensions: {
          density: { kind: "preference", values: ["compact", "wide"], default: "wide" },
        },
      },
    ],
  })
  assert.deepEqual(project.context(), { density: "wide" })
  assert.deepEqual(project.context({ density: "compact" }), { density: "compact" })
  // @ts-expect-error membership is checked in both TypeScript and JavaScript.
  assert.throws(() => project.context({ density: "other" }), /Unsupported density choice/)
  // @ts-expect-error an independent registry does not know this dimension
  assert.throws(() => project.context({ tone: "bright" }), /Unknown registered/)
})

test("an installed extension supplies native, MDX and template content to an independent pinned Reader", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/extension-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(resolve(root, "package.json"), JSON.stringify({ private: true, type: "module" }))
  const tarball = execFileSync(
    "npm",
    ["pack", "--silent", "--pack-destination", root, resolve("tests/fixtures/content-extension")],
    { encoding: "utf8" },
  ).trim()
  execFileSync(
    "npm",
    [
      "install",
      "--offline",
      "--legacy-peer-deps",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "./" + tarball,
    ],
    { cwd: root, stdio: "pipe" },
  )
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await mkdir(resolve(root, "site"))
  await writeFile(
    resolve(root, "site/theme.tsx"),
    `export default { renderers: {
    "component:field/measurement": props => <section data-field-value={props.node.props.label}>{props.renderDefault()}</section>,
    "component:field/note": props => <aside data-field-note={props.node.props.label}>{props.renderDefault()}</aside>,
    "component:field/observed": props => <i data-field-observed="verified">{props.renderDefault()}</i>,
  } }`,
  )
  await writeFile(
    resolve(root, "docs.config.ts"),
    `import notes from "field-notes-extension"
import { createRegistry, defineExtension } from "@docs-sdk-dev/core/extensions"
const {content} = createRegistry({extensions: [notes]})
export default { extensions: [defineExtension({id: "lab", version: "1", extends: [notes],
  templates: [{ id:"field", source:"docs.config.ts", sections:[{id:"body", build: () => content.group([
    content.note({label:"Results"}, [content.measurement({label:"Amber"}), content.paragraph(content.observed({}, "Confirmed"))]),
    content.include("fragment:guide/reused")
  ])}] }] })] }`,
  )
  await writeFile(
    resolve(root, "content/pages/guide/from-template.doc.json"),
    JSON.stringify({ kind: "template", template: "field", title: "Template", data: {} }),
  )
  await writeFile(
    resolve(root, "content/pages/guide/reused.doc.json"),
    JSON.stringify({
      kind: "document",
      schemaVersion: 1,
      title: "Reused",
      blocks: [content.paragraph("The source-owned measurement record.")],
    }),
  )
  const blocks = [
    {
      type: "custom",
      name: "field/note",
      attrs: { label: "Results" },
      fallbackText: "Results",
      children: [
        {
          type: "custom",
          name: "field/measurement",
          attrs: { title: "Amber" },
          version: 1,
          fallbackText: "Amber",
        },
        {
          type: "paragraph",
          children: [
            {
              type: "annotation",
              name: "field/observed",
              attrs: {},
              children: [content.text("Confirmed")],
            },
          ],
        },
      ],
    },
  ]
  await writeFile(
    resolve(root, "content/pages/guide/native.doc.json"),
    JSON.stringify({ kind: "document", schemaVersion: 1, title: "Native", blocks }),
  )
  await writeFile(
    resolve(root, "content/pages/guide/mdx.mdx"),
    '# MDX\n\n<FieldNote label="Results">\n<Measurement label="Amber" />\n\n<Observed>Confirmed</Observed>\n</FieldNote>',
  )
  await writeFile(
    resolve(root, "content/pages/guide/typescript.ts"),
    `
    import notes from "field-notes-extension"
    import { createRegistry } from "@docs-sdk-dev/core/extensions"
    const { content } = createRegistry({ extensions: [notes] })
    export const meta = { title: "TypeScript" }
    export default content.group([content.note({ label: "Results" }, [
      content.measurement({ label: "Amber" }), content.paragraph(content.observed({}, "Confirmed")),
    ])])
  `,
  )
  const { inventoryRevision } = await buildSite(root)
  assert.equal((await buildSite(root)).inventoryRevision, inventoryRevision)
  await rm(resolve(root, "node_modules/field-notes-extension"), { recursive: true })
  const readBytes = (path: string) => readFile(resolve(root, "dist/site", path))
  const release = await openPinnedReader(inventoryRevision, { readBytes, sha256: digest })
  assert.deepEqual(
    release.manifest.extensions?.map((e) => e.id),
    ["field-notes", "lab"],
  )
  for (const id of ["native", "mdx", "typescript", "from-template"]) {
    const page = await release.reader.read({ scope: "guide", id }, "body")
    const identity = { scope: "guide", id }
    const outline = release.reader.outline(identity)!
    assert.deepEqual(
      release.reader
        .outline(identity, "field/evidence")
        ?.map(({ anchor, parent }) => [anchor, parent]),
      [
        ["measurement", undefined],
        ["verification", "measurement"],
      ],
    )
    assert.deepEqual(
      outline.map(({ anchor, kind, parent }) => [anchor, kind, parent]),
      [
        ["results", "field/note", undefined],
        ["measurement", "field/measurement", "results"],
        ["verification", "verification", "measurement"],
      ],
      id,
    )
    assert.equal((await release.reader.read(identity, "body", "measurement"))?.markdown, "Amber\n")
    assert.equal(
      (await release.reader.read(identity, "body", "verification"))?.markdown,
      "Verified in the field.\n",
    )
    if (id === "from-template") assert.match(page!.markdown, /source-owned measurement record/)
    assert.match(page!.markdown, /## Results/)
    assert.match(page!.markdown, /Amber/)
    assert.match(page!.markdown, /\*\*Confirmed\*\*/)
    const html = await readBytes("guide/" + id + "/index.html")
    assert.match(html.toString(), /data-docs-type="field\/note"/)
    assert.match(html.toString(), /data-docs-type="field\/measurement"/)
    assert.match(html.toString(), /data-docs-type="field\/observed"/)
    assert.match(html.toString(), /data-field-note="Results"/)
    assert.match(html.toString(), /data-field-value="Amber"/)
    assert.match(html.toString(), /data-field-observed="verified"/)
    assert.match(html.toString(), /<strong>Confirmed<\/strong>/)
    assert.match(html.toString(), /<p id="measurement">Amber<\/p>/)
    assert.match(html.toString(), /href="#verification"/)
  }
  const reader = await openDocs({
    revision: inventoryRevision,
    host: { readBytes, sha256: digest },
  })
  const runtime = createDocsRuntime({
    reader,
    registry,
    search: async (query) => {
      assert.equal(query, "Amber")
      return []
    },
  })
  assert.equal(runtime.reader.lookup({ scope: "guide", id: "mdx" })?.title, "MDX")
  assert.deepEqual(await runtime.search("Amber"), [])
  assert.equal(
    (
      await runtime.registry.read(
        runtime.facts,
        runtime.registry.entity["design-token"].ref("absent"),
      )
    ).status,
    "not-found",
  )
  assert.equal((await runtime.facts.resolve("document:guide/native")).status, "exact")
  let releaseIndex!: () => void
  const delayed = new Promise<void>((resolve) => {
    releaseIndex = resolve
  })
  let indexLoads = 0
  const indexed = createDocsRuntime({
    reader: {
      ...release,
      async readText(path) {
        indexLoads++
        await delayed
        return release.readText(path)
      },
    },
  })
  const controller = new AbortController()
  const abandoned = indexed.search("Amber", { signal: controller.signal })
  const current = indexed.search("Amber")
  controller.abort()
  releaseIndex()
  await assert.rejects(abandoned, { name: "AbortError" })
  assert.ok((await current).length)
  assert.equal(indexLoads, 1)
  const graph = createSemanticLoader(release.manifest.semantic!, release.readText)
  const trace = await graph.trace("section:guide/from-template#body")
  assert.ok(
    trace.status === "exact" && trace.value.some((step) => step.entity === "fragment:guide/reused"),
  )
  execFileSync(process.execPath, [
    resolve("tests/fixtures/extension-search.mjs"),
    resolve(root, "dist/site"),
    inventoryRevision,
    resolve(root, "glossary-index.json"),
  ])
  const react = execFileSync(
    process.execPath,
    [resolve("tests/fixtures/extension-reader.mjs"), resolve(root, "dist/site"), inventoryRevision],
    { encoding: "utf8" },
  )
  assert.match(react, /<h1>Native<\/h1>/)
  assert.match(react, /<p>Results<\/p>/)
  assert.match(react, /<p>Amber<\/p>/)
  const original = await graph.resolve("fragment:guide/native", {})
  assert.ok(original.status === "exact")
  assert.deepEqual((original.value.data as { blocks: unknown }).blocks, blocks)
  const fallback = composeContent(
    original.value.data as ReturnType<typeof content.group>,
    { kind: "placement", placement: "standalone" },
    {},
  )
  assert.ok(JSON.stringify(fallback.content.blocks).includes("Amber"))
  assert.match(await release.readText("llms-full.txt"), /\*\*Confirmed\*\*/)
  assert.match(await release.readText(release.manifest.search!.path), /amber/i)
})
