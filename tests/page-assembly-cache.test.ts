import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createProjectionCache } from "@docs-sdk-dev/core"
import { defineAccess } from "@docs-sdk-dev/core/access"
import {
  capture,
  createPageAssemblyCache,
  loadProject,
  project,
} from "../packages/node/src/project.ts"

test("warm page assemblies match clean output through body, metadata, route changes and removal", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-pages-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const dir = join(root, "content/pages/help")
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, "first.md"), "# First\n\n[Next](second.md)")
  const second = join(dir, "second.md")
  await writeFile(second, "# Second\n\nStart.")
  const cache = createPageAssemblyCache()
  const definition = { collections: () => ({}) }
  async function compare() {
    const snapshot = await capture(root)
    const warm = await project(snapshot, definition, undefined, undefined, cache).compile()
    assert.deepEqual(warm, await project(snapshot, definition).compile())
    return warm
  }
  const first = await compare()
  first[0]!.title = "Caller mutation"
  await compare()
  assert.deepEqual(cache.stats(), { reused: 2, compiled: 2 })
  await writeFile(second, "---\ndescription: Reader help\n---\n# Second\n\nRevised.")
  await compare()
  assert.deepEqual(cache.stats(), { reused: 3, compiled: 3 })
  await writeFile(second, "---\nslug: new-address\n---\n# Second")
  await compare()
  assert.deepEqual(cache.stats(), { reused: 3, compiled: 5 })
  await rm(second)
  await assert.rejects(compare, { code: "DOCS_REFERENCE_UNKNOWN" })
})

test("includes and template pages preserve reuse of unrelated page assemblies", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-mixed-pages-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const pages = join(root, "content/pages/guide")
  const templates = join(root, "content/templates")
  await mkdir(pages, { recursive: true })
  await mkdir(templates, { recursive: true })
  const target = join(pages, "target.md")
  const template = join(templates, "topic.template.json")
  const writeTemplate = (markdown: string) =>
    writeFile(template, JSON.stringify({ id: "topic", sections: [{ id: "body", markdown }] }))
  await writeTemplate("Original template section.")
  await writeFile(target, "# Target\n\nOriginal target body.")
  await writeFile(join(pages, "standalone.md"), "# Standalone\n\nUnrelated page.")
  await writeFile(join(pages, "include.mdx"), '# Include\n\n<Include ref="guide/target" />')
  await writeFile(
    join(pages, "topic.doc.json"),
    JSON.stringify({ kind: "template", template: "topic", title: "Topic", data: {} }),
  )
  const cache = createPageAssemblyCache()
  async function compare(assemblies = cache) {
    const snapshot = await capture(root)
    const definition = await loadProject(root, snapshot)
    const warm = await project(snapshot, definition, undefined, undefined, assemblies).compile()
    assert.deepEqual(warm, await project(snapshot, definition).compile())
    return warm
  }
  function bodyAt(documents: Awaited<ReturnType<typeof compare>>, route: string) {
    const document = documents.find((document) => document.route === route)
    assert.ok(document, route)
    return document.sections
      .flatMap(({ artifacts }) => artifacts.map(({ markdown }) => markdown))
      .join("\n")
  }
  await compare()
  await writeTemplate("Edited template section.")
  const afterTemplate = await compare()
  assert.match(bodyAt(afterTemplate, "/guide/topic/"), /Edited template section/)
  assert.deepEqual(cache.stats(), { reused: 2, compiled: 2 })
  await writeFile(target, "# Target\n\nEdited target body.")
  const afterInclude = await compare()
  assert.match(bodyAt(afterInclude, "/guide/include/"), /Edited target body/)
  assert.deepEqual(cache.stats(), { reused: 3, compiled: 3 })

  const persisted = new Map<string, string>()
  await compare(createPageAssemblyCache({ persisted }))
  const restarted = createPageAssemblyCache({ persisted })
  await compare(restarted)
  assert.deepEqual(restarted.stats(), { reused: 4, compiled: 0 })
  await writeFile(target, "# Target\n\nEdited after restarting.")
  const updated = createPageAssemblyCache({ persisted })
  assert.match(bodyAt(await compare(updated), "/guide/include/"), /Edited after restarting/)
  assert.deepEqual(updated.stats(), { reused: 1, compiled: 3 })
})

