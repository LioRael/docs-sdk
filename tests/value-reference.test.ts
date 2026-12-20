import assert from "node:assert/strict"
import test from "node:test"
import {
  componentRegistry,
  createCompiler,
  buildSemanticIndex,
  parseValueReference,
  value,
  valueToken,
  resolveValue,
  type ValueReference,
} from "@docs-sdk-dev/core"
import { createSemanticReader } from "@docs-sdk-dev/reader"

test("the same entity-field reference produces escaped Markdown, MDX, JSON and typed template output with provenance", async () => {
  const ref = value.entity("component:button", "props.size")
  const token = valueToken(ref)
  const sources: Record<string, string> = {
    "a.md": "Value " + token + "\n\n`" + token + "`",
    "a.mdx":
      'Value <Value ref="entity:component:button" select="props.size" />\n\n<Badge label={ref("data.version")} />',
    "a.json": "{}",
  }
  const read = async (file: string) => ({ text: sources[file]!, revision: "r1" })
  const components = componentRegistry([
    {
      name: "Badge",
      props: { label: { type: "string" } },
      markdown: ({ props }) => String(props.label),
    },
  ])
  for (const size of ["small", "<large>"]) {
    const index = buildSemanticIndex([], {
      digest: (text) => text,
      entities: [
        {
          id: "component:button",
          type: "component",
          data: { props: { size } },
          provenance: [{ source: "button.ts" }],
        },
      ],
    })
    const facts = createSemanticReader(index.index)
    const compiler = createCompiler(read, undefined, undefined, {
      facts,
      values: { data: { version: "v9" } },
      components,
    })
    const input = { id: "a", title: "A", scope: "guide" }
    const files = await Promise.all([
      compiler.page({ ...input, file: "a.md" }),
      compiler.page({ ...input, file: "a.mdx" }),
      compiler.page({
        ...input,
        file: "a.json",
        content: {
          schemaVersion: 1,
          blocks: [{ type: "paragraph", children: [{ type: "text", value: token }] }],
        },
      }),
    ])
    const generated = await compiler.collection(
      {
        id: "cards",
        scope: "guide",
        template: {
          id: "card",
          source: "template.ts",
          sections: [{ id: "size", build: () => ({ markdown: valueToken(ref) }) }],
        },
      },
      [{ id: "card", title: "Card", data: {} }],
      { definitionRevision: "v1" },
    )
    for (const doc of [...files, ...generated]) {
      const a = doc.sections[0]!.artifacts[0]!
      assert.ok(
        a.html.includes(size === "small" ? "small" : "&#x3C;large>") ||
          a.html.includes("&lt;large"),
        a.html,
      )
      assert.ok(a.derivedFrom?.includes("component:button"))
      assert.ok(a.provenance.some((p) => p.source === "button.ts"))
    }
    assert.match(files[1]!.sections[0]!.artifacts[0]!.markdown, /v9/)
    assert.ok(files[0]!.sections[0]!.artifacts[0]!.markdown.includes(token))
  }
})
test("Value can display a dimension-specific scalar as inline code in HTML and Markdown", async () => {
  const size = "use`Size"
  const literal = valueToken(value.entity("component:button", "size"))
  const text = [
    'Use <Value ref="entity:component:button" select="size" format="code" />.',
    "",
    "Standalone:",
    "",
    '<Value ref="data.version" format="code" />',
    "",
    "Literal: `" + literal + "`",
  ].join("\n")
  const facts = createSemanticReader(
    buildSemanticIndex([], {
      digest: (text) => text,
      entities: [
        {
          id: "component:button",
          type: "component",
          context: { framework: "react" },
          data: { size },
          provenance: [{ source: "button.ts" }],
        },
        {
          id: "component:button",
          type: "component",
          context: { framework: "solid" },
          data: { size: "createSize" },
          provenance: [{ source: "button.ts" }],
        },
      ],
    }).index,
  )
  const compiler = createCompiler(async () => ({ text, revision: "v1" }), undefined, undefined, {
    facts,
    values: { data: { version: "v9" } },
  })
  for (const [framework, expected, code] of [
    ["react", size, "``" + size + "``"],
    ["solid", "createSize", "`createSize`"],
  ]) {
    const doc = await compiler.page({
      id: "code",
      scope: "guide",
      file: "code.mdx",
      title: "Code",
      dimensions: { framework: framework! },
    })
    const artifact = doc.sections[0]!.artifacts[0]!
    assert.ok(artifact.html.includes("Use <code>" + expected + "</code>."), artifact.html)
    assert.ok(artifact.html.includes("<p><code>v9</code></p>"), artifact.html)
    assert.ok(artifact.markdown.includes("Use " + code + "."), artifact.markdown)
    assert.ok(artifact.markdown.includes("Literal: `" + literal + "`"), artifact.markdown)
  }
})
test("computations declare stable references and report nested missing values and cycles at the caller", () => {
  const at = { source: "guide.mdx", line: 4 }
  assert.throws(
    () =>
      resolveValue(
        value.compute("version"),
        { computed: { version: (_, read) => ({ value: read(value.compute("version")) }) } },
        at,
      ),
    { code: "DOCS_VALUE_CYCLE", location: at },
  )
  assert.throws(() => resolveValue(value.data("field"), { data: {} }, at), {
    code: "DOCS_VALUE_MISSING",
    location: at,
  })
  assert.throws(() => resolveValue(value.compute("absent"), { computed: {} }, at), {
    code: "DOCS_VALUE_MISSING",
    location: at,
  })
})
test("one trusted computation resolves selected and parameterized calls with the same dependencies", () => {
  const at = { source: "guide.mdx", line: 4 }
  const environment: import("@docs-sdk-dev/core").ValueEnvironment = {
    data: { version: "2" },
    computed: {
      release: ({ args, select }, read) => ({
        value:
          select === "name"
            ? String(args ?? "v") + read(value.data("version"))
            : { name: String(args ?? "v") + read(value.data("version")) },
        provenance: [{ source: "docs.config.ts" }],
      }),
      cycle: (_, read) => ({ value: read(value.compute("cycle")) }),
    },
  }
  const parsed = parseValueReference("compute.release#name")!
  assert.deepEqual(parsed, { kind: "compute", key: "release", select: "name" })
  const token = resolveValue(parsed, environment, at)
  const compute = resolveValue({ ...value.compute("release"), select: "name" }, environment, at)
  assert.equal(compute.value, "v2")
  assert.equal(token.value, compute.value)
  assert.deepEqual(token.provenance, compute.provenance)
  assert.deepEqual(token.reads, compute.reads)
  const prefixed = resolveValue(value.compute("release", "edition-"), environment, at)
  assert.deepEqual(prefixed.value, { name: "edition-2" })
  assert.equal(parseValueReference("provider.release"), undefined)
  assert.throws(
    () =>
      resolveValue(
        { kind: "provider", key: "release" } as unknown as ValueReference,
        environment,
        at,
      ),
    { code: "DOCS_VALUE_REFERENCE", location: at },
  )
  assert.throws(() => resolveValue(value.compute("cycle"), environment, at), {
    code: "DOCS_VALUE_CYCLE",
    location: at,
  })
})

