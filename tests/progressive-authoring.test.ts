import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import test, { type TestContext } from "node:test"
import {
  createManifest,
  planAccessView,
  publicAccessView,
  dimensionContext,
  scopedContext,
} from "@docs-sdk-dev/core"
import { createDimensionRegistry, createDirectoryNavigation } from "@docs-sdk-dev/reader"
import { createContextBridge, createContextSnapshot } from "@docs-sdk-dev/web/context-bridge"
import { capture, loadProject, project } from "../packages/node/src/project.ts"
import {
  inlineWorkbenchSource,
  previewWorkbench,
  workbenchSource,
} from "../packages/node/src/workbench.ts"
import { inspectBlocks } from "../packages/cli/src/block-edit.ts"
import { previewMdx } from "../packages/cli/src/mdx-preview.ts"
import { previewNavigation } from "../packages/cli/src/navigation-edit.ts"

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-progressive-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const write = async (path: string, text: string) => {
    const target = join(root, path)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, text)
  }
  const load = async () => {
    const snapshot = await capture(root)
    return project(snapshot, await loadProject(root, snapshot))
  }
  return { root, write, load }
}

test("a headingless file and a new editor buffer work in a configless project", async (t) => {
  const { write, load } = await fixture(t)
  await write("content/index.md", "# Hello\n\n## About\n\nWe can start here.")
  await write("content/quick-start.md", "Install the dependency and start writing.")
  await write("content/templates/README.md", "# Resource documentation")
  await write("content/guide/_helpers/notes.md", "# Private helper")
  const model = await load()
  const docs = await model.compile()
  assert.deepEqual(
    docs.map(({ title, route }) => [title, route]),
    [
      ["Hello", "/"],
      ["Quick Start", "/quick-start/"],
    ],
  )
  assert.match(docs[0]!.sections[0]!.artifacts[0]!.html, /id="about"/)
  assert.equal(
    (await model.draft("content/guide/fresh.md", "# Fresh")).document.route,
    "/guide/fresh/",
  )
})

test("typed metadata orders generated and mixed-root authored pages", async (t) => {
  const { write, load } = await fixture(t)
  await write("package.json", '{"type":"module"}')
  await write("content/guide/intro.md", "# Start")
  await write("content/guide/beta.md", "# Beta")
  await write("content/pages/guide/alpha.md", "# Alpha")
  await write("content/pages/guide/faq.md", "# FAQ")
  await write("content/pages/guide/hidden.md", "---\nnavigation: { hidden: true }\n---\n# Hidden")
  await write(
    "content/guide/_meta.ts",
    `
    import { defineMeta, nav as automatic } from "@docs-sdk-dev/site/config"
    export default defineMeta({ pages: ["intro", automatic.auto({ sort: "title" }), "faq"] })
  `,
  )
  await write(
    "docs.config.ts",
    `import { inlineSource } from "@docs-sdk-dev/core/sources";

    import { defineConfig } from "@docs-sdk-dev/site/config"
    import { defineTemplate } from "@docs-sdk-dev/core/authoring"
    const template = defineTemplate({ id: "guide", source: "docs.config.ts", sections: [] })
    export default defineConfig({ collections: [{
      id: "generated",
      scope: "guide",
      template,
      from: inlineSource(() => [{ id: "example", title: "Example", data: {} }]),
    }] })
  `,
  )
  const docs = await (await load()).compile()
  const manifest = createManifest(docs, "revision")
  const navigation = createDirectoryNavigation(manifest.documents).for(docs[0]!)
  assert.deepEqual(
    navigation.groups[0]!.items.map((item) => item.title),
    ["Start", "Alpha", "Beta", "Example", "FAQ"],
  )
  assert.ok(manifest.documents.some((document) => document.navigationHidden))

  await write("content/pages/guide/_meta.json", '{"title":"Competing metadata"}')
  await assert.rejects(load(), {
    code: "DOCS_PAGE_INVALID",
    message: /Conflicting folder metadata/,
  })
})

