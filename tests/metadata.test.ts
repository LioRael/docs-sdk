import assert from "node:assert/strict"
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import test from "node:test"
import type { Document } from "@docs-sdk-dev/core"
import { resolveMetadata } from "@docs-sdk-dev/core/metadata"
import { metadataHtml } from "@docs-sdk-dev/web/metadata"
import { createReader, type Manifest } from "@docs-sdk-dev/reader"
import { buildSite } from "../packages/site/src/build.ts"
import { capture } from "../packages/node/src/project.ts"
import { prepareMetadata } from "../packages/node/src/metadata-publication.ts"
import { defineMetadata, metadataDefinition } from "../packages/core/src/metadata-authoring.js"
import { serveSite } from "../packages/site/src/site-server.ts"

function edition(locale: string, version: string, title: string): Document {
  const key = `setup@${locale}-${version}`
  return {
    key,
    route: `/${locale}/${version}/setup/`,
    identity: { scope: "guide", id: "setup", dimensions: { locale, version, product: "sdk" } },
    title,
    description: "Installation instructions.",
    mode: "markdown",
    omitted: [],
    provenance: [],
    sections: [],
  }
}

test("metadata validates nested JSON-LD authored in a resource", () => {
  const declaration = defineMetadata({
    jsonLd: [{ "@type": "Organization", sameAs: ["https://example.test/project"] }],
  })
  assert.deepEqual(metadataDefinition(declaration, "content/metadata.ts"), declaration)
  const cycle: Record<string, never> = {}
  Object.assign(cycle, { cycle })
  assert.throws(
    () => metadataDefinition(defineMetadata({ jsonLd: [cycle] }), "content/metadata.ts"),
    /DOCS_METADATA_INVALID|Invalid value/,
  )
})

test("metadata resolves authored overrides and reciprocal alternatives from one public indexing policy", () => {
  const english = edition("en", "v2", "Install")
  const chinese = edition("zh-TW", "v2", "安裝指南")
  const old = edition("en", "v1", "Install (v1)")
  english.metadata = {
    description: "Page summary",
    openGraph: { image: null },
    jsonLd: [{ name: "</script><script>unsafe</script>" }],
  }
  const result = resolveMetadata({
    documents: [english, chinese, old],
    site: { name: "Docs", root: "https://docs.example/manual" },
    latestVersion: "v2",
    defaultLocale: "en",
    layers: [
      {
        source: "content/metadata.ts",
        value: {
          title: { template: "%s · Manual" },
          openGraph: { image: "https://media.example/banner.png" },
          indexing: { latestVersion: true },
        },
      },
      {
        source: "content/guide/metadata.ts",
        scope: "guide",
        context: { locale: "zh-TW", product: "sdk" },
        value: { title: { template: "%s · 文件" } },
      },
    ],
  })
  const get = (doc: Document) => result.byDocument.get(doc.key)!.metadata
  assert.equal(get(english).title, "Install · Manual")
  assert.equal(get(english).description, "Page summary")
  assert.equal(get(english).openGraph?.image, undefined)
  assert.equal(get(chinese).title, "安裝指南 · 文件")
  assert.equal(get(chinese).openGraph?.image?.url, "https://media.example/banner.png")
  assert.deepEqual(get(chinese).alternates, get(english).alternates)
  assert.equal(get(english).alternates.length, 3)
  assert.deepEqual(
    result.indexable.map(({ key }) => key),
    [english.key, chinese.key],
  )
  assert.equal(get(old).canonical, "https://docs.example/manual/en/v1/setup/")
  assert.equal(get(old).robots.index, false)
  assert.deepEqual(get(old).alternates, [])
  assert.doesNotMatch(metadataHtml(get(english)), /<script>unsafe/)
})

test("latest-version indexing is scoped to the remaining edition dimensions", () => {
  const current = edition("en", "v2", "Install")
  const previous = edition("en", "v1", "Older instructions")
  const secondProduct = edition("en", "v1", "Install the other product")
  secondProduct.key += "@other"
  secondProduct.route = "/other/en/v1/setup/"
  secondProduct.identity.dimensions.product = "other"
  const result = resolveMetadata({
    documents: [current, previous, secondProduct],
    site: { name: "Manual", root: "https://docs.example" },
    layers: [{ source: "metadata.ts", value: { indexing: { latestVersion: true } } }],
  })
  assert.deepEqual(
    result.indexable.map(({ key }) => key),
    [current.key, secondProduct.key],
  )
})

test("a canonical override cannot point crawlers to an excluded edition", () => {
  const current = edition("en", "v2", "Install")
  const previous = edition("en", "v1", "Older instructions")
  current.metadata = { canonical: previous.route }
  previous.metadata = { indexing: false }
  const result = resolveMetadata({
    documents: [current, previous],
    site: { name: "Manual", root: "https://docs.example" },
  })
  const page = result.byDocument.get(current.key)!
  assert.equal(page.metadata.canonical, "https://docs.example" + current.route)
  assert.equal(page.metadata.openGraph?.url, page.metadata.canonical)
  assert.equal(page.diagnostics[0]?.code, "DOCS_METADATA_CANONICAL")
  assert.equal(result.indexable.length, 1)
})