test("editing a component projection invalidates MDX while preserving plain Markdown assemblies", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/component-assembly-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const pages = join(root, "content/pages/guide")
  await mkdir(pages, { recursive: true })
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await writeFile(join(pages, "plain.md"), "# Plain guide\n\nUnaffected content.")
  await writeFile(join(pages, "component.mdx"), "# Component guide\n\n<Banner />")
  const config = join(root, "docs.config.ts")
  const writeComponent = (markdown: string) =>
    writeFile(
      config,
      `import { defineComponent } from "@docs-sdk-dev/core"
      export default { components: [defineComponent({ name: "Banner", markdown: () => ${JSON.stringify(markdown)} })] }`,
    )
  const cache = createPageAssemblyCache()
  async function compare() {
    const snapshot = await capture(root)
    const definition = await loadProject(root, snapshot)
    const warm = await project(snapshot, definition, undefined, undefined, cache).compile()
    assert.deepEqual(warm, await project(snapshot, definition).compile())
    return warm
  }
  await writeComponent("Initial component text.")
  await compare()
  await writeComponent("Edited component text.")
  const component = (await compare()).find(({ route }) => route === "/guide/component/")
  assert.match(component?.sections[0]?.artifacts[0]?.markdown ?? "", /Edited component text/)
  assert.deepEqual(cache.stats(), { reused: 1, compiled: 3 })
})

test("page assembly reuse revalidates access policies when their names change", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-access-assembly-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const pages = join(root, "content/pages/guide")
  await mkdir(pages, { recursive: true })
  await writeFile(join(pages, "member.md"), "---\nsectionAccess:\n  body: member\n---\n# Guide")
  const snapshot = await capture(root)
  const persisted = new Map<string, string>()
  const cache = createPageAssemblyCache({ persisted })
  const definition = (name: string) => ({
    collections: () => ({}),
    access: defineAccess({ context: () => undefined, policies: { [name]: () => true } }),
  })
  const compile = (name: string) =>
    project(snapshot, definition(name), undefined, undefined, cache).compile()
  await compile("member")
  await compile("member")
  assert.deepEqual(cache.stats(), { reused: 1, compiled: 1 })
  assert.equal(persisted.size, 0)
  await assert.rejects(compile("reader"), {
    code: "DOCS_ACCESS_INVALID",
    message: /Unknown access policy "member"/,
  })
})

test("declared collection inputs reuse documents and invalidate against current input and project bytes", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/collection-cache-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/help"), { recursive: true })
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  const source = "content/message.txt"
  const code = (
    title: string,
    inputs: string[],
  ) => `import { defineSource } from "@docs-sdk-dev/core/sources"

    export default { collections: [{
      id: "notices", scope: "notices", template: { id: "notice", source: "docs.config.ts",
        sections: [{ id: "body", build: ({ data }) => ({ markdown: data }) }] },
      from: defineSource({
        sourceId: "notice", inputs: ${JSON.stringify(inputs)}, cache: { version: "1", inputs: "context" },
        async load({ read }) {
          return { records: [{ id: "welcome", title: ${JSON.stringify(title)}, data: (await read("${source}")).text }] }
        },
      }),
    }] }
`
  await writeFile(join(root, source), "First")
  const module = join(root, "docs.config.ts")
  await writeFile(module, code("Notice", [source]))
  await writeFile(join(root, "content/pages/help/page.md"), "# Intro")
  const cache = createPageAssemblyCache()
  async function compare() {
    const snapshot = await capture(root)
    const definition = await loadProject(root, snapshot)
    const warm = await project(snapshot, definition, undefined, undefined, cache).compile()
    assert.deepEqual(warm, await project(snapshot, definition).compile())
    return warm
  }
  const first = await compare()
  first.at(-1)!.title = "Caller mutation"
  await writeFile(join(root, "content/pages/help/page.md"), "# Intro\n\nNew paragraph")
  await compare()
  assert.deepEqual(cache.collectionStats(), { reused: 1, compiled: 1 })
  await writeFile(join(root, source), "Updated")
  await compare()
  await writeFile(module, code("Changed heading", [source]))
  await compare()
  assert.deepEqual(cache.collectionStats(), { reused: 1, compiled: 3 })
  await writeFile(module, code("Broken declaration", []))
  await assert.rejects(compare, { code: "DOCS_SOURCE_INPUT", location: { source } })
})

