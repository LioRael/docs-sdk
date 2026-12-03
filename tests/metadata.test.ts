import assert from "node:assert/strict"
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import test from "node:test"
import type { Document } from "@docs-sdk-dev/core"
import { resolveMetadata } from "@docs-sdk-dev/core/metadata"
import { metadataHtml } from "@docs-sdk-dev/web/metadata"
import { buildSite } from "../packages/site/src/build.ts"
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
  openGraph: { image: { generate: "documentation", mode: "dynamic", failure: "error" } }
})`,
    "content/pages/guide/intro.md":
      "# Introduction\n\nRead the introduction to this documentation.\n",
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
  assert.match(html.split("</head>")[0]!, /<title>Introduction · Sample<\/title>/)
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
  assert.doesNotMatch(archive, /property="og:image"/)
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
    assert.doesNotMatch(content, /Distinct secret page|Private description|restricted\.og/)
  }
})