test("automatic OG uses the shared image on a static host that has one", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/metadata-shared-test-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"), { recursive: true })
  await copyFile("apps/web/content/og.png", join(root, "content/og.png"))
  const page = edition("en", "v2", "Install")
  page.metadata = { openGraph: { image: { generate: "documentation", mode: "auto" } } }
  const observed: string[] = []
  const output = await prepareMetadata({
    root,
    documents: [page],
    snapshot: await capture(root),
    site: { name: "Manual", root: "https://docs.example" },
    onOgCache: (_document, observation) => observed.push(observation),
  })
  const image = output.pages[page.key]?.metadata.openGraph?.image
  assert.match(image?.url ?? "", /\/resource-assets\/metadata\/images\/.+\.png$/)
  assert.equal(output.pages[page.key]?.metadata.twitter?.image?.url, image?.url)
  assert.equal(output.deferred, undefined)
  assert.deepEqual(observed, ["fallback"])
  assert.equal([...output.files.keys()].filter((path) => path.endsWith(".png")).length, 1)
  assert.ok([...output.files.keys()].every((path) => !path.includes("/og/")))
})

test("Site publishes crawlable metadata and generates only public lazy OG images", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/metadata-site-test-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  const scaffold = {
    "package.json": '{"type":"module","name":"metadata-fixture","version":"1.0.0"}',
    "docs.config.ts": `import { defineConfig } from "@docs-sdk-dev/site/config"
import { defineAccess } from "@docs-sdk-dev/core/access"
export default defineConfig({
  site: { title: "Metadata sample", url: "https://example.test/manual" },
  access: defineAccess({
    context: request => request.headers.get("authorization"),
    policies: { member: token => token === "member" }
  })
})`,
    "content/metadata.ts": `import { defineMetadata } from "@docs-sdk-dev/core"
export default defineMetadata({
  title: { template: "%s · Sample" },
  openGraph: { image: { generate: "documentation", failure: "error" } }
})`,
    "content/pages/guide/intro.md": `---
author: Public author fixture
category: Unrendered custom fixture
provenance: Reserved provenance fixture
contentRevision: Reserved revision fixture
showMetadata: [author]
actions:
  - {text: Public archive, href: /guide/archive/}
  - {text: Unpublished action, href: /guide/restricted/}
---

# Introduction

Read the introduction to this documentation.
`,
    "content/pages/guide/archive.md":
      "---\nmetadata:\n  indexing: false\n  openGraph:\n    image: null\n---\n# Archive\n\nHistorical instructions.\n",
    "content/pages/guide/restricted.md":
      "---\naccess: member\n---\n# Distinct secret page\n\nPrivate description.\n",
  }
  await Promise.all(
    Object.entries(scaffold).map(([path, bytes]) => writeFile(join(root, path), bytes)),
  )
  const engine = join(process.cwd(), "node_modules/@takumi-rs/core")
  const modules = join(root, "node_modules/@takumi-rs")
  await mkdir(modules, { recursive: true })
  const { symlink, realpath } = await import("node:fs/promises")
  await symlink(await realpath(engine), join(modules, "core"))
  await copyFile("apps/web/content/og.png", join(root, "content/pages/guide/restricted.og.png"))

  const { directory } = await buildSite(root, { ssr: true })
  const { url, close } = await serveSite(root, { port: 0, host: "127.0.0.1" })
  t.after(close)
  const request = (path: string, init?: RequestInit) => fetch(new URL("manual/" + path, url), init)
  const intro = await request("guide/intro/", { headers: { "user-agent": "Twitterbot/1.0" } })
  assert.equal(intro.status, 200)
  const html = await intro.text()
  const head = html.split("</head>")[0]!
  assert.match(head, /<title>Introduction · Sample<\/title>/)
  assert.doesNotMatch(head, /Public author fixture/)
  assert.match(html, /<dt>author<\/dt><dd>Public author fixture<\/dd>/)
  assert.doesNotMatch(html, /Unrendered custom fixture|Reserved (provenance|revision) fixture/)
  const output = (file: string) => readFile(join(root, directory, file), "utf8")
  const manifest = JSON.parse(await output("manifest.json")) as Manifest
  const reader = createReader(manifest, output)
  const page = reader.lookup({ scope: "guide", id: "intro" })!
  assert.deepEqual(page.meta, {
    author: "Public author fixture",
    category: "Unrendered custom fixture",
  })
  assert.deepEqual(page.showMetadata, ["author"])
  assert.deepEqual(page.presentation?.actions, [
    { text: "Public archive", href: "/guide/archive/" },
  ])
  for (const projection of [page.markdown, "llms-full.txt", "search.json", "metadata.json"])
    assert.doesNotMatch(
      await output(projection),
      /Public author fixture|Unrendered custom fixture|Reserved (provenance|revision) fixture/,
      projection,
    )
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/)
  assert.doesNotMatch(html, /name="robots" content="noindex/)
  const image = /property="og:image" content="https:\/\/example\.test\/manual\/([^"]+)"/.exec(
    html,
  )?.[1]
  assert.ok(image)
  const responses = await Promise.all(Array.from({ length: 4 }, () => request(image)))
  assert.deepEqual(responses.map((response) => response.headers.get("x-docs-og-cache")).sort(), [
    "generated",
    "memory",
    "memory",
    "memory",
  ])
  for (const response of responses) {
    assert.equal(response.status, 200)
    assert.equal(response.headers.get("content-type"), "image/png")
    const png = Buffer.from(await response.arrayBuffer())
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630])
  }
  const missing = await request(image.replace(/[a-f0-9]{64}/, "0".repeat(64)), {
    headers: { authorization: "member" },
  })
  assert.equal(missing.status, 404)
  const sitemap = await (await request("sitemap.xml")).text()
  assert.match(sitemap, /manual\/guide\/intro\//)
  assert.doesNotMatch(sitemap, /restricted|archive/)
  assert.match(
    await (await request("robots.txt")).text(),
    /https:\/\/example\.test\/manual\/sitemap\.xml/,
  )
  const archive = await (await request("guide/archive/")).text()
  assert.match(archive, /content="noindex"/)
  assert.doesNotMatch(archive, /property="og:image"|data-slot="docs-metadata"/)
  const denied = await request("guide/restricted/")
  assert.equal(denied.status, 404)
  assert.doesNotMatch(await denied.text(), /Distinct secret page/)
  const allowed = await request("guide/restricted/", { headers: { authorization: "member" } })
  assert.equal(allowed.status, 200)
  assert.match(allowed.headers.get("cache-control") ?? "", /private, no-store/)
  const own = await allowed.text()
  assert.match(own, /Distinct secret page/)
  assert.match(own, /noindex, nofollow, noarchive/)
  assert.doesNotMatch(own, /property="og:image"/)
  for (const file of ["manifest.json", "metadata.json", "sitemap.xml", "artifacts.json"]) {
    const content = await readFile(join(root, directory, file), "utf8")
    assert.doesNotMatch(
      content,
      /Distinct secret page|Private description|restricted\.og|Unpublished action/,
    )
  }
})