test(
  "lazy collection imports are checked before publishing or caching assembled documents",
  { timeout: 120_000 },
  async (t) => {
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(join(process.cwd(), ".docs-sdk/collection-lazy-"))
    t.after(() => rm(root, { recursive: true, force: true }))
    await mkdir(join(root, "content"))
    await mkdir(join(root, "shared"))
    await writeFile(join(root, "package.json"), '{"type":"module"}')
    const selection = join(root, "docs.inputs.json")
    await writeFile(selection, '{"schemaVersion":1,"include":[]}')
    await writeFile(
      join(root, "docs.config.ts"),
      `import { defineSource } from "@docs-sdk-dev/core/sources"
    export default { collections: [{
      id: "notices", scope: "notices", template: { id: "notice", source: "docs.config.ts",
        sections: [{ id: "body", build: () => ({ markdown: "Welcome." }) }] },
      from: defineSource({
        sourceId: "notice", inputs: [], cache: { version: "1", inputs: "context" },
        async load() {
          await globalThis.docsBeforeNoticeImport?.()
          const { default: record } = await import("./shared/notice.json", { with: { type: "json" } })
          return { records: [{ id: "welcome", title: record.title, data: {} }] }
        },
      }),
    }] }
`,
    )
    const cache = createPageAssemblyCache()
    const file = join(root, "shared/notice.json")
    await writeFile(file, '{"title":"Captured title"}')
    const { buildSite } = await import("../packages/cli/src/operations.ts")
    await assert.rejects(buildSite(root), {
      code: "DOCS_SNAPSHOT_INPUT",
      location: { source: "shared/notice.json" },
    })
    await writeFile(selection, '{"schemaVersion":1,"include":["shared"]}')
    const snapshot = await capture(root)
    const earlier = await loadProject(root, snapshot)
    async function loadNewRevisions(batch: string) {
      for (let revision = 0; revision < 5; revision++) {
        await writeFile(join(root, "content/revision.txt"), batch + revision)
        await loadProject(root, await capture(root))
      }
    }
    await loadNewRevisions("idle")
    const compile = async (inputs: typeof snapshot) =>
      project(inputs, await loadProject(root, inputs), undefined, undefined, cache).compile()
    await writeFile(file, '{"title":"Changed title"}')
    await assert.rejects(project(snapshot, earlier, undefined, undefined, cache).compile(), {
      code: "DOCS_PLAN_STALE",
      location: { source: "shared/notice.json" },
    })
    await assert.rejects(compile(snapshot), {
      code: "DOCS_PLAN_STALE",
      location: { source: "shared/notice.json" },
    })
    assert.deepEqual(cache.collectionStats(), { reused: 0, compiled: 0 })
    await writeFile(file, '{"title":"Captured title"}')
    const hooks = globalThis as typeof globalThis & { docsBeforeNoticeImport?: () => Promise<void> }
    let enter!: () => void, release!: () => void
    const started = new Promise<void>((resolve) => {
      enter = resolve
    })
    const resume = new Promise<void>((resolve) => {
      release = resolve
    })
    hooks.docsBeforeNoticeImport = () => {
      delete hooks.docsBeforeNoticeImport
      enter()
      return resume
    }
    const pending = assert.rejects(compile(snapshot), {
      code: "DOCS_PLAN_STALE",
      location: { source: "shared/notice.json" },
    })
    try {
      await started
      await loadNewRevisions("active")
      await writeFile(file, '{"title":"Changed during compilation"}')
    } finally {
      delete hooks.docsBeforeNoticeImport
      release()
      await pending
    }
    await writeFile(file, '{"title":"Captured title"}')
    assert.equal((await compile(snapshot))[0]?.title, "Captured title")
    assert.equal((await compile(snapshot))[0]?.title, "Captured title")
    assert.deepEqual(cache.collectionStats(), { reused: 1, compiled: 1 })
    await writeFile(file, '{"title":"Changed title"}')
    assert.equal((await compile(await capture(root)))[0]?.title, "Changed title")
    assert.deepEqual(cache.collectionStats(), { reused: 1, compiled: 2 })
    const result = await buildSite(root)
    assert.equal(result.documents, 1)
    const { readFile } = await import("node:fs/promises")
    assert.match(
      await readFile(join(root, "dist/site/notices/welcome/index.html"), "utf8"),
      /Changed title/,
    )
  },
)

test("literal MDX reference examples reuse assemblies while an unsaved real include resolves its target", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-literal-references-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const dir = join(root, "content/pages/help")
  await mkdir(dir, { recursive: true })
  const file = "content/pages/help/examples.mdx"
  const literal = [
    "# Examples",
    "",
    'Write `<APIReference entity="api:missing" />` inline.',
    "",
    "~~~~mdx",
    '<Include ref="help/missing" />',
    '<Value ref="missing" />',
    "~~~~",
    "",
    'Plain ``{{entity:api:missing}} and ref("entity:api:missing")`` labels.',
  ].join("\n")
  await writeFile(join(root, file), literal)
  await writeFile(join(dir, "target.md"), "# Target\n\nActual upstream body.")
  const snapshot = await capture(root)
  const cache = createPageAssemblyCache()
  const host = project(snapshot, { collections: () => ({}) }, undefined, undefined, cache)
  await host.compile()
  await host.compile()
  assert.deepEqual(cache.stats(), { compiled: 2, reused: 2 })
  const projected = (await host.draft(file, '# Draft\n\n<Include ref="help/target" />')).document
  assert.match(projected.sections[0]!.artifacts[0]!.markdown, /Actual upstream body/)
  const quoted = (await host.draft(file, literal)).document
  assert.match(quoted.sections[0]!.artifacts[0]!.markdown, /api:missing/)
})

