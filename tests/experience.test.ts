import { defineSource } from "@docs-sdk-dev/core/sources"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { execFileSync } from "node:child_process"
import { join, resolve } from "node:path"
import { tmpdir } from "node:os"
import test, { type TestContext } from "node:test"
import {
  defineCollection,
  doc,
  extendTemplate,
  packageDoc,
  include,
  defineTemplate,
  entity,
  reference,
} from "@docs-sdk-dev/core/authoring"
import { componentTemplate, components, typescriptDeclarations } from "@docs-sdk-dev/typescript"
import { buildSemanticIndex, checkContracts, DocsError } from "@docs-sdk-dev/core"
import { createSemanticReader } from "@docs-sdk-dev/reader"
import { openDocs, type ContentView } from "@docs-sdk-dev/reader"
import { capture, digest, loadProject, project } from "../packages/node/src/project.ts"
import { loadConfig } from "../packages/node/src/load-config.ts"
import { publishDocumentation } from "@docs-sdk-dev/cli/dependency"

async function compileConfig(root: string, definition: Awaited<ReturnType<typeof loadConfig>>) {
  const snapshot = await capture(root)
  const prepared = await definition.prepareSources!(
    async (path) => {
      const input = snapshot.files.get(path)
      if (!input)
        throw new DocsError("DOCS_SOURCE_MISSING", "Source absent from fixture.", { source: path })
      return input
    },
    [...snapshot.files.keys()],
  )
  return project(snapshot, {
    ...definition,
    pages: [...(definition.pages ?? []), ...prepared.pages],
    entities: [...(definition.entities ?? []), ...prepared.entities],
    relations: [...(definition.relations ?? []), ...prepared.relations],
  }).compile()
}

test("discovered component collection follows barrel edits and exact-edition authored replacements", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-components-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/components"), { recursive: true })
  await writeFile(
    join(root, "view.tsx"),
    'throw Error("must never execute"); export function Button(p: {label: string}) { return <button>{p.label}</button> }; export const Widget = () => 42',
  )
  const barrel = join(root, "index.ts")
  await writeFile(
    join(root, "tsconfig.json"),
    JSON.stringify({ compilerOptions: { paths: { "@view": ["./view.tsx"] } } }),
  )
  await writeFile(barrel, 'export { Button, Widget } from "@view"')
  const template = extendTemplate(componentTemplate(), {
    source: "index.ts",
    order: ["props"],
    sections: [],
  })
  const config = await loadConfig(
    {
      collections: [
        defineCollection({ id: "components", from: components({ entry: "index.ts" }), template }),
      ],
    },
    undefined,
    [],
    async () => {
      throw Error()
    },
    {},
  )
  const compile = async () => compileConfig(root, config)
  const [button] = await compile()
  assert.deepEqual(
    button.sections.map((s) => s.id),
    ["props", "source"],
  )
  assert.match(button.sections[0].artifacts[0].markdown, /label/)
  const authored = join(root, "content/pages/components/button.md")
  await writeFile(authored, "# My Button\n\nHandwritten instructions.")
  const [override] = await compile()
  assert.equal(override.title, "My Button")
  assert.deepEqual(override.references, [{ object: "component:components/button" }])
  const { index } = buildSemanticIndex([override], { digest })
  assert.equal(checkContracts(index, createSemanticReader(index)).status, "pass")
  assert.ok(override.entities?.some((e) => e.id === "component:components/button"))
  await rm(authored)
  assert.deepEqual(await compile(), [button])
  const json = join(root, "content/pages/components/button.doc.json")
  await writeFile(
    json,
    JSON.stringify({
      schemaVersion: 2,
      kind: "document",
      title: "Native Button",
      blocks: [
        { blockId: "intro", type: "markdown", value: "A native description." },
        {
          blockId: "binding",
          type: "reference",
          target: "prop:components/button#label",
          select: "type",
        },
      ],
    }),
  )
  const [native] = await compile()
  assert.equal(native.title, "Native Button")
  assert.match(native.sections[0].artifacts[0].markdown, /A native description/)
  assert.ok(native.entities?.some((e) => e.id === "component:components/button"))
  await rm(json)
  await writeFile(barrel, 'export { Button as Action } from "./view"')
  assert.deepEqual(
    (await compile()).map((d) => d.identity.id),
    ["action"],
  )
  await writeFile(join(root, "extra.ts"), 'export { Button as Action, Widget } from "./view"')
  const multi = await loadConfig(
    {
      collections: [
        defineCollection({
          id: "public",
          from: components({
            entry: ["index.ts", "extra.ts"],
            filter: (item) => item.name !== "Widget",
            map: (item) => ({ id: "stable-action", title: item.name + " control" }),
          }),
          template: componentTemplate(),
        }),
      ],
    },
    undefined,
    [],
    async () => {
      throw Error()
    },
    {},
  )
  const pages = await compileConfig(root, multi)
  assert.deepEqual(
    pages.map(({ identity, title }) => [identity.id, title]),
    [["stable-action", "Action control"]],
  )
})

test("publication reads keep their context and reject changed bytes", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-open-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(join(root, "content/pages/guide/start.md"), "# Start\n\nHello from the guide.")
  await writeFile(join(root, "package.json"), '{"name":"guide","version":"1.0.0"}')
  await writeFile(
    join(root, "docs.config.ts"),
    'export default { dimensions: { runtime: { kind: "preference", values: ["node", "browser"], default: "node" } } }',
  )
  await writeFile(
    join(root, "content/documentation.module.ts"),
    'export default { exports: { start: { scope: "guide", id: "start" } } }',
  )
  const release = await publishDocumentation({ root, output: join(root, "dist") })
  const declarations = execFileSync(
    process.execPath,
    [
      resolve("packages/cli/dist/cli.js"),
      "typegen",
      release.directory,
      "--pin",
      release.inventoryRevision,
    ],
    { encoding: "utf8" },
  )
  await writeFile(join(root, "refs.d.ts"), declarations)
  await writeFile(
    join(root, "host.ts"),
    `
    import type { DocumentId, DocumentContext, SectionId, PublicExport, InventoryRevision } from "./refs"
    const page = "guide/start" satisfies DocumentId
    const browser = { runtime: "browser" } satisfies DocumentContext<"guide/start">
    // @ts-expect-error The publication declares only node and browser
    const mobile = { runtime: "mobile" } satisfies DocumentContext<"guide/start">
    const exported = "start" satisfies PublicExport
    const pin = "${release.inventoryRevision}" satisfies InventoryRevision
    // @ts-expect-error Unknown document
    const missing = "guide/missing" satisfies DocumentId
    // @ts-expect-error Unknown section of an existing document
    const unknown = "missing" satisfies SectionId<typeof page>
    // @ts-expect-error Unknown export name
    const internal = "internal" satisfies PublicExport
  `,
  )
  execFileSync(process.execPath, [
    resolve("node_modules/typescript/bin/tsc"),
    "--ignoreConfig",
    "--noEmit",
    "--skipLibCheck",
    join(root, "host.ts"),
  ])
  const docs = await openDocs({
    revision: release.inventoryRevision,
    host: {
      sha256: digest,
      readBytes: (file) => readFile(join(release.directory, file)),
    },
  })
  assert.throws(() => docs.withContext({ runtime: "other" }), { code: "DOCS_CONTEXT_UNAVAILABLE" })
  const [start, missing] = await docs
    .withContext({ locale: "fr" })
    .compose([doc("guide/start"), "guide/missing"])
  assert.equal(start.status, "exact")
  assert.match(start.value.markdown, /Hello/)
  assert.equal(missing.status, "missing")
  assert.equal((await docs.read("guide/start", { section: "unknown" })).status, "missing")
  await writeFile(join(release.directory, "content/guide/start/index.md"), "new bytes")
  await assert.rejects(docs.read("guide/start"), { code: "DOCS_ARTIFACT_INTEGRITY" })
})

async function templateFixture(t: TestContext, prefix: string) {
  const root = await mkdtemp(join(tmpdir(), prefix))
  t.after(() => rm(root, { recursive: true, force: true }))
  await Promise.all([
    mkdir(join(root, "content/templates"), { recursive: true }),
    mkdir(join(root, "content/pages/guide"), { recursive: true }),
    symlink(resolve("node_modules"), join(root, "node_modules"), "dir"),
    writeFile(join(root, "package.json"), '{"private":true,"type":"module"}'),
  ])
  return root
}

test("project templates bind Markdown, MDX and JSON without a collection", async (t) => {
  const root = await templateFixture(t, "docs-page-template-")
  await writeFile(
    join(root, "content/templates/topic.template.ts"),
    `import { defineTemplate } from "@docs-sdk-dev/core/authoring"
    export default defineTemplate({
      schema: { "~standard": { version: 1, vendor: "fixture", validate(data) {
        return typeof data?.summary === "string" ? { value: { ...data, summary: data.summary.toUpperCase() } }
          : { issues: [{ path: ["summary"], message: "Expected a summary." }] }
      } } },
      sections: {
        summary: ({ data }) => data.summary,
        next: { title: "Next", content: "Then publish." },
      },
    })`,
  )
  for (const extension of ["md", "mdx"])
    await writeFile(
      join(root, "content/pages/guide", extension + "." + extension),
      "---\ntitle: Topic\ntemplate: topic\ndata: { summary: Shared summary }\n---\nMy body.",
    )
  await writeFile(
    join(root, "content/pages/guide/json.doc.json"),
    JSON.stringify({
      kind: "template",
      template: "topic",
      title: "Topic",
      data: { summary: "Shared summary" },
    }),
  )
  const snapshot = await capture(root)
  const pages = await project(snapshot, await loadProject(root, snapshot)).compile()
  assert.equal(pages.length, 3)
  for (const page of pages) {
    assert.equal(page.template?.id, "topic")
    const authored = page.identity.id !== "json"
    assert.deepEqual(
      page.sections.map((section) => section.id),
      [...(authored ? ["body"] : []), "summary", "next"],
    )
    assert.match(
      page.sections.find((section) => section.id === "summary")!.artifacts[0].markdown,
      /SHARED SUMMARY/,
    )
    assert.match(
      page.sections.find((section) => section.id === "next")!.artifacts[0].markdown,
      /Then publish/,
    )
    if (authored) assert.match(page.sections[0].artifacts[0].markdown, /My body/)
    assert.ok(
      page.provenance.some(
        (item) =>
          item.layer === "template" && item.source === "content/templates/topic.template.ts",
      ),
    )
  }
  await writeFile(
    join(root, "content/pages/guide/json.doc.json"),
    JSON.stringify({
      kind: "template",
      template: "topic",
      title: "Missing summary",
      data: {},
    }),
  )
  const invalid = await capture(root)
  await assert.rejects(project(invalid, await loadProject(root, invalid)).compile(), {
    code: "DOCS_TEMPLATE_INVALID_CONFIG",
    location: { source: "content/pages/guide/json.doc.json", field: "data.summary" },
  })
})