test("the static Site omits undisplayed metadata from both page and agent content", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/metadata-static-test-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await writeFile(
    join(root, "content/pages/guide/start.md"),
    `---
author: Guide maintainers
category: Hidden guide category
showMetadata: [author]
---

# Get started

Choose your settings.
`,
  )
  const { directory } = await buildSite(root)
  const html = await readFile(join(root, directory, "guide/start/index.html"), "utf8")
  assert.match(html, /<dt>author<\/dt><dd>Guide maintainers<\/dd>/)
  assert.doesNotMatch(html, /Hidden guide category/)
  const fullText = await readFile(join(root, directory, "llms-full.txt"), "utf8")
  assert.match(fullText, /Choose your settings\./)
  assert.doesNotMatch(fullText, /Guide maintainers|Hidden guide category/)
})

test("metadata field overlays retain inherited fields and diagnose stale copy", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/metadata-field-overlay-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/@locale=fr"), { recursive: true })
  const meta = join(root, "content/metadata.ts")
  const describe = (summary: string) =>
    writeFile(
      meta,
      `import { defineMetadata } from "@docs-sdk-dev/core"
export default defineMetadata({
  description: ${JSON.stringify(summary)}, openGraph: { siteName: "Documentation" },
})`,
    )
  await describe("Installation guide")
  const patch = "content/@locale=fr/metadata.data.json"
  await writeFile(
    join(root, patch),
    JSON.stringify({
      $overlay: [
        { path: ["description"], from: "Installation guide", value: "Guide d’installation" },
      ],
    }),
  )
  await writeFile(join(root, "content/@locale=fr/start.md"), "# Démarrage")
  await writeFile(join(root, "content/start.md"), "# Getting Started")
  const build = await buildSite(root)
  const manifest = JSON.parse(
    await readFile(join(root, build.directory, "manifest.json"), "utf8"),
  ) as Manifest
  const french = manifest.documents.find(({ identity }) => identity.dimensions.locale === "fr")!
  const html = await readFile(join(root, build.directory, french.route, "index.html"), "utf8")
  assert.match(html, /content="Guide d’installation"/)
  assert.match(html, /og:site_name" content="Documentation"/)
  await describe("Setup guide")
  await assert.rejects(() => buildSite(root), {
    code: "DOCS_OVERLAY_STALE",
    location: { source: patch, field: "description" },
  })
})