test("defaults merge, clear, and retain their file provenance with cumulative authorization", async (t) => {
  const { write, load } = await fixture(t)
  await write(
    "content/_meta.json",
    JSON.stringify({
      defaults: { layout: "full", dimensions: { version: "v1", locale: "en" }, access: "member" },
    }),
  )
  await write(
    "content/guides/_meta.json",
    JSON.stringify({
      defaults: { dimensions: { version: null }, access: "staff" },
    }),
  )
  await write("content/guides/@locale=fr/start.md", "---\nlayout: null\n---\n# Démarrer")
  const model = await load()
  const [page] = model.pages
  assert.deepEqual(page!.dimensions, { locale: "fr" })
  assert.deepEqual(page!.inheritedAccess, ["member", "staff"])
  assert.equal(page!.meta?.layout, undefined)
  assert.deepEqual(
    page!.defaultOrigins?.filter((item) => item.field === "layout"),
    [
      { field: "layout", source: "content/_meta.json", action: "set" },
      { field: "layout", source: "content/guides/@locale=fr/start.md", action: "clear" },
    ],
  )

  await write("content/guides/_meta.json", '{"defaults":{"access":null}}')
  await assert.rejects(load(), { code: "DOCS_ACCESS_INVALID" })
})

test("folder context cannot introduce grants, change a parent lock or replace a host grant lock", async (t) => {
  const { write, load } = await fixture(t)
  await write(
    "content/_meta.json",
    '{"defaults":{"context":{"values":{"channel":"public"},"locked":["channel"]}}}',
  )
  await write("content/deep/start.md", "# Start")
  const [page] = (await load()).pages
  const bridge = scopedContext(
    {
      keys: [{ id: "channel", default: "local", values: ["local", "public", "preview"] }],
      grants: {
        Tabs: {
          read: ["channel"],
          write: ["channel"],
          scope: { values: { channel: "local" }, locked: ["channel"] },
        },
        Other: { read: [], write: [] },
      },
    },
    page!.contextScope,
  )
  assert.equal(bridge!.keys[0]!.writable, false)
  assert.deepEqual(bridge!.grants.Tabs, {
    read: ["channel"],
    write: [],
    scope: { values: { channel: "local" }, locked: ["channel"] },
  })
  assert.deepEqual(bridge!.grants.Other, { read: [], write: [] })
  const browser = createContextBridge(bridge!, {
    values: { channel: "preview" },
    signal: new AbortController().signal,
  })
  assert.equal(browser.root.get("channel"), "public")
  assert.equal(browser.bridge("Tabs", { values: { channel: "preview" } })?.get("channel"), "local")
  assert.throws(() => browser.bridge("Other")?.get("channel"), /Context unauthorized/)

  await write(
    "content/deep/_meta.json",
    '{"defaults":{"context":{"values":{"channel":"preview"}}}}',
  )
  await assert.rejects(load(), {
    code: "DOCS_PAGE_INVALID",
    message: /cannot override or clear the locked context key/,
  })
})

test("a bound Context key uses the registered Dimension and validates portable writes before commit", async () => {
  const scope = "guides"
  const identity = { scope, id: "start", dimensions: { version: "v2" } }
  const registry = createDimensionRegistry(
    [],
    [
      {
        owner: { kind: "scope", scope },
        definitions: {
          runtime: {
            kind: "preference",
            contextKey: "engine",
            values: ["node", "bun"],
            default: "node",
          },
        },
        source: "docs.config.ts",
      },
    ],
    { order: ["version"], axes: {}, profiles: { supported: { version: "v2", runtime: "node" } } },
  )
  const contract = dimensionContext(
    registry.definitions(identity),
    {
      keys: [{ id: "engine", default: "old", values: ["old"] }],
      grants: { Tabs: { read: ["engine"], write: ["engine"] } },
    },
    { identity, policy: registry.policyFor(identity) },
  )!
  assert.equal(contract.dimensionBindings?.engine, registry.definitions(identity)[0]?.id)
  const commits: string[] = []
  const browser = createContextBridge(contract, {
    signal: new AbortController().signal,
    onSelect: (key) => commits.push(key),
  })
  assert.equal(browser.root.get("engine"), "node")
  assert.throws(() => browser.bridge("Tabs")!.set("engine", "bun"), {
    code: "DOCS_CONTEXT_UNAVAILABLE",
  })
  assert.equal(browser.root.get("engine"), "node")
  assert.deepEqual(commits, [])
  const snapshot = await createContextSnapshot(contract, {
    url: new URL("https://docs.test/?ctx.runtime=node"),
  })
  assert.deepEqual(snapshot.requested, { engine: "node" })
})

