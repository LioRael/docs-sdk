import assert from "node:assert/strict"
import test from "node:test"
import { dynamic } from "@solidjs/web"
import { createCompiler, type Document } from "@docs-sdk-dev/core"
import { renderArtifact } from "@docs-sdk-dev/solid/render"
import { defineTheme, themeRenderers, type ContentRendererProps } from "@docs-sdk-dev/solid/theme"
import { checkRenderedContent } from "@docs-sdk-dev/web/content-anchors"

const document = {
  route: "/guide/sample/",
  title: "Sample",
  identity: { scope: "guide", id: "sample", dimensions: {} },
}
const context = {
  document,
  section: { id: "body" },
  source: undefined,
  locale: "en",
  surface: "page" as const,
}
const wrap = (tag: "mark" | "aside" | "b" | "i") => (props: ContentRendererProps) =>
  dynamic(() => tag)({
    get children() {
      return props.renderDefault()
    },
  })

async function compile(text: string, file = "sample.md", plan = true) {
  const compiler = createCompiler(async () => ({ text, revision: "1" }), undefined, undefined, {
    renderPlan: plan,
  })
  const page = await compiler.page({ scope: "guide", id: "sample", title: "Sample", file, text })
  return page.sections[0]!.artifacts[0]!
}

test("renderer inheritance and profiles preserve nested content, variants and canonical anchors", async () => {
  const text =
    "## Section\n\nA [local](#section) and [external](https://example.org/) link.\n\n> **Important**."
  const artifact = await compile(text)
  const legacy = await compile(text, "sample.md", false)
  assert.equal(legacy.renderPlan, undefined)
  assert.equal(renderArtifact(artifact, context), legacy.html)
  assert.equal(renderArtifact(legacy, context, { heading: wrap("mark") }), legacy.html)
  const parent = defineTheme({
    renderers: { link: { default: wrap("b"), variants: { external: wrap("i") } } },
  })
  const theme = defineTheme({
    extends: parent,
    renderers: {
      paragraph: (props) => props.renderDefault(),
      link: { variants: { anchor: wrap("mark") } },
    },
    profiles: { print: { renderers: { link: { variants: { external: null } } } } },
  })
  const html = renderArtifact(artifact, context, themeRenderers(theme))
  assert.match(html, /<mark[^>]*><a href="#section">local<\/a><\/mark>/)
  assert.match(html, /<i[^>]*><a href="https:\/\/example.org\/">external<\/a><\/i>/)
  assert.match(html, /<h2 id="section">Section<\/h2>/)
  checkRenderedContent(artifact, html)
  assert.throws(
    () =>
      checkRenderedContent(
        artifact,
        renderArtifact(artifact, context, { heading: () => "missing" }),
      ),
    { code: "DOCS_RENDERER_ANCHOR" },
  )
  assert.doesNotMatch(renderArtifact(artifact, context, themeRenderers(theme, "print")), /<i[ >]/)
  assert.equal(artifact.markdown, text)
})

