import { inlineSource } from "@docs-sdk-dev/core/sources"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import test from "node:test"
import { createHash } from "node:crypto"
import { buildSemanticIndex, createCompiler, readPage, resolveMetadata } from "@docs-sdk-dev/core"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import { createSemanticReader } from "@docs-sdk-dev/reader"
import { discoverProjectResources } from "@docs-sdk-dev/core/resources"
import {
  planPublicationAccess,
  publicPublicationAccess,
} from "../packages/node/src/access-publication.ts"
import {
  metadataAssetFilter,
  metadataImageLayers,
  readMetadataAsset,
} from "../packages/node/src/metadata-inputs.ts"
import { capture, loadProject, project } from "../packages/node/src/project.ts"
import { prepareMetadata } from "../packages/node/src/metadata-publication.ts"

test("SEO declarations follow project discovery and coexist with application frontmatter", () => {
  assert.deepEqual(
    discoverProjectResources([
      "content/og.png",
      "content/metadata.ts",
      "content/pages/guide/intro.og.png",
      "content/pages/guide/intro.metadata.ts",
      "content/pages/guide/@locale=fr/metadata.ts",
      "content/resources/cards/brand.og-template.ts",
      "content/resources/cards/native.og-renderer.ts",
      "content/_fixtures/config.metadata.ts",
    ]).map(({ kind, id }) => [kind, id]),
    [
      ["metadata", ""],
      ["metadata", "guide/@locale=fr"],
      ["metadata", "guide/intro"],
      ["og-template", "resources/cards/brand"],
      ["og-renderer", "resources/cards/native"],
    ],
  )
  const document = readPage(
    "guide/intro.md",
    "---\nproductCode: docs\nopenGraph:\n  image: ./cover.png\nmetadata:\n  indexing: false\n---\n# A title",
    "content/pages/guide/intro.md",
  )
  assert.deepEqual(document.meta, { productCode: "docs" })
  assert.deepEqual(document.metadata, { openGraph: { image: "./cover.png" }, indexing: false })
  assert.throws(
    () => readPage("guide/intro.md", "---\nshowMetadata: [provenance]\n---\n# Title", "intro.md"),
    {
      code: "DOCS_METADATA_INVALID",
      location: { source: "intro.md", field: "showMetadata", line: 2 },
    },
  )
  assert.throws(
    () =>
      readPage(
        "guide/intro.md",
        "---\nopenGraph:\n  image: {width: -1}\n---\n# A title",
        "intro.md",
      ),
    {
      code: "DOCS_METADATA_INVALID",
      location: { source: "intro.md", field: "openGraph", line: 3 },
    },
  )
})

test("companion access requirements accumulate with document access and preserve section ownership", () => {
  const companion = {
    source: "content/pages/guide/start.meta.json",
    fields: { access: "staff", sectionAccess: { internal: "writer" } },
  }
  const source = "content/pages/guide/start.md"
  const document = readPage(
    "guide/start.md",
    "---\naccess: member\nsectionAccess: { appendix: member }\n---\n# Start",
    source,
    undefined,
    undefined,
    undefined,
    companion,
  )
  assert.deepEqual(document.inheritedAccess, ["staff"])
  assert.equal(document.access, "member")
  assert.deepEqual(document.sectionAccess, { internal: "writer", appendix: "member" })
  assert.throws(
    () =>
      readPage(
        "guide/start.md",
        "---\nsectionAccess: { internal: member }\n---\n# Start",
        source,
        undefined,
        undefined,
        undefined,
        companion,
      ),
    { location: { source, field: "sectionAccess.internal" } },
  )
})