test("generated documents and authored pages use the same folder authorization", async (t) => {
  const { root, write } = await fixture(t)
  await write("package.json", '{"type":"module"}')
  await write(
    "content/internal/_meta.json",
    '{"defaults":{"access":"member","layout":"full","metadataSchema":"handbook","template":"generated"}}',
  )
  await write("content/internal/handbook.md", "# Handbook")
  await write(
    "content/internal/supplement.md",
    "---\ntemplate: null\nlayout: null\n---\n# Supplement\n\nOriginal text.",
  )
  await write("content/index.md", "# Introduction")
  await write(
    "docs.config.ts",
    `import { inlineSource } from "@docs-sdk-dev/core/sources";

    import { defineAccess } from "@docs-sdk-dev/core"
    import { defineTemplate } from "@docs-sdk-dev/core/authoring"
    import { defineConfig } from "@docs-sdk-dev/site/config"
    const template = defineTemplate({
      id: "generated",
      source: "docs.config.ts",
      sections: [{ id: "shared", build: () => ({ markdown: "Shared handbook text." }) }],
    })
    export default defineConfig({
      templates: [template],
      metadataSchemas: {
        handbook: {
          "~standard": {
            version: 1, vendor: "test",
            validate: (fields) => fields.layout === "full" || fields.layout === undefined ?
              { value: { ...fields, class: "handbook" } } : { issues: [{ message: "Invalid inherited layout" }] },
          },
        },
      },
      access: defineAccess({ context: () => ({}), policies: { member: () => false } }),
      collections: [{
        id: "generated",
        scope: "internal",
        template,
        from: inlineSource(() => [{ id: "summary", title: "Summary", data: {} }]),
      }],
    })
  `,
  )
  const snapshot = await capture(root)
  const definition = await loadProject(root, snapshot)
  const documents = await project(snapshot, definition).compile()
  assert.deepEqual(
    documents
      .filter((document) => document.identity.scope === "internal")
      .map((document) => [
        document.identity.id,
        document.access,
        document.meta,
        document.presentation,
        document.sections[0]?.artifacts[0]?.markdown,
      ]),
    [
      ["handbook", ["member"], { class: "handbook" }, { layout: "full" }, "Shared handbook text."],
      ["supplement", ["member"], { class: "handbook" }, undefined, "Original text."],
      ["summary", ["member"], { class: "handbook" }, { layout: "full" }, "Shared handbook text."],
    ],
  )
  const plan = planAccessView(documents, { access: definition.access })!
  assert.deepEqual(
    publicAccessView(plan, documents).documents.map(({ title }) => title),
    ["Introduction"],
  )
})

test("directory and document templates use the nearest implicit declaration", async (t) => {
  const { write, load } = await fixture(t)
  await write(
    "content/guide/template.json",
    '{"id":"guide-default","sections":[{"id":"notice","markdown":"Directory notice"}]}',
  )
  await write(
    "content/guide/intro.template.json",
    '{"id":"intro-template","sections":[{"id":"notice","markdown":"Companion notice"}]}',
  )
  await write("content/guide/intro.md", "# Intro\n\nPage body.")
  await write("content/guide/another.md", "# Another\n\nAnother body.")
  await write(
    "content/guide/standalone.md",
    "---\ntemplate: null\n---\n# Standalone\n\nIndependent body.",
  )
  const documents = await (await load()).compile()
  assert.equal(
    documents.find(({ identity }) => identity.id === "intro")?.template?.id,
    "intro-template",
  )
  assert.equal(
    documents.find(({ identity }) => identity.id === "another")?.template?.id,
    "guide-default",
  )
  assert.equal(documents.find(({ identity }) => identity.id === "standalone")?.template, undefined)
})

test("trusted projects compose folder metadata with captured TypeScript imports", async (t) => {
  const { root, write } = await fixture(t)
  await write("package.json", '{"type":"module"}')
  await write("docs.config.ts", "export default {}")
  await write(
    "content/guide/_shared.ts",
    'export const guide = { title: "Imported guide", defaults: { layout: "full" } }',
  )
  await write(
    "content/guide/_meta.ts",
    'import { guide } from "./_shared"; export default { ...guide }',
  )
  await write("content/guide/start.md", "# Start\n\nGuide body.")
  const snapshot = await capture(root)
  const configuration = await loadProject(root, snapshot)
  const model = project(snapshot, configuration)
  const [document] = await model.compile()
  assert.equal(document?.presentation?.layout, "full")
})