test("writable MDX bindings require site authorization at the actual source line", async () => {
  const components = componentRegistry([
    { name: "Slider", props: { value: { type: "number" } }, markdown: () => "Slider" },
  ])
  const compiler = createCompiler(
    async () => ({ text: '\n<Slider bind:value="context.radius" />', revision: "v1" }),
    undefined,
    undefined,
    {
      components,
      values: { context: { radius: 8 } },
      contextBridge: {
        keys: [{ id: "radius", default: 8 }],
        grants: { Slider: { read: ["radius"] } },
      },
    },
  )
  await assert.rejects(
    compiler.page({ id: "radius", scope: "guide", title: "Radius", file: "guide.mdx" }),
    { code: "DOCS_CONTEXT_UNAUTHORIZED", location: { source: "guide.mdx", line: 2 } },
  )
})
test("JSON value descriptors resolve typed component attributes and included fragment parameters before projection", async () => {
  const { composeContent } = await import("@docs-sdk-dev/reader/composition")
  const { content } = await import("@docs-sdk-dev/core/content")
  const fragments = buildSemanticIndex([], {
    digest: (text) => text,
    entities: [
      {
        id: "fragment:install",
        type: "fragment",
        data: {
          schemaVersion: 1,
          parameters: { pkg: { type: "string" } },
          blocks: [
            content.value(value.props("pkg")),
            {
              type: "custom",
              name: "radius",
              attrs: { radius: { $value: value.context("radius") } },
            },
          ],
        },
        provenance: [{ source: "install.json" }],
      },
    ],
  })
  const actual = composeContent(
    content.group([{ type: "include", target: "fragment:install", arguments: { pkg: "pnpm" } }]),
    { kind: "placement", placement: "doc" },
    {},
    {
      value: (ref) => (ref.key === "radius" ? 12 : "unknown"),
      blocks: new Map([
        [
          "radius",
          {
            project(attrs) {
              assert.deepEqual(attrs, { radius: 12 })
              return [content.paragraph("12px")]
            },
          },
        ],
      ]),
    },
    createSemanticReader(fragments.index),
  )
  assert.deepEqual(actual.content.blocks, [content.paragraph("pnpm"), content.paragraph("12px")])
})

