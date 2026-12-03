import test from "node:test"
import assert from "node:assert/strict"
import { DocsError, type Document } from "@docs-sdk-dev/core"
import { siteEditUrl, siteImage, siteTitle, sitemap } from "../packages/cli/src/web.ts"
import { editSource } from "@docs-sdk-dev/core/reader"

const doc = (route: string, dimensions: Record<string, string> = {}, id = route) =>
  ({ route, key: route, identity: { scope: "s", id, dimensions } }) as Document

test("credential-bearing URLs are rejected before crawler metadata is published", () => {
  assert.throws(() => sitemap("https://token:secret@docs.example.com/", [doc("/")]), {
    code: "DOCS_SITE_INVALID",
  })
})

test("the sitemap lists each route once under the site URL, with no timestamps", () => {
  const xml = sitemap("https://docs.example.com/", [
    doc("/guide/a/"),
    doc("/guide/b/"),
    doc("/guide/a/"),
  ])
  assert.equal(
    xml,
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      "  <url><loc>https://docs.example.com/guide/a/</loc></url>",
      "  <url><loc>https://docs.example.com/guide/b/</loc></url>",
      "</urlset>",
      "",
    ].join("\n"),
  )
  assert.equal(
    sitemap("https://docs.example.com", [doc("/x/")]),
    sitemap("https://docs.example.com/", [doc("/x/")]),
  )
})

test("an invalid site URL fails clearly", () => {
  for (const url of [
    "docs.example.com",
    "ftp://docs.example.com",
    "https://docs.example.com/?a=1",
    "https://docs.example.com/#top",
  ])
    assert.throws(
      () => sitemap(url, []),
      (error: unknown) => error instanceof DocsError && error.code === "DOCS_SITE_INVALID",
      url,
    )
  assert.match(
    sitemap("https://acme.github.io/docs/", [doc("/guide/a/")]),
    /https:\/\/acme.github.io\/docs\/guide\/a\//,
  )
})

test("locale editions of a page list each other as hreflang alternates; other dimensions stay apart", () => {
  const xml = sitemap("https://docs.example.com", [
    doc("/d/en/v1/", { locale: "en", version: "v1" }, "d"),
    doc("/d/fr/v1/", { locale: "fr", version: "v1" }, "d"),
    doc("/d/en/v2/", { locale: "en", version: "v2" }, "d"),
    doc("/g/", {}, "g"),
  ])
  const alternates =
    '<xhtml:link rel="alternate" hreflang="en" href="https://docs.example.com/d/en/v1/"/>' +
    '<xhtml:link rel="alternate" hreflang="fr" href="https://docs.example.com/d/fr/v1/"/>'
  assert.equal(
    xml,
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
      `  <url><loc>https://docs.example.com/d/en/v1/</loc>${alternates}</url>`,
      `  <url><loc>https://docs.example.com/d/fr/v1/</loc>${alternates}</url>`,
      "  <url><loc>https://docs.example.com/d/en/v2/</loc></url>",
      "  <url><loc>https://docs.example.com/g/</loc></url>",
      "</urlset>",
      "",
    ].join("\n"),
    "v2 has only English, so it has no alternates",
  )
})

test("custom-host edition values with identical display labels keep separate locale links", () => {
  const rows = [
    doc("/reader/en/", { platform: "web · beta", locale: "en", version: "v2" }, "manual"),
    doc("/reader/fr/", { version: "v2", locale: "fr", platform: "web · beta" }, "manual"),
    doc("/preview/de/", { platform: "web", version: "beta · v2", locale: "de" }, "manual"),
  ]
  const xml = sitemap("https://example.com", rows)
  const french = '<xhtml:link rel="alternate" hreflang="fr" href="https://example.com/reader/fr/"/>'
  assert.equal(xml.split(french).length - 1, 2)
  assert.ok(!xml.includes('hreflang="de"'))
  assert.ok(xml.includes("<url><loc>https://example.com/preview/de/</loc></url>"))
})