test("metadata is unified across page formats, view generation and installed extension activation", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-metadata-authoring-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const put = async (path: string, data: string) => {
    const file = join(root, path)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, data)
  }
  await mkdir(join(root, "node_modules"))
  await symlink(
    resolve("node_modules/@docs-sdk-dev"),
    join(root, "node_modules/@docs-sdk-dev"),
    "dir",
  )
  await put("package.json", '{"type":"module"}')
  await put("node_modules/preview-tools/package.json", '{"type":"module","exports":"./index.js"}')
  await put(
    "node_modules/preview-tools/index.js",
    `
    export default {
      id: "preview-tools",
      version: "1.0.0",
      metadata: [{ kind: "metadata", value: { openGraph: { siteName: "Extension name" } } }],
      ogRenderers: [{ id: "custom", render() { return new Uint8Array() } }],
    }
  `,
  )
  await put("content/extensions/preview.extension.ts", 'export { default } from "preview-tools"')
  await put(
    "content/metadata.ts",
    `
    import { defineMetadata } from "@docs-sdk-dev/core/authoring"
    export default defineMetadata({ openGraph: { image: "auto" } })
  `,
  )
  await put(
    "content/pages/guide/@locale=fr/metadata.ts",
    `
    import { defineMetadata } from "@docs-sdk-dev/core/authoring"
    export default defineMetadata({ title: { template: "%s · Français" } })
  `,
  )
  await put(
    "content/pages/guide/entry.metadata.ts",
    `
    import { defineMetadata } from "@docs-sdk-dev/core/authoring"
    export default defineMetadata({ twitter: { title: "Entry card" } })
  `,
  )
  await put("content/branding/title.ts", 'export const title = "Brand"')
  await put(
    "content/branding/brand.og-template.ts",
    `
    import { defineOgTemplate } from "@docs-sdk-dev/core/authoring"
    import { title } from "./title.js"
    export default defineOgTemplate({ id: "brand", render: () => ({ type: "text", text: title }) })
  `,
  )
  await put("content/pages/guide/entry.md", "---\nid: renamed\nscope: other\n---\n# Markdown")
  await put(
    "content/pages/guide/semantic.mdx",
    "---\nmetadata: {title: Semantic card}\n---\n# Semantic",
  )
  await put(
    "content/pages/guide/json.doc.json",
    JSON.stringify({
      kind: "document",
      schemaVersion: 2,
      title: "JSON",
      metadata: { title: "JSON card" },
      blocks: [],
    }),
  )
  await put(
    "content/pages/guide/portable.ts",
    `
    export const meta = { title: "Portable" }
    export const metadata = { title: "Portable card" }
    export default { markdown: "Portable page." }
  `,
  )
  await put(
    "content/pages/guide/native.tsx",
    `
    export const meta = { title: "Native" }
    export const metadata = { title: "Native card" }
    export const projection = { markdown: "Native page." }
    export default function Native() { return <p>Native page.</p> }
  `,
  )
  await put(
    "content/pages/views/generated.page.ts",
    `
    export const meta = { id: "generated", title: "Generated", audience: "maintainers", provenance: "bad-field", showMetadata: ["audience"] }
    export const metadata = { title: "Generated card" }
    export default { markdown: "Generated page." }
  `,
  )
  const snapshot = await capture(root)
  const definition = await loadProject(root, snapshot)
  assert.equal(definition.registry?.ordered[0]?.id, "preview-tools")
  assert.equal(definition.ogRenderers?.[0]?.id, "custom")
  const revision = definition.ogTemplates?.[0]?.revision
  assert.ok(revision)
  assert.ok(
    definition.metadataLayers?.some(
      ({ scope, context }) => scope === "guide" && context?.locale === "fr",
    ),
  )
  assert.ok(definition.metadataLayers?.some(({ document }) => document === "guide/entry"))
  const documents = await project(snapshot, definition).compile()
  assert.deepEqual(documents.map(({ title, metadata }) => [title, metadata?.title]).sort(), [
    ["Generated", "Generated card"],
    ["JSON", "JSON card"],
    ["Markdown", undefined],
    ["Native", "Native card"],
    ["Portable", "Portable card"],
    ["Semantic", "Semantic card"],
  ])
  const view = documents.find(({ identity }) => identity.id === "generated")!
  assert.deepEqual(view.meta, { audience: "maintainers" })
  assert.deepEqual(view.showMetadata, ["audience"])
  const entry = documents.find(({ identity }) => identity.id === "renamed")!
  const published = resolveMetadata({
    site: { name: "Docs" },
    documents,
    layers: definition.metadataLayers,
  }).byDocument.get(entry.key)!
  assert.equal(published.metadata.twitter?.title, "Entry card")
  const conflict = resolveMetadata({
    site: { name: "Docs" },
    documents: [entry],
    layers: [
      { source: "first.metadata.ts", value: { twitter: { title: "First" } } },
      { source: "second.metadata.ts", value: { twitter: { title: "Second" } } },
    ],
  }).byDocument.get(entry.key)!
  assert.equal(conflict.metadata.twitter?.title, "Second")
  assert.equal(conflict.diagnostics[0]?.code, "DOCS_METADATA_CONFLICT")
  const diagnostics = await prepareMetadata({
    documents: [entry],
    site: { name: "Docs" },
    definition: {
      ...definition,
      metadataLayers: [
        {
          source: "read-only.metadata.ts",
          value: { openGraph: { image: { generate: "missing", failure: "error" } } },
        },
      ],
    },
    checkOnly: true,
  })
  assert.equal(diagnostics.pages[entry.key]?.diagnostics?.[0]?.code, "DOCS_OG_TEMPLATE")
  assert.equal(diagnostics.files.size, 0)
  await put("content/pages/guide/entry.md", "# Edited Markdown")
  const unchanged = await loadProject(root, await capture(root))
  assert.equal(unchanged.ogTemplates?.[0]?.revision, revision)
  await put("content/branding/title.ts", 'export const title = "New brand"')
  const changed = await loadProject(root, await capture(root))
  assert.notEqual(changed.ogTemplates?.[0]?.revision, revision)
})