test("Markdown posts and custom discovery observe the same captured membership and bytes", async (t) => {
  const { files, postTemplate } = await import("@docs-sdk-dev/core/authoring")
  const root = await mkdtemp(join(tmpdir(), "docs-discovery-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "posts/drafts"), { recursive: true })
  await writeFile(join(root, "posts/first.md"), "# First\n\nPublished post.")
  await writeFile(join(root, "posts/drafts/hidden.md"), "# Draft\n")
  const flags = defineSource({
    id: "flags",
    discover: (ctx) => ctx.glob("*.flag").map((source) => ({ id: source.split(".")[0]!, source })),
    async extract(seed, ctx) {
      const file = await ctx.read(seed.source)
      assert.equal((await ctx.stat(seed.source))?.revision, file.revision)
      return { body: file.text }
    },
  })
  const config = await loadConfig(
    {
      collections: [
        defineCollection({
          id: "blog",
          from: files("posts/**/*.md", { exclude: ["posts/drafts/**"] }),
          template: postTemplate(),
        }),
        defineCollection({ id: "flags", from: flags, template: postTemplate() }),
      ],
    },
    undefined,
    [],
    async () => {
      throw Error()
    },
    {},
  )
  const compile = async () => compileConfig(root, config)
  assert.deepEqual(
    (await compile()).map((page) => page.title),
    ["First"],
  )
  await writeFile(join(root, "verbose.flag"), "Print details.")
  const withFlag = await compile()
  assert.deepEqual(
    withFlag.map((page) => page.title),
    ["First", "verbose"],
  )
  assert.match(withFlag[1]!.sections[0]!.artifacts[0]!.markdown, /Print details/)
  await rm(join(root, "verbose.flag"))
  assert.equal((await compile()).length, 1)
})

test("an OpenAPI source and template compile through automatic collection discovery", async (t) => {
  const { apiTemplate, openapi } = await import("@docs-sdk-dev/openapi")
  const root = await mkdtemp(join(tmpdir(), "docs-spec-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(
    join(root, "api.json"),
    JSON.stringify({
      openapi: "3.0.3",
      info: { title: "Notes", version: "1" },
      paths: {
        "/notes": {
          get: { operationId: "listNotes", responses: { "200": { description: "All notes" } } },
        },
      },
    }),
  )
  const config = await loadConfig(
    {},
    undefined,
    ["content/collections/api.collection.ts"],
    async () => ({
      default: defineCollection({ id: "api", from: openapi("api.json"), template: apiTemplate() }),
    }),
    {},
  )
  const [page] = await compileConfig(root, config)
  assert.equal(page!.identity.id, "list-notes")
  assert.match(
    page!.sections.find((section) => section.id === "responses")!.artifacts[0]!.markdown,
    /All notes/,
  )
  assert.ok(page!.entities?.some((entity) => entity.id === "api:api/listNotes"))
})

test("named template parts and explicit inheritance preserve definition lineage", async (t) => {
  const { defineTemplate } = await import("@docs-sdk-dev/core/authoring")
  const root = await mkdtemp(join(tmpdir(), "docs-inheritance-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, "base.ts"), "first definition")
  await writeFile(join(root, "topic.ts"), "topic definition")
  const base = defineTemplate<string>({
    id: "base",
    source: "base.ts",
    sections: {
      overview: ({ data }) => ({ markdown: data }),
      details: () => ({ markdown: "Original" }),
    },
  })
  const template = defineTemplate({
    id: "topic",
    source: "topic.ts",
    extends: base,
    order: ["details", "overview"],
    sections: { details: () => ({ markdown: "Custom details" }) },
  })
  const config = await loadConfig(
    {
      collections: [
        defineCollection({
          id: "guide",
          template,
          from: defineSource({
            load: () => ({
              records: [{ id: "start", title: "Start", data: "Welcome", source: "topic.ts" }],
            }),
          }),
        }),
      ],
    },
    undefined,
    [],
    async () => {
      throw Error()
    },
    {},
  )
  const compile = async () => (await compileConfig(root, config))[0]!
  const page = await compile()
  assert.deepEqual(
    page.sections.map((section) => section.id),
    ["details", "overview"],
  )
  assert.ok(page.provenance.some((item) => item.source === "base.ts" && item.layer === "template"))
  await writeFile(join(root, "base.ts"), "second definition")
  assert.notEqual((await compile()).template?.revision, page.template?.revision)
  assert.throws(() => defineTemplate({ ...base, extends: template }), /inheritance repeats/)
})

test("a convention-discovered template inherits another by typed import", async (t) => {
  const root = await templateFixture(t, "docs-discovered-template-inheritance-")
  await writeFile(
    join(root, "content/templates/base.template.ts"),
    `
    import { defineTemplate } from "@docs-sdk-dev/core/authoring"
    export default defineTemplate({ sections: { intro: "Welcome", use: "Default guidance" } })
  `,
  )
  await writeFile(
    join(root, "content/templates/child.template.ts"),
    `
    import { defineTemplate } from "@docs-sdk-dev/core/authoring"
    import base from "./base.template.js"
    export default defineTemplate({
      extends: base,
      order: ["use", "intro"],
      sections: { use: "Child guidance" },
    })
  `,
  )
  await writeFile(
    join(root, "content/pages/guide/setup.md"),
    "---\ntemplate: child\n---\n# Setup\n",
  )
  const snapshot = await capture(root)
  const [page] = await project(snapshot, await loadProject(root, snapshot)).compile()
  assert.equal(page?.template?.id, "child")
  assert.deepEqual(
    page?.sections.map((section) => section.id),
    ["use", "intro"],
  )
  assert.match(page!.sections[0]!.artifacts[0]!.markdown, /Child guidance/)
  assert.ok(
    page?.provenance.some(
      (item) => item.layer === "template" && item.source === "content/templates/base.template.ts",
    ),
  )
})

test("a discovered collection can import a template that has no explicit ID or source", async (t) => {
  const root = await templateFixture(t, "docs-discovered-collection-template-")
  await mkdir(join(root, "content/collections"), { recursive: true })
  await writeFile(
    join(root, "content/templates/release.template.ts"),
    `
    import { defineTemplate } from "@docs-sdk-dev/core/authoring"
    export default defineTemplate<{ changes: string }>({ sections: { changes: ({ data }) => data.changes } })
  `,
  )
  await writeFile(
    join(root, "content/collections/releases.collection.ts"),
    `import { defineSource } from "@docs-sdk-dev/core/sources"

    import { defineCollection } from "@docs-sdk-dev/core/authoring"
    import release from "../templates/release.template.js"
    export default defineCollection({
      scope: "releases",
      template: release,
      from: defineSource({ load: () => ({ records: [{ id: "v1", title: "First release", data: { changes: "Markdown support" } }] }) }),
    })
  `,
  )
  const snapshot = await capture(root)
  const [page] = await project(snapshot, await loadProject(root, snapshot)).compile()
  assert.equal(page?.template?.id, "release")
  assert.equal(page?.binding, "releases")
  assert.equal(page?.route, "/releases/v1/")
  assert.match(page!.sections[0]!.artifacts[0]!.markdown, /Markdown support/)
})

test("generated template bindings resolve later collections, authored takeovers and cycles", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-template-bindings-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const directory = join(root, "content/pages/source")
  await mkdir(directory, { recursive: true })
  await writeFile(join(root, "template.ts"), "// template")
  const target = join(directory, "start.mdx")
  const from = () => [{ id: "start", title: "Start", data: null }]
  const consumer = defineTemplate({
    id: "summary",
    source: "template.ts",
    sections: {
      body: () => include(doc("source/start", { section: "body" })),
      count: () => reference(entity("setting:limits"), { select: "size" }),
    },
  })
  const original = defineTemplate({
    id: "original",
    source: "template.ts",
    sections: {
      body: () => ({ markdown: "Generated text." }),
    },
  })
  const config = await loadConfig(
    {
      collections: [
        defineCollection({
          id: "guide",
          template: consumer,
          from: defineSource({ load: () => ({ records: from() }) }),
        }),
        defineCollection({
          id: "source",
          template: original,
          from: defineSource({
            load: () => ({
              records: from().map((entry) => ({
                ...entry,
                entities: [
                  {
                    id: "setting:limits",
                    type: "setting",
                    data: { size: 17 },
                    provenance: [{ source: "template.ts" }],
                  },
                ],
              })),
            }),
          }),
        }),
      ],
    },
    undefined,
    [],
    async () => {
      throw Error()
    },
    {},
  )
  const compile = async () => compileConfig(root, config)
  const pages = await compile()
  const [body, count] = pages[0]!.sections
  assert.match(body!.artifacts[0]!.markdown, /Generated text/)
  assert.ok(body!.artifacts[0]!.derivedFrom?.includes("section:source/start#body"))
  assert.match(count!.artifacts[0]!.markdown, /17/)
  assert.ok(count!.artifacts[0]!.derivedFrom?.includes("setting:limits"))
  assert.deepEqual(buildSemanticIndex(pages, { digest }).diagnostics, [])
  const overlayDir = join(root, "content/pages/guide")
  await mkdir(overlayDir, { recursive: true })
  const overlay = join(overlayDir, "start.doc.json")
  const patch = {
    kind: "overlay",
    upstreamRevision: pages[0]!.origin!.upstreamRevision,
    sections: { body: { after: reference(entity("setting:limits"), { select: "size" }) } },
  }
  await writeFile(overlay, JSON.stringify(patch))
  assert.match((await compile())[0]!.sections[0]!.artifacts[1]!.markdown, /17/)
  await writeFile(target, "# Start\n\nRevised source.")
  await assert.rejects(compile(), { code: "DOCS_OVERLAY_STALE" })
  await rm(overlay)
  await writeFile(target, "# Start\n\nAuthored text.")
  assert.match((await compile())[0]!.sections[0]!.artifacts[0]!.markdown, /Authored text/)
  await writeFile(target, '# Start\n\n<Include ref="guide/start" />')
  await assert.rejects(compile(), /include cycle/)
})

test("MDX embeds only authorized package exports with exact publication and edition evidence", async (t) => {
  const parent = await mkdtemp(join(tmpdir(), "docs-include-"))
  t.after(() => rm(parent, { recursive: true, force: true }))
  const library = join(parent, "library"),
    host = join(parent, "host"),
    installed = join(host, "node_modules/notes")
  const source = join(library, "content/pages/guide")
  await mkdir(source, { recursive: true })
  await mkdir(join(host, "content/pages/help"), { recursive: true })
  await mkdir(installed, { recursive: true })
  await writeFile(join(library, "package.json"), '{"name":"notes","version":"1.0.0"}')
  await writeFile(
    join(source, "start.md"),
    "# Setup\n\nUse {yourKey}.\n\n## Options\n\n[Guide](https://example.org/docs)",
  )
  const release = await publishDocumentation({
    root: library,
    output: join(installed, "docs"),
    exports: { setup: doc("guide/start"), api: { entity: "document:guide/start" } },
  })
  const locator = {
    schemaVersion: 1,
    distribution: "embedded",
    inventoryRevision: release.inventoryRevision,
  }
  const manifest = join(installed, "package.json")
  await writeFile(manifest, JSON.stringify({ ...release.software, docsSdk: locator }))
  const page = join(host, "content/pages/help/start.mdx"),
    config = join(host, "docs.config.ts")
  const includeMarkup = '<Include package="notes" export="setup" />'
  await writeFile(page, "# Help\n\n" + includeMarkup + "\n\n```mdx\n" + includeMarkup + "\n```")
  const compile = async () => {
    const snapshot = await capture(host)
    return project(snapshot, await loadProject(host, snapshot)).compile()
  }
  await assert.rejects(compile(), /Declare the package/)
  const pin = async (inventoryRevision: string) =>
    writeFile(
      config,
      "export default " +
        JSON.stringify({
          packageIncludes: { notes: { version: "1.0.0", inventoryRevision } },
        }),
    )
  await pin(release.inventoryRevision)
  const pages = await compile()
  const artifact = pages[0]!.sections[0]!.artifacts[0]!
  assert.match(artifact.markdown, /## Setup/)
  assert.match(artifact.html, /Use \{yourKey\}/)
  assert.ok(
    artifact.provenance.some((item) => item.source === "notes@1.0.0/content/pages/guide/start.md"),
  )
  const semantic = buildSemanticIndex(pages, { digest })
  assert.deepEqual(semantic.diagnostics, [])
  const section = semantic.index.entities.find((e) => e.id === "section:help/start#body")!
  assert.deepEqual(section.variants[0]!.externalReferences, [
    {
      project: "notes",
      entity: "document:guide/start",
      inventoryRevision: release.inventoryRevision,
      context: {},
    },
  ])
  await writeFile(join(host, "package.json"), '{"name":"host-help","version":"1.0.0"}')
  const hosted = await publishDocumentation({
    root: host,
    output: join(parent, "releases"),
    exports: {
      article: doc("help/start"),
      subject: { entity: "section:help/start#body" },
    },
  })
  const { openDocumentModule } = await import("@docs-sdk-dev/reader")
  const opened = await openDocumentModule(hosted.inventoryRevision, hosted.software, {
    sha256: digest,
    readBytes: (file) => readFile(join(hosted.directory, file)),
  })
  assert.equal(opened.status, "opened")
  const reader = await openDocs({
    revision: hosted.inventoryRevision,
    host: {
      sha256: digest,
      readBytes: (file) => readFile(join(hosted.directory, file)),
    },
  })
  await assert.rejects(reader.readPackage(packageDoc("host-help", "article")), {
    code: "DOCS_REFERENCE_DENIED",
  })
  const composed = await openDocs({
    revision: hosted.inventoryRevision,
    packages: [opened],
    host: {
      sha256: digest,
      readBytes: (file) => readFile(join(hosted.directory, file)),
    },
  })
  const parts = await composed.compose([doc("help/start"), packageDoc("host-help", "article")])
  assert.deepEqual(
    parts.map((item) => item.status),
    ["exact", "exact"],
  )
  const view: ContentView = {
    id: "integrated-help",
    content: [include(doc("help/start")), include(packageDoc("host-help", "article"))],
  }
  assert.deepEqual(await composed.compose(view), parts)
  const pinnedView: ContentView = {
    id: "pinned-help",
    content: [
      include(doc("help/start"), { dimensions: { locale: "fr" } }),
      include(packageDoc("host-help", "article"), { dimensions: { locale: "fr" } }),
      include(doc("help/start")),
    ],
  }
  assert.deepEqual(
    (await composed.compose(pinnedView)).map((part) => part.status),
    ["unavailable", "unavailable", "exact"],
  )
  assert.equal(
    (await composed.readPackage(packageDoc("host-help", "undeclared"))).status,
    "missing",
  )
  await assert.rejects(composed.readPackage(packageDoc("host-help", "subject")), {
    code: "DOCS_REFERENCE_INVALID",
  })
  const records = await reader.entities("section", (_data, id) => id, "help/start")
  assert.deepEqual(
    records.map((record) => record.value),
    [section.id],
  )
  assert.deepEqual(records[0]!.provenance, section.variants[0]!.provenance)
  const published = await opened.readExport("article")
  assert.equal(published.status, "exact")
  assert.equal(published.kind, "markdown")
  assert.match(published.value.markdown, /Use \{yourKey\}/)
  const subject = await opened.readExport("subject")
  assert.equal(subject.status, "exact")
  assert.equal(subject.kind, "entity")
  assert.deepEqual(subject.value.externalReferences, section.variants[0]!.externalReferences)
  await pin("0".repeat(64))
  await assert.rejects(compile(), /configured version or inventory pin/)
  await pin(release.inventoryRevision)
  await writeFile(page, '# Help\n\n<Include package="notes" export="missing" />')
  await assert.rejects(compile(), /not-found/)
  await writeFile(page, '# Help\n\n<Include package="notes" export="api" />')
  await assert.rejects(compile(), /document or section export/)
  const native = join(host, "content/pages/help/bound.doc.json")
  const target = "document:guide/start"
  const binding = (factRevision?: string) =>
    JSON.stringify({
      schemaVersion: 2,
      kind: "document",
      title: "Bound",
      blocks: [{ blockId: "value", type: "reference", target, select: "title", factRevision }],
    })
  await writeFile(native, binding())
  await writeFile(page, '# Help\n\n<Value ref="document:guide/start" select="title" />')
  await assert.rejects(compile(), /not-found/)
  const importFacts = (facts: string[], inventoryRevision = release.inventoryRevision) =>
    writeFile(
      config,
      "export default " +
        JSON.stringify({
          packageIncludes: { notes: { version: "1.0.0", inventoryRevision, facts } },
        }),
    )
  await importFacts(["setup"])
  await assert.rejects(compile(), /public entity export/)
  await importFacts(["api"], "0".repeat(64))
  await assert.rejects(compile(), /pin/)
  await importFacts(["api"])
  const bound = await compile()
  for (const document of bound) {
    const value = document.sections[0].artifacts[0]
    assert.match(value.markdown, /Setup/)
    assert.deepEqual(value.externalReferences, [
      {
        project: "notes",
        entity: target,
        inventoryRevision: release.inventoryRevision,
        context: {},
      },
    ])
    assert.ok(value.provenance.some((p) => p.source === "notes@1.0.0/content/pages/guide/start.md"))
    assert.ok(!value.derivedFrom?.includes(target))
  }
  assert.deepEqual(buildSemanticIndex(bound, { digest }).diagnostics, [])
  const collectionPath = join(host, "content/collections/summary.collection.ts")
  await mkdir(join(host, "content/collections"), { recursive: true })
  // Plain descriptors exercise the serializable authoring contract in an installed project.
  await writeFile(
    collectionPath,
    `export default {
    id: "summary", from: { kind: "docs-source", async load() { return { records: [{ id: "setup", title: "Setup", data: {} }] } } },
    template: { id: "summary", source: "content/collections/summary.collection.ts", sections: [
      { id: "body", build: () => ({ include: { package: "notes", export: "setup" } }) },
      { id: "fact", build: () => ({ reference: { entity: "document:guide/start", select: "title" } }) }
    ] }
  }`,
  )
  const templates = await compile()
  const summary = templates.find((document) => document.identity.scope === "summary")!
  assert.match(summary.sections[0]!.artifacts[0]!.markdown, /yourKey/)
  assert.match(summary.sections[1]!.artifacts[0]!.markdown, /Setup/)
  for (const section of summary.sections)
    assert.equal(
      section.artifacts[0]!.externalReferences?.[0]?.inventoryRevision,
      release.inventoryRevision,
    )
  assert.deepEqual(buildSemanticIndex(templates, { digest }).diagnostics, [])
  await rm(collectionPath)
  await writeFile(native, binding("obsolete"))
  await assert.rejects(compile(), /Stale fact pin/)
  await rm(native)
  await writeFile(page, "# Help\n\n" + includeMarkup)
  await writeFile(
    manifest,
    JSON.stringify({
      ...release.software,
      docsSdk: { ...locator, distribution: "remote", base: "https://example.invalid" },
    }),
  )
  await assert.rejects(compile(), /remote-denied/)
})

test("local Include follows edition, section and transitive source changes and diagnoses cycles", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-local-include-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const guide = join(root, "content/pages/guide")
  await mkdir(join(guide, "@locale=fr"), { recursive: true })
  await writeFile(join(guide, "start.md"), "# Start\n\nDefault.")
  const target = join(guide, "@locale=fr/start.md")
  await writeFile(target, "# Commencer\n\nBienvenue.")
  const middle = join(guide, "@locale=fr/intro.mdx")
  await writeFile(
    middle,
    '# Intro\n\n<Callout>\n\n<Include src="./start.md" section="body" />\n\n</Callout>',
  )
  const consumer = join(guide, "@locale=fr/setup.mdx")
  await writeFile(consumer, '# Setup\n\n<Include ref="guide/intro" />')
  const compile = async () => {
    const snap = await capture(root)
    return project(snap, await loadProject(root, snap)).compile()
  }
  const pages = await compile()
  const body = pages.find((page) => page.identity.id === "setup")!.sections[0]!.artifacts[0]!
  assert.match(body.markdown, /Bienvenue/)
  assert.deepEqual(body.derivedFrom, ["document:guide/intro"])
  await writeFile(target, "# Commencer\n\nMis à jour.")
  assert.match(
    (await compile()).find((page) => page.identity.id === "setup")!.sections[0]!.artifacts[0]!.html,
    /Mis à jour/,
  )
  await writeFile(middle, '# Intro\n\n<Include ref="guide/setup" />')
  await assert.rejects(compile(), /include cycle/)
})

test("relative Includes bind literal arguments without changing the target or sharing another invocation", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-include-values-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const guide = join(root, "content/pages/guide")
  await mkdir(guide, { recursive: true })
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await writeFile(
    join(root, "docs.config.ts"),
    'export default { values: { params: { package: "default" } } }',
  )
  await writeFile(join(guide, "value.json"), '{"manager":"npm"}')
  await writeFile(
    join(guide, "install.md"),
    "# Install\n\nRun {{manager}} install {{param.package}}.",
  )
  const install = join(guide, "start.mdx")
  await writeFile(
    install,
    [
      "# Start",
      '<Include src="./install.md" with={{ package: "one" }} />',
      '<Include src="./install.md" with={{ package: "two" }} />',
    ].join("\n\n"),
  )
  const snapshot = await capture(root)
  const docs = await project(snapshot, await loadProject(root, snapshot)).compile()
  const text = (id: string) =>
    docs.find(({ identity }) => identity.id === id)?.sections[0]?.artifacts[0]?.markdown ?? ""
  assert.match(text("start"), /npm install one[\s\S]*npm install two/)
  assert.doesNotMatch(text("start"), /install default/)
  assert.match(text("install"), /npm install default/)
})

test("inline MDX values project typed facts as literal text and retain the read dependency", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-values-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const guide = join(root, "content/pages/guide"),
    file = join(guide, "usage.mdx")
  await mkdir(guide, { recursive: true })
  const config = join(root, "docs.config.ts")
  const write = (value: string) =>
    writeFile(
      config,
      "export default " +
        JSON.stringify({
          entities: [
            {
              id: "component:forms/button",
              type: "component",
              data: { name: "Button" },
              provenance: [{ source: "docs.config.ts" }],
            },
            {
              id: "prop:forms/button#size",
              type: "prop",
              data: { default: value },
              provenance: [{ source: "docs.config.ts" }],
            },
          ],
        }),
    )
  await write("medium")
  await writeFile(
    file,
    '# Usage\n\nThe **<Reference entity="component:forms/button" />** default is <Value ref="Button.props.size.default" />.',
  )
  const compile = async () => {
    const snap = await capture(root)
    return project(snap, await loadProject(root, snap)).compile()
  }
  const artifact = (await compile())[0]!.sections[0]!.artifacts[0]!
  assert.match(artifact.markdown, /default is medium/)
  assert.deepEqual(artifact.derivedFrom, ["component:forms/button", "prop:forms/button#size"])
  await write("<Danger />")
  assert.match((await compile())[0]!.sections[0]!.artifacts[0]!.html, /&(?:lt|#x3c);Danger/i)
  await writeFile(
    file,
    '# Usage\n\n<Value ref="prop:forms/button#size" select="default" factRevision="stale" />',
  )
  await assert.rejects(compile(), /Stale fact pin/)
  await writeFile(file, '# Usage\n\n<Value ref="prop:forms/button#size" select="typo" />')
  await assert.rejects(compile(), /Missing typo/)
})

test("explicit partial overlays keep generated facts, follow unmodified fields and reject stale pins", async (t) => {
  const { files, postTemplate } = await import("@docs-sdk-dev/core/authoring")
  const root = await mkdtemp(join(tmpdir(), "docs-overlay-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const pages = join(root, "content/pages/blog")
  await mkdir(pages, { recursive: true })
  await mkdir(join(root, "posts"))
  const upstream = join(root, "posts/news.md"),
    overlay = join(pages, "news.doc.json")
  await writeFile(upstream, "# News\n\nFirst revision.")
  const config = await loadConfig(
    {
      collections: [
        defineCollection({ id: "blog", from: files("posts/*.md"), template: postTemplate() }),
      ],
    },
    undefined,
    [],
    async () => {
      throw Error()
    },
    {},
  )
  const compile = async () => compileConfig(root, config)
  const [first] = await compile()
  assert.equal(first!.origin?.kind, "generated")
  const set = (extra: object) =>
    writeFile(
      overlay,
      JSON.stringify({
        kind: "overlay",
        sections: { body: { after: { markdown: "Editorial note." } } },
        ...extra,
      }),
    )
  await set({ upstreamRevision: first!.origin!.upstreamRevision, outline: "compact" })
  const [result] = await compile()
  assert.equal(result!.origin?.kind, "overlay")
  assert.equal(result!.outlineName, "compact")
  assert.deepEqual(
    result!.defaultOrigins?.findLast(({ field }) => field === "outline"),
    {
      field: "outline",
      source: "content/pages/blog/news.doc.json",
      action: "set",
    },
  )
  assert.deepEqual(
    result!.sections[0]!.artifacts.map((a) => a.markdown),
    ["First revision.", "Editorial note."],
  )
  assert.equal(
    result!.sections[0]!.artifacts[1]!.provenance[0]!.source,
    "content/pages/blog/news.doc.json",
  )
  await writeFile(upstream, "# News\n\nChanged upstream.")
  await assert.rejects(compile(), { code: "DOCS_OVERLAY_STALE" })
  await set({})
  assert.match((await compile())[0]!.sections[0]!.artifacts[0]!.markdown, /Changed upstream/)
  await set({ data: { body: "Authored field" } })
  assert.equal((await compile())[0]!.sections[0]!.artifacts[0]!.markdown, "Authored field")
  await rm(upstream)
  await assert.rejects(compile(), { code: "DOCS_OVERLAY_ORPHAN" })
})

test("a data-only template compiles snapshot bytes and locates required entry fields", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-data-template-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/templates"), { recursive: true })
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  const source = "content/templates/tutorial.template.json"
  const page = "content/pages/guide/tutorial.doc.json"
  await writeFile(
    join(root, source),
    JSON.stringify({
      id: "tutorial",
      sections: [
        { id: "intro", markdown: "Before you start." },
        { id: "steps", field: "instructions", required: true },
      ],
    }),
  )
  const entry = {
    kind: "template",
    title: "Tutorial",
    template: "tutorial",
    data: { instructions: "Install the tool." },
  }
  await writeFile(join(root, page), JSON.stringify(entry))
  const snapshot = await capture(root)
  await writeFile(join(root, source), "{")
  const [doc] = await project(snapshot, await loadProject(root, snapshot)).compile()
  assert.deepEqual(
    doc.sections.map((section) => section.artifacts[0].markdown.trim()),
    ["Before you start.", "Install the tool."],
  )
  const broken = await capture(root)
  await assert.rejects(loadProject(root, broken), {
    code: "DOCS_TEMPLATE_INVALID_CONFIG",
    location: { source },
  })
  await writeFile(join(root, source), snapshot.files.get(source)!.text)
  await writeFile(join(root, page), JSON.stringify({ ...entry, data: {} }))
  const missing = await capture(root)
  await assert.rejects(project(missing, await loadProject(root, missing)).compile(), {
    code: "DOCS_TEMPLATE_INVALID_CONFIG",
    location: { source: page, field: "data.instructions" },
  })
})

test("installed registry templates preview, pin, upgrade and protect editable copies", async (t) => {
  const { previewRegistry, applyRegistry } =
    await import("../packages/node/src/template-registry.ts")
  const root = await mkdtemp(join(tmpdir(), "docs-registry-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const pkg = join(root, "node_modules", "example-templates")
  await mkdir(pkg, { recursive: true })
  await writeFile(join(pkg, "index.js"), 'throw Error("template package executed")')
  const publish = (version: string, markdown: string) =>
    writeFile(
      join(pkg, "package.json"),
      JSON.stringify({
        name: "example-templates",
        version,
        main: "index.js",
        docsSdkTemplates: { tutorial: { id: "tutorial", sections: [{ id: "intro", markdown }] } },
      }),
    )
  await publish("1.0.0", "First edition.")
  const input = { package: "example-templates", name: "tutorial", mode: "package" as const }
  const initial = await previewRegistry(root, input)
  const { source } = await import("@docs-sdk-dev/core")
  const pinned = {
    mode: "package" as const,
    source: source.package(input.package, { version: "1.0.0", export: input.name }),
  }
  assert.deepEqual(await previewRegistry(root, pinned), initial)
  const { execute } = await import("../packages/cli/src/operations.ts")
  const preview = await execute(root, { operation: "template.registry.preview", input: pinned })
  assert.equal(preview.status, "ok")
  const conflicting = await execute(root, {
    operation: "template.registry.preview",
    input: { ...input, ...pinned },
  })
  assert.equal(conflicting.status, "invalid")
  const target = join(root, initial.file)
  await assert.rejects(readFile(target), { code: "ENOENT" })
  await applyRegistry(root, { ...input, review: initial.review })
  const resolveTemplate = async () =>
    (await loadProject(root, await capture(root))).templates!.get("tutorial")!
  assert.equal((await resolveTemplate()).revision, initial.pin.revision)
  await publish("1.1.0", "Second edition.")
  await assert.rejects(previewRegistry(root, pinned), { code: "DOCS_SOURCE_REFERENCE" })
  await assert.rejects(resolveTemplate(), { code: "DOCS_TEMPLATE_INVALID_CONFIG" })
  const { diagnose } = await import("../packages/cli/src/diagnostics.ts")
  const diagnosis = await diagnose(root)
  assert.equal(diagnosis.status, "fail")
  const [fix] = diagnosis.diagnostics[0]!.fixes!
  assert.equal(fix?.operation, "template.registry.preview")
  assert.deepEqual(fix.input, input)
  assert.equal(fix.sourceRevision, digest(await readFile(target)))

  await assert.rejects(applyRegistry(root, { ...input, review: initial.review }), {
    code: "DOCS_PLAN_STALE",
  })
  const copy = { ...input, mode: "copy" as const }
  const upgrade = await previewRegistry(root, copy)
  assert.ok(upgrade.previous)
  assert.equal(upgrade.previous.version, "1.0.0")
  await applyRegistry(root, { ...copy, review: upgrade.review })
  assert.equal((await applyRegistry(root, { ...copy, review: upgrade.review })).status, "current")
  const edited = JSON.parse(await readFile(target, "utf8")) as {
    definition: { sections: { markdown: string }[] }
  }
  edited.definition.sections[0].markdown = "Local edition."
  await writeFile(target, JSON.stringify(edited))
  await publish("2.0.0", "Third edition.")
  await assert.rejects(previewRegistry(root, copy), { code: "DOCS_WRITE_CONFLICT" })
  await rm(pkg, { recursive: true })
  const local = await resolveTemplate()
  assert.deepEqual(local.sections[0].build({ data: {}, source: "entry" }), {
    markdown: "Local edition.",
    source: initial.file,
  })
})

test("React memo and forwardRef use their imported bindings and retain local props evidence", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-react-components-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(
    join(root, "props.ts"),
    "export interface InputProps { value: string; disabled?: boolean }",
  )
  await writeFile(
    join(root, "input.tsx"),
    `
    import React, { forwardRef as withRef } from "react"
    import { InputProps } from "./props"
    throw Error("must not execute")
    export const Input = React.memo(withRef<HTMLInputElement, InputProps>((props, ref) => <input ref={ref} />))
    export const Label = React.memo((props: { text: string }) => <span>{props.text}</span>)
    const forwardRef = (f: unknown) => f
    export const Unrelated = forwardRef((props: InputProps) => <input />)
  `,
  )
  const definition = await loadConfig(
    {
      collections: [
        defineCollection({
          id: "ui",
          from: components({ entry: "input.tsx" }),
          template: componentTemplate(),
        }),
      ],
    },
    undefined,
    [],
    async () => {
      throw Error()
    },
    {},
  )
  const docs = await compileConfig(root, definition)
  assert.deepEqual(docs.map((doc) => doc.title).sort(), ["Input", "Label"])
  const props = docs
    .find((doc) => doc.title === "Input")!
    .sections.find((section) => section.id === "props")!
  assert.ok(
    props.artifacts.every((artifact) =>
      artifact.provenance.some((origin) => origin.source === "props.ts"),
    ),
  )
  assert.match(props.artifacts[0].markdown, /value.*string.*required/)
})

test("a real installed library's README and declarations open as attributed third-party exports", async (t) => {
  const { adaptDependencyDocs } = await import("@docs-sdk-dev/cli/dependency")
  const { openDocumentModule } = await import("@docs-sdk-dev/reader/node")
  const output = await mkdtemp(join(tmpdir(), "docs-adapted-"))
  t.after(() => rm(output, { recursive: true, force: true }))
  const options = {
    from: resolve("."),
    package: "picocolors",
    version: "1.1.1",
    provider: "consumer-handbook",
    output,
    sources: [
      { name: "readme", path: "README.md", kind: "markdown" },
      typescriptDeclarations({
        name: "colors",
        path: "types.d.ts",
        exports: { formatter: "Formatter" },
      }),
    ] as const,
  }
  const release = await adaptDependencyDocs(options)
  assert.equal(release.status, "published")
  const opened = await openDocumentModule(release.inventoryRevision, release.software, {
    sha256: digest,
    readBytes: (path) => readFile(join(release.directory, path)),
  })
  assert.equal(opened.status, "opened")
  for (const source of options.sources) {
    const result = await opened.readExport(source.name)
    assert.equal(result.status, "exact")
    assert.equal(result.kind, "markdown")
    assert.equal(result.adaptation?.provider, "consumer-handbook")
    assert.equal(
      result.adaptation?.source.sha256,
      digest(await readFile(resolve("node_modules/picocolors", source.path))),
    )
    assert.match(result.value.markdown, /picocolors@1.1.1/)
  }
  const fact = await opened.readExport("formatter")
  assert.equal(fact.status, "exact")
  assert.equal(fact.kind, "entity")
  assert.equal(fact.adaptation?.provider, options.provider)
  assert.deepEqual(fact.value.provenance[0].range, { start: 1, end: 1 })
  assert.equal(fact.value.provenance[0].evidence, "extracted")
  assert.match((fact.value.data as { declaration: string }).declaration, /input: string \| number/)
  assert.equal(
    (
      await adaptDependencyDocs({
        ...options,
        sources: [
          typescriptDeclarations({
            name: "colors",
            path: "types.d.ts",
            exports: { missing: "UnknownColor" },
          }),
        ],
      })
    ).reason,
    "facts-missing",
  )
  assert.equal(
    (await adaptDependencyDocs({ ...options, version: "0.0.1" })).reason,
    "version-mismatch",
  )
  assert.equal(
    (
      await adaptDependencyDocs({
        ...options,
        sources: [{ name: "missing", path: "missing.md", kind: "markdown" }],
      })
    ).reason,
    "sources-missing",
  )
})

test("scaffolding previews exact edition bytes, preserves routes and refuses stale or occupied destinations", async (t) => {
  const { execute, parseCommand } = await import("@docs-sdk-dev/cli")
  async function operation(action: string, input: object) {
    const report = await execute(root, parseCommand("scaffold", [action, JSON.stringify(input)])!)
    if (report.status !== "ok")
      throw Object.assign(new Error(report.diagnostics[0]?.message), {
        code: report.diagnostics[0]?.code,
      })
    return report.result as Awaited<
      ReturnType<typeof import("../packages/node/src/scaffold.ts").previewScaffold>
    >
  }
  const root = await mkdtemp(join(tmpdir(), "docs-scaffold-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const source = join(root, "docs.config.ts")
  const config = (text: string) => `export default { collections: [{ id: "notes",
    from: { kind: "docs-source", async load() { return { records: [{ id: "intro", title: "Start", slug: "start-here", dimensions: { locale: "en" }, source: "docs.config.ts", data: {} }] } } },
    template: { id: "note", source: "docs.config.ts", sections: [{ id: "intro", title: "Introduction", build: () => ({ markdown: ${JSON.stringify(text)}, widget: {name: "demo",description: "interactive demo",props:{}} }) }] }
  }] }`
  await writeFile(source, config("First edition. Use {token} or `{token}`."))
  const identity = { scope: "notes", id: "intro", dimensions: { locale: "en" } }
  for (const format of ["markdown", "mdx", "json", "overlay"] as const) {
    const input = { identity, format }
    const review = await operation("preview", input)
    assert.deepEqual(review.flattenedArtifacts, format === "overlay" ? [] : ["intro/0"])
    assert.deepEqual(
      review.losses.map((loss) => [loss.artifact, loss.target, loss.kind, loss.source]),
      format === "overlay"
        ? []
        : [["intro/0", "markdown", "interactive-example", "docs.config.ts"]],
    )
    const path = join(root, review.file)
    await assert.rejects(readFile(path), { code: "ENOENT" })
    await writeFile(source, config("Second edition."))
    await assert.rejects(operation("apply", { ...input, review: review.review }), {
      code: "DOCS_PLAN_STALE",
    })
    await writeFile(source, config("First edition. Use {token} or `{token}`."))
    await operation("apply", { ...input, review: (await operation("preview", input)).review })
    assert.equal(await readFile(path, "utf8"), review.source)
    const snapshot = await capture(root)
    const [page] = await project(snapshot, await loadProject(root, snapshot)).compile()
    assert.equal(page.origin?.kind, format === "overlay" ? "overlay" : "authored")
    assert.match(page.route, /start-here\/$/)
    assert.match(page.sections[0].artifacts[0].markdown, /First edition/)
    assert.match(page.sections[0].artifacts[0].html, /Use \{token\} or <code>\{token\}<\/code>/)
    await assert.rejects(operation("apply", { ...input, review: review.review }), {
      code: "DOCS_SCAFFOLD_SOURCE",
    })
    await rm(path)
  }
})

test("workspace federation mounts independently pinned packages, maps contexts and reports missing or conflicting members", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-federation-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const config = join(root, "docs.config.ts")
  await writeFile(
    join(root, "package.json"),
    JSON.stringify({ name: "handbook", version: "1.0.0", workspaces: ["packages/*"] }),
  )
  const versions = { alpha: "1.0.0", beta: "2.1.0" }
  for (const [name, version] of Object.entries(versions)) {
    const pkg = join(root, "packages", name)
    await mkdir(join(pkg, "content/pages/guide/@locale=en"), { recursive: true })
    await writeFile(join(pkg, "package.json"), JSON.stringify({ name, version }))
    await writeFile(
      join(pkg, "content/pages/guide/@locale=en/start.md"),
      "# " +
        name +
        " manual\n\n" +
        name +
        " instructions. [Start again](/guide/locale/en/start/).\n",
    )
    const release = await publishDocumentation({
      root: pkg,
      output: join(pkg, "dist"),
      exports: { start: doc("guide/start") },
    })
    const { rename } = await import("node:fs/promises")
    await mkdir(join(pkg, "docs"))
    await rename(release.directory, join(pkg, "docs", release.inventoryRevision))
    await writeFile(
      join(pkg, "package.json"),
      JSON.stringify({
        name,
        version,
        docsSdk: {
          schemaVersion: 1,
          distribution: "embedded",
          inventoryRevision: release.inventoryRevision,
        },
      }),
    )
    await writeFile(
      join(pkg, "docs.config.ts"),
      'throw Error("Host must never load the package config")',
    )
  }
  const writeConfig = (betaScope: string, version = versions.beta) =>
    writeFile(
      config,
      "export default " +
        JSON.stringify({
          modules: [
            {
              workspace: "packages/*",
              mounts: {
                alpha: {
                  scope: "libraries/alpha",
                  dimensions: { locale: "language" },
                  exports: { start: "intro" },
                },
                beta: {
                  scope: betaScope,
                  version,
                  dimensions: { locale: "language" },
                  exports: { start: "intro" },
                },
              },
            },
          ],
        }),
    )
  await writeConfig("libraries/beta")
  async function compile() {
    const snap = await capture(root)
    return project(snap, await loadProject(root, snap)).compile()
  }
  const pages = await compile()
  assert.equal(pages.length, 2)
  for (const page of pages) {
    const name = page.meta!.module as keyof typeof versions
    assert.equal(page.meta!.version, versions[name])
    assert.equal(page.identity.dimensions.language, "en")
    assert.match(page.sections[0].artifacts[0].markdown, new RegExp(name + " instructions"))
    assert.equal(page.sections[0].artifacts[0].externalReferences![0]!.context!.locale, "en")
    assert.ok(
      page.sections[0].artifacts[0].provenance.some(
        (item) => item.source === "packages/" + name + "/package.json",
      ),
    )
  }
  const { symlink } = await import("node:fs/promises")
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const { execute } = await import("../packages/cli/src/operations.ts")
  const built = await execute(root, { operation: "docs.build", input: {} })
  assert.equal(built.status, "ok", JSON.stringify(built.diagnostics))
  const html = await readFile(
    join(root, "dist/site/libraries/alpha/language/en/intro/index.html"),
    "utf8",
  )
  assert.match(html, /href="\/libraries\/alpha\/language\/en\/intro\/"/)
  const search = await execute(root, {
    operation: "docs.search",
    input: { query: "alpha instructions", context: { language: "en" } },
  })
  assert.equal(search.status, "ok")
  assert.match(JSON.stringify(search), /libraries\/alpha/)
  await writeConfig("libraries/alpha")
  await assert.rejects(compile(), /Conflicting mounted document/)
  await writeConfig("libraries/beta", "9.0.0")
  await assert.rejects(compile(), /differs from the host pin/)
  await writeConfig("libraries/beta")
  await rm(join(root, "packages/beta"), { recursive: true })
  await assert.rejects(compile(), /Missing declared workspace module beta/)
})

test("default component discovery resolves real installed React declarations with field provenance", async (t) => {
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/external-component-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const { symlink } = await import("node:fs/promises")
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await writeFile(
    join(root, "package.json"),
    JSON.stringify({ name: "button-controls", version: "1.0.0", exports: { ".": "./button.tsx" } }),
  )
  await writeFile(
    join(root, "docs.config.ts"),
    `
    import { components, componentTemplate } from "@docs-sdk-dev/typescript"
    export default { collections: [{ id: "ui", from: components({ packageJson: "package.json" }), template: componentTemplate() }] }
  `,
  )
  await writeFile(
    join(root, "button.tsx"),
    `
    import { forwardRef, type ButtonHTMLAttributes } from "react"
    type ButtonProps = Pick<ButtonHTMLAttributes<HTMLButtonElement>, "disabled" | "type">
    const Root = (props: ButtonProps) => <button {...props} />
    const Icon = (props: { label: string }) => <span>{props.label}</span>
    export const Group = Object.assign(Root, { Icon })
    export const Button = forwardRef<HTMLButtonElement, ButtonProps>((props, ref) => <button ref={ref} {...props} />)
  `,
  )
  const snap = await capture(root)
  const pages = await project(snap, await loadProject(root, snap)).compile()
  assert.deepEqual(pages.map((page) => page.title).sort(), ["Button", "Group", "Group.Icon"])
  const icon = pages.find((page) => page.title === "Group.Icon")!
  assert.ok(icon.entities!.some((entity) => entity.id === "prop:ui/group.icon#label"))
  const page = pages.find((page) => page.title === "Button")!
  const props = page.entities!.filter((entity) => entity.type === "prop")
  assert.deepEqual(props.map((p) => p.id).sort(), [
    "prop:ui/button#disabled",
    "prop:ui/button#type",
  ])
  assert.ok(
    props.every((p) =>
      p.provenance?.some(
        (item) =>
          item.source.endsWith("node_modules/@types/react/index.d.ts") &&
          item.range &&
          item.revision,
      ),
    ),
  )
})

test("hosted page provenance tracks the original source and missing Markdown stays visible", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-legacy-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const source = "terms.mdx"
  await writeFile(join(root, source), '{(() => { throw Error("host only") })()}')
  const compile = async (url: string) => {
    await writeFile(
      join(root, "docs.config.ts"),
      `
      import { hostedPages } from ${JSON.stringify(import.meta.resolve("@docs-sdk-dev/core/sources"))}
      export default { sources: [hostedPages({ id: "legacy", pages: ${JSON.stringify([
        { id: "terms", title: "Terms", source, url },
      ])} })] }
    `,
    )
    const snapshot = await capture(root)
    return project(snapshot, await loadProject(root, snapshot)).compile()
  }
  const [page] = await compile("https://support.example/terms")
  assert.equal(page.template, undefined)
  const artifact = page.sections[0].artifacts[0]
  assert.match(artifact.markdown, /Open the original page/)
  assert.ok(artifact.losses?.some((loss) => loss.severity === "warning" && loss.source === source))
  const before = page.entities?.find((entity) => entity.type === "hosted-page")?.provenance
  assert.ok(before?.length)
  await writeFile(join(root, source), "{7 * 2}")
  const [changed] = await compile("https://support.example/terms")
  assert.notDeepEqual(
    changed.entities?.find((entity) => entity.type === "hosted-page")?.provenance,
    before,
  )
  for (const url of [
    "javascript:void(0)",
    "//outside.example/page",
    "https://[",
    "https://user@example.org/",
  ])
    await assert.rejects(compile(url), { code: "DOCS_HOSTED_PAGE_URL" })
})

test("a configured claim checks each edition, source evidence, scalar types and a removed subject", async (t) => {
  const { check } = await import("../packages/cli/src/check.ts")
  const { symlink } = await import("node:fs/promises")
  const root = await mkdtemp(resolve(".docs-sdk/claim-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const subject = "setting:server"
  async function configure(values: unknown[]) {
    const entities = values.map((port, index) => ({
      id: subject,
      type: "setting",
      context: { version: String(index + 1) },
      data: { defaults: { port } },
      provenance: [{ source: "config.ts", revision: digest(JSON.stringify(port)) }],
    }))
    await writeFile(
      join(root, "docs.config.ts"),
      `import { defineClaim } from "@docs-sdk-dev/core/authoring"
      export default { entities: ${JSON.stringify(entities)}, contractRules: [
        defineClaim({ id: "server-port", ref: "setting:server", assert: { "defaults.port": 8080 } })
      ] }`,
    )
  }
  await configure([8080, 8080])
  assert.equal((await check(root)).status, "pass")
  await configure([8080, "8080"])
  const changed = await check(root, { changed: true })
  assert.equal(changed.status, "fail")
  assert.equal(changed.findings.length, 1)
  assert.match(changed.findings[0].message, /expected 8080, found "8080"/)
  assert.equal(changed.findings[0].evidence[0].source, "config.ts")
  await configure([{}])
  assert.match((await check(root)).findings[0].message, /Expected a scalar/)
  await configure([])
  const removed = await check(root)
  assert.equal(removed.status, "fail")
  assert.match(removed.findings[0].message, /Missing claim subject/)
})

test("projection diagnostics locate the requested edition and matching source range", async () => {
  const { projectionDiagnostic } = await import("@docs-sdk-dev/core")
  const match = { source: "guide.mdx", range: { start: 3, end: 6 }, revision: "published" }
  const loss = {
    severity: "info" as const,
    target: "markdown" as const,
    kind: "mdx-component" as const,
    line: 4,
    source: match.source,
    message: "Text fallback",
  }
  const diagnostic = projectionDiagnostic(loss, "guide", "intro", { locale: "zh" }, [
    match,
    { ...match, range: { start: 12, end: 16 } },
    { ...match, source: "other.mdx" },
  ])
  assert.deepEqual(diagnostic.related, [match])
  assert.deepEqual(diagnostic.location, {
    source: "guide.mdx",
    line: 4,
    document: "guide",
    section: "intro",
    dimensions: { locale: "zh" },
    revision: "published",
    range: { start: 3, end: 6 },
  })
})

test("qualified template replacement checks authored and generated instances against the new schema", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-global-template-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/manual"), { recursive: true })
  const source = "content/templates/note.template.ts",
    replacement = "content/templates/replacement.template.ts"
  const { content } = await import("@docs-sdk-dev/core/content")
  const fact = entity("release:current")
  const base = {
    id: "note",
    revision: "1",
    source,
    sections: [{ id: "body", build: () => ({ markdown: "Original" }) }],
  }
  const next = {
    ...base,
    id: "replacement",
    source: replacement,
    schema: {
      "~standard": {
        version: 1 as const,
        vendor: "fixture",
        validate(data: unknown) {
          const text = (data as { text?: unknown })?.text
          return typeof text === "string"
            ? { value: { text } }
            : { issues: [{ message: "Entry data does not match the template contract." }] }
        },
      },
    },
    sections: [
      { id: "body", build: ({ data }: { data: { text: string } }) => ({ markdown: data.text }) },
      {
        id: "bindings",
        build: () => [
          include(doc("manual/shared")),
          reference(fact, { select: "version" }),
          content.group([content.value(fact.entity, "version")]),
        ],
      },
    ],
  }
  await writeFile(join(root, "content/pages/manual/shared.md"), "# Shared\n\nThe shared note.")
  const file = join(root, "content/pages/manual/page.doc.json")
  await writeFile(
    file,
    JSON.stringify({
      kind: "template",
      template: "note",
      title: "Manual",
      data: { text: "Authored data" },
    }),
  )
  const compile = async (rules: { source: string; id: string; use: string }[]) => {
    const definition = await loadConfig(
      {
        templateReplacements: rules,
        collections: [
          {
            id: "guide",
            template: base,
            from: defineSource({
              load: () => ({
                records: [
                  {
                    id: "intro",
                    title: "Generated",
                    source,
                    data: { text: "Generated data" },
                    entities: [
                      {
                        id: fact.entity,
                        type: "release",
                        data: { version: "v3" },
                        provenance: [{ source }],
                      },
                    ],
                  },
                ],
              }),
            }),
          },
        ],
      },
      "docs.config.ts",
      [source, replacement],
      async (path) => ({ default: path === source ? base : next }),
      {},
    )
    return compileConfig(root, definition)
  }
  const rules = [{ source, id: "note", use: "replacement" }]
  const docs = (await compile(rules)).filter((page) => page.identity.id !== "shared")
  assert.deepEqual(docs.map((page) => page.sections[0].artifacts[0].markdown.trim()).sort(), [
    "Authored data",
    "Generated data",
  ])
  assert.ok(docs.every((page) => page.template?.id === "replacement"))
  for (const page of docs) {
    const artifacts = page.sections.find((section) => section.id === "bindings")!.artifacts
    assert.match(artifacts[0]!.markdown, /The shared note/)
    assert.deepEqual(artifacts[0]!.derivedFrom, ["document:manual/shared"])
    for (const result of artifacts.slice(1)) {
      assert.equal(result.markdown.trim(), "v3")
      assert.deepEqual(result.derivedFrom, [fact.entity])
      assert.ok(result.provenance.some((item) => item.source === source))
    }
  }
  await assert.rejects(compile([{ ...rules[0], source: "other-package" }]), /No template matches/)
  await assert.rejects(
    compile([...rules, { source: replacement, id: "replacement", use: "note" }]),
    /cycle/,
  )
  await writeFile(
    file,
    JSON.stringify({ kind: "template", template: "note", title: "Manual", data: {} }),
  )
  await assert.rejects(compile(rules), /template contract/)
})

test("the CLI and development inspector locate the same published projection loss", async (t) => {
  const { execute } = await import("../packages/cli/src/operations.ts")
  const { inspectPage } = await import("../packages/site/src/dev-inspector.ts")
  const { realpath } = await import("node:fs/promises")
  const cache = resolve(".docs-sdk")
  await mkdir(cache, { recursive: true })
  const root = await mkdtemp(join(cache, "shared-diagnostics-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const dir = join(root, "content/pages/guide")
  await mkdir(dir, { recursive: true })
  await writeFile(
    join(dir, "intro.mdx"),
    '# Intro\n\n<Callout title="Tip">\n\nRead the guide.\n\n</Callout>\n',
  )
  const built = await execute(root, { operation: "docs.build", input: {} })
  assert.equal(built.status, "ok", JSON.stringify(built.diagnostics))
  const report = await execute(root, { operation: "docs.diagnostics", input: {} })
  assert.equal(report.status, "ok", JSON.stringify(report.diagnostics))
  const result = report.result as Awaited<
    ReturnType<typeof import("../packages/cli/src/diagnostics.ts").diagnose>
  >
  const issue = result.diagnostics.find((item) => item.domain === "projection")
  assert.equal(issue?.location?.source, "content/pages/guide/intro.mdx")
  const inspected = await inspectPage(
    root,
    await realpath(join(root, "dist/site")),
    "/guide/intro/",
  )
  assert.ok(inspected?.includes(issue!.code))
  assert.ok(inspected?.includes(issue!.location!.source + ":" + issue!.location!.line))
})

test("a complete hosted Markdown export retains source evidence and resolves its original links", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-legacy-export-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const source = "original.mdx",
    projection = "published.md"
  const raw =
    "# Usage\n\nRead [setup](./setup#node) and [examples](#examples).\n\n```md\n# Literal\n```\n"
  await writeFile(
    join(root, source),
    "export default function Doc() { throw Error('runtime must be isolated') }",
  )
  await writeFile(join(root, projection), raw)
  const url = "https://docs.example/guide/usage"
  await writeFile(
    join(root, "docs.config.ts"),
    `
    import { hostedPages } from ${JSON.stringify(import.meta.resolve("@docs-sdk-dev/core/sources"))}
    export default { sources: [hostedPages({ id: "guide", pages: ${JSON.stringify([
      { id: "usage", title: "Usage", source, projection, projectionFormat: "document", url },
    ])} })] }
  `,
  )
  const snapshot = await capture(root)
  const [page] = await project(snapshot, await loadProject(root, snapshot)).compile()
  const body = page.sections[0]!.artifacts[0]!
  assert.match(body.markdown, /## Usage/)
  assert.match(body.markdown, /https:\/\/docs\.example\/guide\/setup#node/)
  assert.ok(body.markdown.includes(url + "#examples"))
  assert.ok(body.markdown.includes("# Literal"))
  const fact = page.entities?.find((entity) => entity.type === "hosted-page")
  assert.ok(fact?.provenance?.some((p) => p.source === projection && p.revision === digest(raw)))
})

test("template-optional collections compile captured direct documents and share one validated fact source across placements", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-source-session-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const { symlink } = await import("node:fs/promises")
  await mkdir(join(root, "guides/@locale=fr"), { recursive: true })
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await writeFile(
    join(root, "guides/start.md"),
    "# Start\n\n## Using the product\n\n[Example](./example.mdx)",
  )
  await writeFile(
    join(root, "guides/example.mdx"),
    "# Example\n\n<Callout>\n\nOne example.\n\n</Callout>",
  )
  await writeFile(
    join(root, "guides/@locale=fr/intro.doc.json"),
    JSON.stringify({
      kind: "document",
      schemaVersion: 2,
      title: "Introduction",
      blocks: [{ type: "markdown", blockId: "native", value: "Texte natif." }],
    }),
  )
  await writeFile(join(root, "guides/noise.json"), "{}")
  await writeFile(
    join(root, "rows.json"),
    JSON.stringify([
      { id: "a", label: "Alpha", public: true },
      { id: "b", label: "Beta", public: false },
    ]),
  )
  await writeFile(
    join(root, "docs.config.ts"),
    `
import { defineCollection, files, defineTemplate } from "@docs-sdk-dev/core/authoring"
import { defineSource } from "@docs-sdk-dev/core/sources"
const options = {"~standard": {version:1, vendor:"test", validate:value => ({value})}}
const record = {"~standard": {version:1, vendor:"test", validate:value => typeof value.label === "string" ? {value} : {issues:[{message:"A label is required",path:["label"]}]}}}
let reads = 0
const rows = defineSource({id:"items", options, record, async load(path, ctx) {
  if (++reads !== 1) throw Error("Shared source loaded twice")
  return {records:JSON.parse((await ctx.read(path)).text).map(data => ({id:data.id, data, source:path}))}
}})("rows.json")
const guide = files("guides/**/*")
const note = defineTemplate({id:"label", source:"docs.config.ts", sections:{label:({data})=>({markdown:data.label})}})
export default {sources:[rows], collections:[
  defineCollection({id:"help", from:[guide]}),
  defineCollection({id:"catalog", from:rows, where:{public:true}}),
  defineCollection({id:"entries", from:rows, template:note, where:row=>row.public}),
]}
`,
  )
  async function build() {
    const snapshot = await capture(root),
      definition = await loadProject(root, snapshot)
    return { definition, docs: await project(snapshot, definition).compile() }
  }
  const { docs, definition } = await build()
  assert.deepEqual(docs.map((page) => page.route).sort(), [
    "/entries/a/",
    "/help/example/",
    "/help/locale/fr/intro/",
    "/help/start/",
  ])
  assert.match(
    docs.find((page) => page.route === "/help/start/")!.sections[0]!.artifacts[0]!.html,
    /href="\/help\/example\/"/,
  )
  assert.ok(
    docs
      .find((page) => page.route === "/help/locale/fr/intro/")!
      .sections[0]!.artifacts[0]!.markdown.includes("Texte natif."),
  )
  assert.deepEqual(
    definition.entities?.map((row) => row.id),
    ["record:items/a", "catalog:catalog"],
  )
  assert.ok(definition.entities?.[0]?.provenance[0]?.revision)
  await writeFile(join(root, "rows.json"), '[{"id":"b","label":123}]')
  await assert.rejects(build(), {
    code: "DOCS_SOURCE_INVALID",
    location: { source: "rows.json", field: "b.label" },
  })
})

test("source enrichment joins by stable key and exact edition with field provenance", async () => {
  const { enrichSource } = await import("@docs-sdk-dev/core/sources")
  const { sourceSession } = await import("../packages/node/src/source-session.ts")
  const read = async (path: string) => ({ text: path, revision: digest(path) })
  const session = sourceSession(read, ["component.ts", "example.fr.tsx", "example.tsx"])
  let baseReads = 0
  const base = defineSource({
    sourceId: "ui",
    load: async () => {
      baseReads++
      return {
        records: await [
          { id: "button", title: "Button", data: { name: "Button" }, source: "component.ts" },
        ],
      }
    },
  })
  const extras = defineSource({
    load: () => ({
      records: [
        { id: "primary", title: "Primary", data: { componentId: "button" }, source: "example.tsx" },
        {
          id: "local",
          title: "French",
          data: { componentId: "button" },
          dimensions: { locale: "fr" },
          source: "example.fr.tsx",
        },
      ],
    }),
  })
  const join = {
    as: "example" as const,
    from: extras,
    foreignKey: (item: { componentId: string }) => item.componentId,
    required: true,
  }
  const enriched = enrichSource(base, join)
  const [record] = await session.select({ id: "preview", from: enriched })
  assert.deepEqual(record!.data, { name: "Button", example: { componentId: "button" } })
  assert.deepEqual(record!.provenance, [
    { source: "example.tsx", revision: digest("example.tsx"), symbol: "example" },
  ])
  await session.select({ id: "also", from: base })
  assert.equal(baseReads, 1)
  await assert.rejects(
    session.select({ id: "bad", from: enrichSource(base, { ...join, unmatched: "error" }) }),
    { code: "DOCS_SOURCE_CONFLICT" },
  )
  await assert.rejects(
    session.select({
      id: "bad",
      from: enrichSource(base, {
        ...join,
        from: defineSource({ load: async () => ({ records: [] }) }),
        required: true,
      }),
    }),
    { code: "DOCS_SOURCE_CONFLICT" },
  )
  await assert.rejects(
    session.select({ id: "bad", from: enrichSource(base, { ...join, as: "name" }) }),
    { code: "DOCS_SOURCE_CONFLICT" },
  )
})

test("a private standalone source projects only the selected field with verified provenance", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-source-private-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const { symlink } = await import("node:fs/promises")
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(join(root, "facts.json"), '{"public":"Earth","secret":"hidden-test-value"}')
  await writeFile(
    join(root, "docs.config.ts"),
    `
import { defineSource } from "@docs-sdk-dev/core/sources"
export default { sources: [defineSource({ id:"planets", async discover({read}) {return [{id:"earth",source:"facts.json", value:JSON.parse((await read("facts.json")).text)}]},extract(seed){return seed.value} })] }
`,
  )
  await writeFile(
    join(root, "content/pages/guide/planet.mdx"),
    '# Planet\n\n<Value ref="record:planets/earth" select="public" />',
  )
  const snapshot = await capture(root),
    definition = await loadProject(root, snapshot)
  const pages = await project(snapshot, definition).compile()
  const { index, diagnostics } = buildSemanticIndex(pages, {
    entities: definition.entities,
    digest,
  })
  assert.deepEqual(diagnostics, [])
  const output = pages[0]!.sections[0]!.artifacts[0]!
  assert.match(output.markdown, /Earth/)
  assert.ok(
    output.provenance.some(
      (p) => p.source === "facts.json" && p.revision === snapshot.files.get("facts.json")!.revision,
    ),
  )
  assert.ok(!JSON.stringify([pages, index]).includes("hidden-test-value"))
})

test("concurrent source dependency cycles reject without waiting on each other's pending result", async () => {
  const { sourceSession } = await import("../packages/node/src/source-session.ts")
  type Source = import("@docs-sdk-dev/core/sources").SourceInstance<string>
  const a: Source = defineSource({ sourceId: "a", load: (ctx) => ctx.readSource!(b) })
  const b: Source = defineSource({ sourceId: "b", load: (ctx) => ctx.readSource!(a) })
  const session = sourceSession(async () => {
    throw Error("no reads expected")
  }, [])
  await assert.rejects(session.select({ id: "cyclic", from: [a, b] }), {
    code: "DOCS_SOURCE_CYCLE",
  })
})

test("a configured discover/extract source validates its options and record schema and reads snapshot JSON", async () => {
  const { defineSource } = await import("@docs-sdk-dev/core/sources")
  const strings: import("@docs-sdk-dev/core").StandardSchemaV1<string> = {
    "~standard": {
      version: 1 as const,
      vendor: "fixture",
      validate(value: unknown) {
        return typeof value === "string"
          ? { value }
          : { issues: [{ message: "Expected a string" }] }
      },
    },
  }
  const inventory = defineSource({
    id: "inventory",
    options: strings,
    record: strings,
    async discover(path, context) {
      const input = await context.read.json(path)
      assert.ok(Array.isArray(input))
      return input.map((value: string, index) => ({ id: String(index), source: path, value }))
    },
    extract(seed) {
      return seed.value
    },
  })
  const context = (text: string) => ({
    scope: "inventory",
    read: async () => ({ text, revision: digest(text) }),
    files: ["data.json"],
    glob: () => [],
    stat: async () => undefined,
  })
  assert.equal((await inventory("data.json").load(context('["first"]'))).records[0]?.data, "first")
  await assert.rejects(async () => inventory("data.json").load(context("[false]")), {
    code: "DOCS_SOURCE_INVALID",
    location: { source: "data.json", field: "0" },
  })
  await assert.rejects(async () => inventory("data.json").load(context("oops")), {
    code: "DOCS_SOURCE_INVALID",
    location: { source: "data.json" },
  })
})

test("Include dimension pins affect only the selected branch, including in mixed Tab and Accordion panels", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-include-dimensions-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const guide = join(root, "content/pages/guide")
  const file = async (path: string, text: string) => {
    const target = join(guide, path)
    await mkdir(resolve(target, ".."), { recursive: true })
    await writeFile(target, text)
  }
  await writeFile(
    join(root, "docs.config.ts"),
    `export default { dimensions: {
      locale: { kind: "edition", values: ["en", "zh"], default: "zh" },
      framework: { kind: "edition", values: ["react", "solid"], default: "solid" },
      version: { kind: "edition", values: ["v1", "v2"], default: "v1" },
    } }`,
  )
  for (const locale of ["en", "zh"]) {
    await file(
      "@locale=" + locale + "/middle.mdx",
      '# Middle\n\n<Include ref="guide/leaf" section="body" />',
    )
    for (const framework of ["react", "solid"]) {
      for (const version of ["v1", "v2"]) {
        await file(
          "@locale=" + locale + "/@framework=" + framework + "/@version=" + version + "/leaf.md",
          "# Leaf\n\n" + locale + "-" + framework + "-" + version + " release.",
        )
      }
    }
  }
  await file("shared.md", "# Shared\n\nShared instructions.")
  const entry = "@locale=zh/@framework=react/@version=v2/start.mdx"
  const text = [
    "# Start",
    "",
    "<Tabs>",
    '<Tab title="English">',
    "",
    "Tab introductory [link](https://example.com/tab).",
    "",
    "- Tab first item",
    "- Tab second item",
    "",
    "```js",
    'console.log("tab code")',
    "```",
    "",
    "<Callout>",
    "",
    "Tab callout content.",
    "",
    "</Callout>",
    "",
    '<Include ref="guide/middle" dimensions={{ locale: "en" }} key="english" />',
    "",
    "Tab ending paragraph.",
    "",
    "</Tab>",
    "</Tabs>",
    "",
    '<Include ref="guide/leaf" section="body" key="chinese" />',
    "",
    '<Accordions type="single">',
    '<Accordion id="original" title="Original">',
    "",
    "Accordion introductory [link](https://example.com/accordion).",
    "",
    "1. Accordion first item",
    "2. Accordion second item",
    "",
    "```sh",
    "echo accordion code",
    "```",
    "",
    '<Include ref="guide/middle" dimensions={{ locale: "en" }} key="original" />',
    "",
    "<Callout>",
    "",
    "Accordion callout content.",
    "",
    "</Callout>",
    "",
    "Accordion ending paragraph.",
    "",
    "</Accordion>",
    "</Accordions>",
    "",
    '<Include ref="guide/shared" section="body" />',
  ].join("\n")
  await file(entry, text)
  await file(entry.replace("framework=react", "framework=solid"), text)
  const compile = async () => {
    const snap = await capture(root)
    return project(snap, await loadProject(root, snap)).compile()
  }
  const pages = await compile()
  for (const framework of ["react", "solid"]) {
    const page = pages.find(
      (item) => item.identity.id === "start" && item.identity.dimensions.framework === framework,
    )!
    assert.equal(page.identity.dimensions.locale, "zh")
    assert.equal(page.identity.dimensions.version, "v2")
    const body = page.sections[0]!.artifacts[0]!
    for (const output of [body.html, body.markdown]) {
      assert.match(output, new RegExp("en-" + framework + "-v2 release"))
      assert.match(output, new RegExp("zh-" + framework + "-v2 release"))
      assert.match(output, /Shared instructions/)
      assert.doesNotMatch(output, /-v1 release/)
      const tabParts = [
        "https://example.com/tab",
        "Tab first item",
        "Tab second item",
        "tab code",
        "Tab callout content.",
        "en-" + framework + "-v2 release",
        "Tab ending paragraph.",
      ]
      const accordionParts = [
        "https://example.com/accordion",
        "Accordion first item",
        "Accordion second item",
        "accordion code",
        "en-" + framework + "-v2 release",
        "Accordion callout content.",
        "Accordion ending paragraph.",
      ]
      let end = 0
      for (const part of [...tabParts, ...accordionParts]) {
        const index = output.indexOf(part, end)
        assert.ok(index >= end, "Missing or misplaced panel content: " + part + "\n" + output)
        end = index + part.length
      }
    }
    const html = body.html
    assert.match(html, /<ul>[\s\S]*Tab first item[\s\S]*<\/ul>/)
    assert.match(html, /<ol>[\s\S]*Accordion first item[\s\S]*<\/ol>/)
    assert.match(html, /<pre[\s\S]*tab code[\s\S]*<\/pre>/)
    assert.match(html, /<pre[\s\S]*accordion code[\s\S]*<\/pre>/)
    assert.match(html, /data-docs-tabs/)
    assert.match(html, /data-docs-accordions/)
  }
  await file(
    entry,
    text.replace(
      '<Include ref="guide/shared" section="body" />',
      '<Include ref="guide/shared" dimensions={{ locale: "en" }} />',
    ),
  )
  await assert.rejects(compile(), /explicitly declares locale=en/)
})
