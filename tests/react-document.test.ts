import assert from "node:assert/strict"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createCompiler } from "@docs-sdk-dev/core"
import { Document } from "@docs-sdk-dev/react/document"
import { createDocsRuntime } from "@docs-sdk-dev/web/runtime"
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
  const runtime = createDocsRuntime({
    reader: {
      manifest: { schemaVersion: 1, buildRevision: "fixture", documents: [page] },
      readText: async () => "",
    },
  })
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
          fields: ["verified"],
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
  assert.doesNotMatch(html, /<dt>updatedAt/)
  assert.equal(renderToStaticMarkup(createElement(Document.Metadata, { document: page })), "")
  assert.match(html, /href="\/source\/content\/guide\/install.md">content\/guide\/install.md:3–6/)
  assert.match(html, /<time dateTime="2026-12-03T00:00:00.000Z">2026<\/time>/i)
  assert.match(html, /href="\/edit\/content\/guide\/install.md">Edit this page/)
})

test("standalone document parts preserve notes and anchors without emitting theme CSS", async () => {
  const compiler = createCompiler(async () => ({
    text: "> [!NOTE]\n> Use the Reader.\n\n## Install\n\nInstall the package.\n",
    revision: "fixture",
  }))
  const document = await compiler.page({
    id: "setup",
    scope: "guide",
    title: "Set up",
    file: "setup.md",
  })
  const html = renderToStaticMarkup(
    createElement(
      "div",
      { className: "product-guide" },
      createElement(
        Document.Root,
        null,
        createElement(Document.Title, { document }),
        createElement(Document.Content, { document }),
      ),
    ),
  )
  assert.match(html, /<div class="product-guide"><article><h1>Set up<\/h1>/)
  assert.match(html, /<blockquote data-docs-callout="" role="note"/)
  assert.match(html, /<h2 id="install">Install<\/h2>/)
  assert.doesNotMatch(html, /<style\b|style=|rel="stylesheet"/)
})

test("Reader-bound server markup calls the fallback for an unpublished document", () => {
  const runtime = createDocsRuntime({
    reader: {
      manifest: { schemaVersion: 1, buildRevision: "fixture", documents: [] },
      readText: async () => {
        assert.fail("A missing document must not read an artifact")
      },
    },
  })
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

test("server Reader parts emit grouped links and exact targets in the no-JavaScript markup", async () => {
  const { renderToReadableStream } = await import("react-dom/server")
  const body = "## Commands\n\n### Install package\n\nnpm install example\n"
  const markdown = "# Install\n\n" + body
  const headingStart = body.indexOf("### ")
  const runtime = createDocsRuntime({
    reader: {
      manifest: {
        schemaVersion: 1,
        buildRevision: "fixture",
        documents: [
          {
            ...page,
            sections: [
              {
                ...page.sections[0]!,
                documentOffset: markdown.indexOf("## "),
                headings: [{ id: "package", text: "Install package", depth: 3 }],
                headingRanges: [[headingStart, body.length]],
              },
            ],
          },
        ],
      },
      readText: async () => markdown,
    },
  })
  const view = (prefix: string) =>
    createElement(Document.Root, {
      key: prefix,
      identity,
      runtime,
      children: (reader) => [
        createElement(Document.Outline, {
          key: "outline",
          reader,
          anchorPrefix: prefix,
          view: { group: () => "Setup" },
        }),
        createElement(Document.Content, { key: "body", reader, anchorPrefix: prefix }),
      ],
    })
  const stream = await renderToReadableStream(
    createElement("main", null, view("left"), view("right")),
  )
  await stream.allReady
  const html = await new Response(stream).text()
  assert.match(html, /<span>Setup<\/span><ol>/)
  for (const prefix of ["left", "right"]) {
    assert.match(html, new RegExp(`href="#${prefix}%3Apackage"`))
    assert.match(html, new RegExp(`id="${prefix}:package"`))
  }
  assert.doesNotMatch(html, /<script/)
})