test("semantic section receipts retain the selected field and nested compute reads without invalidating an unrelated fact", async () => {
  const { sectionEntityId } = await import("@docs-sdk-dev/core")
  const { createHash } = await import("node:crypto")
  const digest = (input: string) => createHash("sha256").update(input).digest("hex")
  async function compile(size: string, unrelated: string) {
    const entity = {
      id: "component:button",
      type: "component",
      context: { framework: "solid" },
      data: { size, unrelated },
      provenance: [{ source: "button.ts", revision: digest(size + unrelated) }],
    }
    const facts = createSemanticReader(buildSemanticIndex([], { digest, entities: [entity] }).index)
    const compiler = createCompiler(
      async () => ({ text: "Current {{compute.caption}}", revision: "v1" }),
      undefined,
      undefined,
      {
        facts,
        values: {
          computed: {
            caption: (_, read) => ({ value: read(value.entity("component:button", "size")) }),
          },
        },
      },
    )
    const doc = await compiler.page({
      id: "ref",
      scope: "guide",
      file: "ref.md",
      title: "Reference",
      dimensions: { framework: "solid" },
    })
    const reader = createSemanticReader(
      buildSemanticIndex([doc], { digest, entities: [entity] }).index,
    )
    const receipt = reader.resolve(sectionEntityId(doc.identity, "body"), { framework: "solid" })
    assert.equal(receipt.status, "exact")
    if (receipt.status !== "exact") throw Error("missing receipt")
    return receipt.value
  }
  const original = await compile("small", "v1"),
    unrelated = await compile("small", "v2"),
    changed = await compile("large", "v2")
  const reads = (
    original.data as {
      valueReads: {
        ref: { kind: string; key: string; select?: string }
        variant?: string
        digest: string
      }[]
    }
  ).valueReads
  assert.equal(reads.length, 2)
  assert.equal(reads.find((item) => item.ref.kind === "entity")?.ref.select, "size")
  assert.match(reads.find((item) => item.ref.kind === "entity")!.variant!, /framework=solid/)
  assert.ok(reads.some((item) => item.ref.kind === "compute" && item.ref.key === "caption"))
  assert.equal(original.factRevision, unrelated.factRevision)
  assert.notEqual(original.factRevision, changed.factRevision)
})

test("Markdown scopes preserve literal fenced examples and locate invalid nested overrides", async () => {
  const run = (text: string) =>
    createCompiler(async () => ({ text, revision: "r" }), undefined, undefined, {
      values: { context: { framework: "solid" } },
    }).page({ id: "scope", scope: "guide", file: "scopes.md", title: "Scope" })
  const source = [
    ':::scope framework="vue"',
    "",
    "Inside {{context.framework}}.",
    "",
    "```md",
    ':::scope framework="react"',
    "{{context.framework}}",
    ":::",
    "```",
    "",
    ":::",
    "",
    "After {{context.framework}}.",
  ].join("\n")
  const result = (await run(source)).sections[0]!.artifacts[0]!.markdown
  assert.match(result, /Inside vue/)
  assert.match(result, /After solid/)
  assert.ok(result.includes(':::scope framework="react"\n{{context.framework}}'))
  const invalid =
    ':::scope framework="vue" locked="framework"\n\n:::scope framework="solid"\n\nInside.\n\n:::\n\n:::'
  await assert.rejects(run(invalid), {
    code: "DOCS_CONTEXT_READ_ONLY",
    location: { source: "scopes.md", line: 3, field: "framework" },
  })
})