test("llms.txt groups pages by scope with editions and descriptions, and keeps link text safe", async () => {
  const { llmsText } = await import("@docs-sdk-dev/core")
  const entry = (
    scope: string,
    id: string,
    title: string,
    dimensions: Record<string, string> = {},
    description?: string,
  ) => ({
    identity: { scope, id, dimensions },
    title,
    markdown: `content/${scope}/${id}/index.md`,
    ...(description ? { description } : {}),
  })
  assert.equal(
    llmsText(
      {
        documents: [
          entry("guide", "a", "Start [here]", {}, "Install and run.\nQuickly."),
          entry("components/ui", "b", "B", { locale: "fr", version: "v1" }),
          entry("guide", "c", "C"),
        ],
      } as never,
      "Site",
    ),
    [
      "# Site",
      "",
      "## Guide",
      "",
      "- [Start  here ](/content/guide/a/index.md): Install and run. Quickly.",
      "- [C](/content/guide/c/index.md)",
      "",
      "## Ui",
      "",
      "- [B](/content/components/ui/b/index.md) (fr · v1)",
      "",
    ].join("\n"),
  )
})

test("the site title defaults to Documentation, is trimmed, and must be non-empty text", () => {
  assert.equal(siteTitle(undefined), "Documentation")
  assert.equal(siteTitle({ url: "https://x.dev" } as { title?: unknown }), "Documentation")
  assert.equal(siteTitle({ title: "  Acme Docs " }), "Acme Docs")
  for (const title of ["", "  ", 3])
    assert.throws(
      () => siteTitle({ title }),
      (error: unknown) =>
        error instanceof DocsError &&
        error.code === "DOCS_SITE_INVALID" &&
        error.location.field === "site.title",
    )
})

test("the edit URL needs {path} and http(s); a page is edited at its entry source, never a package template", () => {
  assert.equal(siteEditUrl(undefined), undefined)
  assert.equal(
    siteEditUrl({ editUrl: "https://github.com/a/b/edit/main/{path}" }),
    "https://github.com/a/b/edit/main/{path}",
  )
  for (const editUrl of ["https://github.com/a/b", "ftp://x/{path}", "{path}", 7])
    assert.throws(
      () => siteEditUrl({ editUrl }),
      (error: unknown) =>
        error instanceof DocsError &&
        error.code === "DOCS_SITE_INVALID" &&
        error.location.field === "site.editUrl",
      String(editUrl),
    )
  assert.equal(
    editSource({
      provenance: [
        { source: "@pkg/template", layer: "template" },
        { source: "content/project.ts", layer: "entry" },
      ],
    }),
    "content/project.ts",
  )
  assert.equal(editSource({ provenance: [{ source: "@pkg/x", layer: "entry" }] }), undefined)
})

test("site.image is a public file made absolute with site.url, or an absolute http(s) URL", () => {
  const root = "https://docs.example.com"
  const publicFiles = ["public/images/social.png"]
  assert.equal(siteImage(undefined, root, publicFiles), undefined)
  assert.equal(
    siteImage({ image: "/images/social.png" }, root, publicFiles),
    "https://docs.example.com/images/social.png",
  )
  assert.equal(
    siteImage({ image: "/images/social.png" }, undefined, publicFiles),
    undefined,
    "no absolute URL without site.url",
  )
  assert.equal(
    siteImage({ image: "https://cdn.example.com/card.png" }, undefined, publicFiles),
    "https://cdn.example.com/card.png",
  )
  for (const image of [
    "/images/missing.png",
    "images/social.png",
    "//cdn.example.com/x.png",
    "ftp://x/y.png",
    "https://token:secret@cdn.example.com/card.png",
    "",
    3,
  ])
    assert.throws(
      () => siteImage({ image }, root, publicFiles),
      (error: unknown) =>
        error instanceof DocsError &&
        error.code === "DOCS_SITE_INVALID" &&
        error.location.field === "site.image",
      String(image),
    )
})