test("graph dependency discovery respects Markdown literals, live values and actual MDX attributes", async () => {
  const { markdownDependencies } = await import("@docs-sdk-dev/core")
  const fact = { facts: true, includes: false }
  const local = { facts: false, includes: false }
  for (const component of ["APIReference", "Reference", "Value"]) {
    const element = "<" + component + ' ref="api:docs/list" />'
    assert.deepEqual(markdownDependencies("Before " + element + " after.", "test.mdx"), fact)
    assert.deepEqual(markdownDependencies("`" + element + "`", "test.mdx"), local)
  }
  assert.deepEqual(
    markdownDependencies('<Callout title={ref( "entity:api:docs/list#name")} />', "test.mdx"),
    fact,
  )
  assert.deepEqual(
    markdownDependencies("<Callout title='ref(\"entity:api:docs/list#name\")' />", "test.mdx"),
    local,
  )
  assert.deepEqual(markdownDependencies('<Include ref="a/b" />', "test.mdx"), {
    facts: false,
    includes: true,
  })
  assert.deepEqual(markdownDependencies('<Include ref="a/b" />', "test.md"), local)
  const value = "{{entity:api:docs/list#name}}"
  assert.deepEqual(markdownDependencies(value, "test.md"), fact)
  assert.deepEqual(markdownDependencies("```txt docs-values\n" + value + "\n```", "test.md"), fact)
  assert.deepEqual(
    markdownDependencies("`" + value + "`\n\n```txt\n" + value + "\n```", "test.md"),
    local,
  )
})

test("cached collections discover sibling edition declarations once per unchanged build", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/cached-editions-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"), { recursive: true })
  await writeFile(join(root, "content/default.txt"), "dense")
  await writeFile(
    join(root, "docs.config.ts"),
    `import { defineSource } from "@docs-sdk-dev/core/sources"
    export default { collections: ["en", "fr"].map(locale => ({
      id:locale, scope:"components", template:{id:"card",source:"docs.config.ts",sections:[
        {id:"body",build:({context})=>({markdown:context.style})}]},
      from: defineSource({
        sourceId: "card-" + locale, cache: { version: "1", inputs: "context" },
        inputs: locale === "en" ? ["content/default.txt"] : [],
        async load({read}) {
          return { records: [{id:"card",title:"Card",data:{},dimensions:{locale}, ...(locale === "en" && {
            dimensionDefinitions:{style:{kind:"preference",values:["dense","roomy"],default:(await read("content/default.txt")).text}}})}] }
        },
      }),
    })) }
`,
  )
  const assemblies = createPageAssemblyCache()
  async function prepare() {
    const snapshot = await capture(root)
    const definition = await loadProject(root, snapshot)
    return {
      run: () => project(snapshot, definition, undefined, undefined, assemblies).compile(),
    }
  }
  const first = await prepare()
  for (let build = 0; build < 2; build++) {
    const docs = await first.run()
    assert.deepEqual(
      docs.map((doc) => doc.sections[0]!.artifacts[0]!.markdown.trim()),
      ["dense", "dense"],
    )
  }
  assert.deepEqual(assemblies.collectionStats(), { reused: 2, compiled: 2 })
  await writeFile(join(root, "content/default.txt"), "roomy")
  const changed = await prepare()
  for (let build = 0; build < 2; build++)
    assert.deepEqual(
      (await changed.run()).map((doc) => doc.sections[0]!.artifacts[0]!.markdown.trim()),
      ["roomy", "roomy"],
    )
  assert.deepEqual(assemblies.collectionStats(), { reused: 4, compiled: 4 })
})

test("a shared Markdown projection cannot bypass a collection's declared asset inputs", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/collection-assets-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"), { recursive: true })
  await writeFile(join(root, "content/card.txt"), "Card")
  const projections = createProjectionCache()
  async function compile(inputs: string[]) {
    await writeFile(
      join(root, "docs.config.ts"),
      `import { defineSource } from "@docs-sdk-dev/core/sources"
      export default { collections: [{
        id: "cards", scope: "cards", template: { id: "card", source: "docs.config.ts",
          sections: [{ id: "body", build: () => ({ markdown: "[Card](content/card.txt)", source: "docs.config.ts" }) }] },
        from: defineSource({
          sourceId: "cards", inputs: ${JSON.stringify(inputs)}, cache: { version: "1", inputs: "context" },
          async load() { return { records: [{ id: "one", title: "One", data: {} }] } },
        }),
      }] }`,
    )
    const snapshot = await capture(root)
    return project(snapshot, await loadProject(root, snapshot), undefined, projections).compile()
  }
  const [card] = await compile(["content/card.txt"])
  assert.match(card!.sections[0]!.artifacts[0]!.markdown, /resource-assets\/authored/)
  await assert.rejects(compile([]), { code: "DOCS_REFERENCE_UNKNOWN" })
})
