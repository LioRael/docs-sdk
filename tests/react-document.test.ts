import assert from "node:assert/strict"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { Document } from "@docs-sdk-dev/react/document"
import { createDocsRuntime } from "@docs-sdk-dev/react/server"
import { documentKey, type Manifest } from "@docs-sdk-dev/reader"

const identity = { scope: "guide", id: "install", dimensions: {} }
const page = {
  identity,
  key: documentKey(identity),
  route: "/guide/install/",
  title: "Install",
  description: "Install the Reader.",
  mode: "markdown",
  markdown: "content/guide/install/index.md",
  meta: { updatedAt: "2026-12-03T00:00:00Z", verified: true },
  provenance: [{ source: "content/guide/install.md", layer: "entry", revision: "fixture" }],
  sections: [
    {
      id: "body",
      title: "Commands",
      markdown: "content/guide/install/sections/body.md",
      provenance: [
        { source: "content/guide/install.md", revision: "fixture", range: { start: 3, end: 6 } },
      ],
    },
  ],
} satisfies Manifest["documents"][number]

test("headless React document parts render the data supplied by the Reader runtime on the server", () => {
  const runtime = createDocsRuntime(
    { schemaVersion: 1, buildRevision: "fixture", documents: [page] },
    async () => "",
  )
  const html = renderToStaticMarkup(
    createElement(Document.Root, {
      runtime,
      identity: page.identity,
      className: "guide",
      children: ({ document }) => [
        createElement(Document.Title, { key: "title", document, level: 2 }),
        createElement(Document.Description, { key: "lead", document }),
        createElement(Document.Metadata, {
          key: "meta",
          document,
          render: (key, value) =>
            key === "verified" && value === true ? "Verified" : String(value),
        }),
        createElement(Document.Source, {
          key: "source",
          document,
          section: "body",
          href: (source) => "/source/" + source.source,
        }),
        createElement(Document.LastUpdated, {
          key: "date",
          document,
          format: (date) => String(date.getUTCFullYear()),
        }),
        createElement(
          Document.EditLink,
          { key: "edit", document, href: (source) => "/edit/" + source },
          "Edit this page",
        ),
      ],
    }),
  )
  assert.match(html, /<article class="guide"><h2>Install<\/h2><p>Install the Reader\.<\/p>/)
  assert.match(html, /<dt>verified<\/dt><dd>Verified<\/dd>/)
  assert.match(html, /href="\/source\/content\/guide\/install.md">content\/guide\/install.md:3–6/)
  assert.match(html, /<time dateTime="2026-12-03T00:00:00.000Z">2026<\/time>/i)
  assert.match(html, /href="\/edit\/content\/guide\/install.md">Edit this page/)
})

test("Reader-bound server markup calls the fallback for an unpublished document", () => {
  const runtime = createDocsRuntime(
    { schemaVersion: 1, buildRevision: "fixture", documents: [] },
    async () => {
      assert.fail("A missing document must not read an artifact")
    },
  )
  const html = renderToStaticMarkup(
    createElement(Document.Root, {
      runtime,
      identity: page.identity,
      children: () => assert.fail("Unpublished content must not be rendered"),
      fallback: (state) => createElement("p", null, state.status),
    }),
  )
  assert.equal(html, "<p>not-found</p>")
})