test("templates and semantic queries consume JSON custom fields without publishing assembly metadata", async () => {
  const digest = (text: string) => createHash("sha256").update(text).digest("hex")
  const compiler = createCompiler(async () => ({ text: "", revision: digest("") }))
  const template = defineTemplate({
    id: "review",
    source: "content/review.template.ts",
    sections: [
      {
        id: "audience",
        build({ meta }) {
          assert.deepEqual(meta, { author: "Docs team", audience: "Maintainers" })
          const audience = typeof meta?.audience === "string" ? meta.audience : "All readers"
          return { markdown: `Audience: ${audience}` }
        },
      },
    ],
  })
  const entry = {
    id: "start",
    title: "Start",
    data: {},
    meta: { author: "Docs team", audience: "Maintainers", fingerprint: "internal", layout: "full" },
  }
  const collection = { id: "guide", scope: "guide", template, from: inlineSource(() => [entry]) }
  const options = { definitionRevision: digest(template.source) }
  const documents = await compiler.collection(collection, [entry], options)
  const [page] = documents
  assert.deepEqual(page?.presentation, { layout: "full" })
  assert.equal(page?.sections[0]?.artifacts[0]?.markdown.trim(), "Audience: Maintainers")
  const { index } = buildSemanticIndex(documents, { digest })
  const fact = createSemanticReader(index).resolve("document:guide/start", {})
  assert.equal(fact.status, "exact")
  if (fact.status === "exact")
    assert.deepEqual((fact.value.data as { meta: unknown }).meta, {
      author: entry.meta.author,
      audience: entry.meta.audience,
    })
  await assert.rejects(
    compiler.collection(collection, [{ ...entry, meta: { author: Infinity } }], options),
    { code: "DOCS_METADATA_INVALID" },
  )
})

test("anonymous metadata cannot enumerate private sidecars or publish an authored private public-dir image", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-metadata-access-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const put = async (path: string, data: string) => {
    const file = join(root, path)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, data)
  }
  await mkdir(join(root, "node_modules"))
  await symlink(
    resolve("node_modules/@docs-sdk-dev"),
    join(root, "node_modules/@docs-sdk-dev"),
    "dir",
  )
  await put("package.json", '{"type":"module"}')
  await put(
    "docs.config.ts",
    `
    import { defineAccess } from "@docs-sdk-dev/core"
    export default { access: defineAccess({ context: () => null, policies: { members: () => false } }) }
  `,
  )
  await put("content/og.png", "site image")
  await put("content/pages/guide/open.md", "# Open")
  await put("content/pages/guide/open.og.png", "open image")
  await put(
    "content/pages/guide/hidden.md",
    "---\naccess: members\nopenGraph: {image: /restricted.png}\ntwitter: {image: ./other-cover.png}\n---\n# Hidden",
  )
  await put("content/pages/guide/hidden.og.png", "restricted sidecar")
  await put("content/pages/guide/other-cover.png", "restricted custom image")
  await put("public/restricted.png", "restricted public dir image")
  await put("public/alias.png", "restricted custom image")
  const snapshot = await capture(root)
  const definition = await loadProject(root, snapshot)
  const documents = await project(snapshot, definition).compile()
  const plan = planPublicationAccess(definition, documents, snapshot)!
  const view = publicPublicationAccess(plan, documents)
  const allowed = metadataAssetFilter(plan, view, snapshot)
  assert.deepEqual(
    metadataImageLayers(snapshot, view.documents, allowed).map(({ source }) => source),
    ["content/og.png", "content/pages/guide/open.og.png"],
  )
  assert.equal(allowed("content/pages/guide/hidden.og.png"), false)
  assert.equal(allowed("content/pages/guide/other-cover.png"), false)
  assert.equal(allowed("public/restricted.png"), false)
  assert.equal(allowed("public/alias.png"), false)
  assert.equal(readMetadataAsset(snapshot, "docs.config.ts"), undefined)
})