test("folder metadata modules are literal declarations", async (t) => {
  const { write, load } = await fixture(t)
  await write("content/guides/start.md", "# Start")
  await write("content/guides/_meta.ts", 'export default defineMeta({ title: String("Run code") })')
  await assert.rejects(load(), {
    code: "DOCS_PAGE_INVALID",
    message: /Expected a literal metadata value/,
  })
})

test("folder metadata reads TypeScript declarations without evaluation or parser recovery", async (t) => {
  const { write, load } = await fixture(t)
  await write("content/guides/start.md", "# Start")
  const path = "content/guides/_meta.ts"
  await write(
    path,
    [
      'import type { Missing } from "package-that-does-not-exist"',
      'import { defineMeta as metadata, nav as navigation } from "@docs-sdk-dev/site/config"',
      "type Folder = { title: string }",
      'export default metadata({ title: "Guides", pages: [navigation.auto()] } as const satisfies Folder)',
    ].join("\n"),
  )
  await load()
  for (const invalid of [
    'export default { title: "Guides"',
    'export default { title: "Guides", title: "Duplicate" }',
    'export default { ["title"]: "Computed" }',
    'export default { pages: [, "start"] }',
    "export default { pages: [nav?.auto()] }",
  ]) {
    await write(path, invalid)
    await assert.rejects(load(), { code: "DOCS_PAGE_INVALID" })
  }
})

test("published Markdown opens in the workbench and inline editor without reloading project code, but only at the pinned revision", async (t) => {
  const { root, write } = await fixture(t)
  const file = "content/guide/start.md"
  const original = "# Start\n\nOne paragraph.\n"
  await write(file, original)
  const { revision } = await workbenchSource(root, file)
  await write("docs.config.ts", 'throw new Error("Project is being edited")')
  const open = () => inlineWorkbenchSource(root, file, "Start", revision)
  const editor = () => workbenchSource(root, file, revision)
  assert.equal((await editor()).source, original)
  await assert.rejects(workbenchSource(root, file, "unverified"), /Project is being edited/)
  const source = await open()
  assert.equal(source.source, original)
  assert.equal(source.prose[0]?.value, "One paragraph.")
  const candidate = original.replace("One", "Another")
  await assert.rejects(
    previewWorkbench(root, { file, expected: revision, candidate }),
    /Project is being edited/,
  )
  await write(file, candidate)
  await assert.rejects(open(), /Project is being edited/)
  await assert.rejects(editor(), /Project is being edited/)
  await write("docs.config.ts", "export default {}")
  const current = await open()
  const latest = await editor()
  assert.equal(latest.source, candidate)
  assert.equal(latest.revision, current.revision)
  assert.notEqual(current.revision, revision)
  assert.equal(current.source, candidate)
})

test("existing editing operations recognize the flat content convention", async (t) => {
  const { root, write } = await fixture(t)
  const markdown = "content/guide/start.md"
  const mdx = "content/pages/guide/recover.mdx"
  const metadata = "content/guide/_meta.json"
  await write(markdown, "---\ndescription: Hello\n---\n# Start\n\nOnly this block is editable.")
  await write(mdx, '# Recover\n\n<Callout type="info">\n\nRestore from a backup.\n\n</Callout>')
  await write(metadata, '{"pages":["start","recover"]}')
  assert.equal((await workbenchSource(root, markdown)).file, markdown)
  const blocks = await inspectBlocks(root, { file: markdown })
  assert.equal(blocks.total, 2)
  assert.equal(blocks.blocks[0]?.start, "---\ndescription: Hello\n---\n".length)
  const flatMdx = "content/guide/verify.mdx"
  await write(flatMdx, '# Verify\n\n<Callout type="info">\n\nReview the result.\n\n</Callout>')
  assert.equal((await previewMdx(root, { file: flatMdx })).preview.title, "Verify")
  assert.deepEqual(
    (await previewNavigation(root, { file: metadata, pages: ["recover", "start"] })).after,
    [mdx, markdown, flatMdx],
  )
})