test("registered compute arguments round-trip through text, MDX, native blocks and published section receipts", async (t) => {
  const { mkdtemp, mkdir, writeFile, readFile, rm } = await import("node:fs/promises")
  const { join, resolve } = await import("node:path")
  const { createHash } = await import("node:crypto")
  const { openPinnedReader, createSemanticLoader, sectionEntityId } =
    await import("@docs-sdk-dev/reader")
  const { parseValueReference } = await import("@docs-sdk-dev/core")
  const { buildSite } = await import("../packages/cli/src/operations.ts")
  const args = { count: 2, unit: "ms", nested: [null, { label: "x)}}%<>" }] }
  const ref = value.compute("format", args),
    token = valueToken(ref),
    expression = token.slice(2, -2)
  assert.deepEqual(parseValueReference(expression), ref)
  assert.equal(valueToken(value.compute("legacy")), "{{compute.legacy}}")
  assert.deepEqual(parseValueReference("compute.legacy"), value.compute("legacy"))
  for (const scalar of [null, false, 0, "value"] as const)
    assert.deepEqual(
      parseValueReference(valueToken(value.compute("format", scalar)).slice(2, -2)),
      value.compute("format", scalar),
    )
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/compute-args-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const pages = join(root, "content/pages/guide")
  await mkdir(pages, { recursive: true })
  await writeFile(join(pages, "plain.md"), "# Plain\n\n" + token + "\n")
  await writeFile(
    join(pages, "element.mdx"),
    "# Element\n\n<Value ref='compute.format' args='" +
      JSON.stringify(args).replaceAll("<", "&lt;").replaceAll(">", "&gt;") +
      "' />\n",
  )
  await writeFile(
    join(pages, "attribute.mdx"),
    '# Attribute\n\n<Badge label={ref("compute.format", ' + JSON.stringify(args) + ")} />\n",
  )
  await writeFile(
    join(pages, "native.doc.json"),
    JSON.stringify({
      kind: "document",
      schemaVersion: 1,
      title: "Native",
      blocks: [{ type: "value", ref }],
    }),
  )
  await writeFile(
    join(root, "docs.config.ts"),
    `import { inlineSource } from "@docs-sdk-dev/core/sources";
import { value, valueToken } from "@docs-sdk-dev/core"
const args = ${JSON.stringify(args)}
export default { publication: { targets: ["markdown", "semantic"] }, values: {
  computed: { format: ({args}, read) => ({value: String(read(value.compute("double", args.count))) + args.unit}),
    double: ({args}) => ({value: args * 2}) }
}, components: [{ name: "Badge", props: {label: {type:"string"}}, markdown: ({props}) => props.label }],
collections: [{ id: "typed", scope: "typed", template: { id: "computed", source: "docs.config.ts", sections: [{
  id: "body", build: () => ({markdown: valueToken(value.compute("format", args))})
}] }, from: inlineSource(() => [{ id: "example", title: "Typed", data: {} }]) }] }`,
  )
  const build = await buildSite(root)
  const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")
  const pinned = await openPinnedReader(build.inventoryRevision, {
    sha256: digest,
    readBytes: (path) => readFile(join(root, build.directory, path)),
  })
  const facts = createSemanticLoader(pinned.manifest.semantic!, pinned.readText)
  assert.equal(pinned.manifest.documents.length, 5)
  let published: typeof ref | undefined
  for (const doc of pinned.manifest.documents) {
    assert.match((await pinned.reader.read(doc.identity))!.markdown, /4ms/)
    const fact = await facts.resolve(sectionEntityId(doc.identity, doc.sections[0]!.id), {})
    assert.equal(fact.status, "exact")
    if (fact.status !== "exact") throw Error("Missing section")
    const reads = (fact.value.data as { valueReads: { ref: typeof ref; digest: string }[] })
      .valueReads
    published = reads.find((item) => item.ref.key === "format")?.ref
    assert.deepEqual(published, ref)
    assert.deepEqual(
      reads.find((item) => item.ref.key === "double")?.ref,
      value.compute("double", 2),
    )
    assert.ok(reads.every((item) => /^[a-f0-9]{64}$/.test(item.digest)))
  }
  // A second publisher consumes only the first publication's data and selects its own registration.
  const consumer = await mkdtemp(resolve(".docs-sdk/consume-compute-"))
  t.after(() => rm(consumer, { recursive: true, force: true }))
  const content = join(consumer, "content/pages/read")
  await mkdir(content, { recursive: true })
  await writeFile(
    join(content, "copy.doc.json"),
    JSON.stringify({
      kind: "document",
      schemaVersion: 1,
      title: "Copy",
      blocks: [{ type: "value", ref: published }],
    }),
  )
  await writeFile(
    join(consumer, "docs.config.ts"),
    'export default {publication:{targets:["markdown"]},values:{computed:{format:({args})=>({value:String(args.count)+args.unit})}}}',
  )
  const second = await buildSite(consumer)
  const republished = await openPinnedReader(second.inventoryRevision, {
    sha256: digest,
    readBytes: (path) => readFile(join(consumer, second.directory, path)),
  })
  const copy = (await republished.reader.read({ scope: "read", id: "copy" }))!
  assert.match(copy.markdown, /2ms/)
  const original = (await pinned.reader.read({ scope: "guide", id: "native" }))!
  assert.match(original.markdown, /4ms/)
})