test("semantic MDX, native content and generated fragments use the same server renderer", async () => {
  const artifact = await compile(
    '<Callout type="info">\n\n**Read** the instructions.\n\n</Callout>',
    "sample.mdx",
  )
  const html = renderArtifact(artifact, context, {
    callout: {
      variants: {
        info: (props) => {
          assert.deepEqual(props.node.props, { type: "info" })
          return wrap("aside")(props)
        },
      },
    },
    strong: wrap("mark"),
  })
  assert.match(html, /<aside[^>]*><blockquote/)
  assert.match(html, /<mark[^>]*><strong>Read<\/strong><\/mark>/)
  assert.doesNotMatch(artifact.markdown, /<mark|<aside/)

  const compiler = createCompiler(async () => ({ text: "", revision: "1" }), undefined, undefined, {
    renderPlan: true,
  })
  const native = await compiler.page({
    ...document.identity,
    file: "sample.json",
    title: "Native",
    text: "",
    content: {
      schemaVersion: 1,
      blocks: [{ type: "paragraph", children: [{ type: "text", value: "Read <safe>" }] }],
    },
  })
  const apply = (page: Pick<Document, "sections">) =>
    renderArtifact(page.sections[0]!.artifacts[0]!, context, { paragraph: wrap("mark") })
  assert.match(apply(native), /<mark[^>]*><p>Read (?:&#x3C;|&lt;)safe>/)
  const [generated] = await compiler.collection(
    {
      id: "api",
      scope: "api",
      load: () => [],
      template: {
        id: "reference",
        source: "template.ts",
        sections: [{ id: "description", build: () => ({ markdown: "Read the API." }) }],
      },
    },
    [{ id: "endpoint", title: "Endpoint", data: {} }],
    { definitionRevision: "v1" },
  )
  assert.match(apply(generated!), /<mark[^>]*><p>Read the API/)
  assert.doesNotMatch(apply(native), /<safe>/)
})

test("generated reference renderers select section variants while retaining nested renderer overrides and facts", async () => {
  const artifact = { ...(await compile("Read **this**.")), derivedFrom: ["api:library/get-book"] }
  for (const [id, kind] of [
    ["api-reference", "apiReference"],
    ["component-reference", "componentReference"],
  ] as const) {
    const ctx = {
      ...context,
      document: { ...context.document, template: { id, revision: "1" } },
      section: { id: "overview" },
      view: "compact",
    }
    const html = renderArtifact(artifact, ctx, {
      strong: wrap("mark"),
      [kind]: {
        variants: {
          overview: (props: ContentRendererProps) => {
            assert.deepEqual(props.node.derivedFrom, artifact.derivedFrom)
            assert.equal(props.context.view, "compact")
            return wrap("aside")(props)
          },
        },
      },
    })
    assert.match(html, /<aside[^>]*>.*<mark[^>]*><strong>this<\/strong><\/mark>.*<\/aside>/)
  }
  const example = {
    ...artifact,
    html: '<div data-docs-example="site/usage.tsx" data-docs-example-name="basic"></div>',
    embeddedExamples: [{ id: "basic", source: "site/usage.tsx" }],
  }
  assert.throws(() => checkRenderedContent(example, "<p>Lost preview</p>"), {
    code: "DOCS_RENDERER_ISLAND",
  })
})

test("renderers receive complete titled code, media transcripts and aligned table cells without reconstructing HTML", async () => {
  const text = [
    '```ts title="demo.ts"',
    'const n = "<original>"',
    "```",
    "",
    '<Video src="/talk.mp4" title="Talk" transcript="/transcript.txt" transcriptTitle="Read it" />',
    "",
    "| Value |",
    "| ---: |",
    "| One |",
  ].join("\n")
  const artifact = await compile(text, "figures.mdx")
  const seen: string[] = []
  const html = renderArtifact(artifact, context, {
    codeBlock: {
      variants: {
        ts: (props) => {
          assert.equal(props.node.tag, "figure")
          assert.equal(props.node.title, "demo.ts")
          assert.equal(props.node.value, 'const n = "<original>"')
          seen.push("code")
          return props.renderDefault()
        },
      },
    },
    media: {
      variants: {
        video: (props) => {
          assert.equal(props.node.tag, "figure")
          assert.equal(props.node.src, "/talk.mp4")
          assert.equal(props.node.title, "Talk")
          assert.deepEqual(props.node.transcript, { href: "/transcript.txt", title: "Read it" })
          seen.push("media")
          return props.renderDefault()
        },
      },
    },
    tableCell: (props) => {
      assert.equal(props.node.align, "right")
      seen.push("cell")
      return props.renderDefault()
    },
  })
  assert.deepEqual(seen, ["code", "media", "cell"])
  assert.match(html, /<figcaption>demo.ts<\/figcaption>/)
  assert.match(html, /<a href="\/transcript.txt">Read it<\/a>/)
})

test("a ruled-out renderer returns untouched HTML without walking static ranges", async () => {
  const artifact = await compile("An ordinary **paragraph**.")
  assert.ok(artifact.renderKinds?.includes("paragraph"))
  const unvisited = new Proxy(artifact.renderPlan!, {
    get() {
      throw new Error("Visited an unmatched plan")
    },
  })
  assert.equal(
    renderArtifact({ ...artifact, renderPlan: unvisited }, context, {
      media: wrap("aside"),
      paragraph: null,
    }),
    artifact.html,
  )
})
