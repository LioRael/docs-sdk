import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import test, { type TestContext } from "node:test"
import { createManifest, planAccessView, publicAccessView, scopedContext } from "@docs-sdk-dev/core"
import { createDirectoryNavigation } from "@docs-sdk-dev/reader"
import { createContextBridge } from "@docs-sdk-dev/web/context-bridge"
import { capture, loadProject, project } from "../packages/node/src/project.ts"
import { workbenchSource } from "../packages/node/src/workbench.ts"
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
    `
    import { defineConfig } from "@docs-sdk-dev/site/config"
    import { defineTemplate } from "@docs-sdk-dev/core"
    const template = defineTemplate({ id: "guide", source: "docs.config.ts", sections: [] })
    export default defineConfig({ collections: [{
      id: "generated",
      scope: "guide",
      template,
      load: () => [{ id: "example", title: "Example", data: {} }],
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
    `
    import { defineAccess, defineTemplate } from "@docs-sdk-dev/core"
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
        load: () => [{ id: "summary", title: "Summary", data: {} }],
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

test("folder metadata modules are literal declarations", async (t) => {
  const { write, load } = await fixture(t)
  await write("content/guides/start.md", "# Start")
  await write("content/guides/_meta.ts", 'export default defineMeta({ title: String("Run code") })')
  await assert.rejects(load(), {
    code: "DOCS_PAGE_INVALID",
    message: /Expected a literal metadata value/,
  })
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