test("invalid compute arguments and changing-argument recursion fail at the originating source", async () => {
  const at = { source: "sample.mdx", line: 3 }
  const compiler = createCompiler(
    async () => ({
      text: "# Sample\n\n<Value ref='compute.format' args='invalid' />",
      revision: "1",
    }),
    undefined,
    undefined,
    { values: { computed: { format: () => ({ value: "ok" }) } } },
  )
  await assert.rejects(
    compiler.page({ file: at.source, scope: "guide", id: "a", title: "Sample" }),
    { code: "DOCS_VALUE_REFERENCE", location: at },
  )
  assert.throws(
    () =>
      resolveValue(
        value.compute("next", 0),
        {
          computed: {
            next: ({ args }, read) => ({ value: read(value.compute("next", Number(args) + 1)) }),
          },
        },
        at,
      ),
    { code: "DOCS_VALUE_BUDGET", location: at },
  )
  assert.throws(
    () =>
      resolveValue(
        value.compute("wide"),
        {
          data: { n: 1 },
          computed: {
            wide(_, read) {
              for (let i = 0; i < 1025; i++) read(value.data("n"))
              return { value: 1 }
            },
          },
        },
        at,
      ),
    { code: "DOCS_VALUE_BUDGET", location: at },
  )
  assert.throws(
    () =>
      resolveValue(
        value.compute("repeat", { x: 1, y: 2 }),
        {
          computed: {
            repeat: (_, read) => ({ value: read(value.compute("repeat", { y: 2, x: 1 })) }),
          },
        },
        at,
      ),
    { code: "DOCS_VALUE_CYCLE", location: at },
  )
  assert.throws(
    () =>
      resolveValue(
        value.compute("limit", -1),
        {
          computed: {
            limit() {
              throw new Error("Expected a positive count")
            },
          },
        },
        at,
      ),
    { code: "DOCS_VALUE_COMPUTE", location: at },
  )
  const accessor = [1]
  let reads = 0
  Object.defineProperty(accessor, "0", {
    get() {
      reads++
      return 1
    },
  })
  const hidden = Object.defineProperty([1], "secret", { value: 2 })
  const symbol = Object.assign([1], { [Symbol()]: 2 })
  for (const invalid of [accessor, hidden, symbol]) {
    assert.throws(() => resolveValue(value.compute("invalid", invalid), {}, at), {
      code: "DOCS_VALUE_REFERENCE",
      location: at,
    })
  }
  assert.equal(reads, 0)
  const cyclic: Record<string, NonNullable<Parameters<typeof value.compute>[1]>> = {}
  cyclic.self = cyclic
  assert.throws(() => resolveValue(value.compute("invalid", cyclic), {}, at), {
    code: "DOCS_VALUE_REFERENCE",
    location: at,
  })
})
