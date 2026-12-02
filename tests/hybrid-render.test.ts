import assert from "node:assert/strict"
import test from "node:test"
import { dynamic } from "@solidjs/web"
import { createCompiler, type Document } from "@docs-sdk-dev/core"
import { renderArtifact } from "@docs-sdk-dev/solid/render"
import { defineTheme, themeRenderers, type ContentRendererProps } from "@docs-sdk-dev/solid/theme"
import { checkRenderedContent } from "../packages/site-solid/assets/content-anchors.ts"

const document = { route: "/guide/sample/", title: "Sample", identity: { scope: "guide", id: "sample", dimensions: {} } }
const context = { document, section: { id: "body" }, source: undefined, locale: "en", surface: "page" as const }
const wrap = (tag: "mark" | "aside" | "b" | "i") => (props: ContentRendererProps) =>
  dynamic(() => tag)({ get children() { return props.renderDefault() } })

async function compile(text: string, file = "sample.md", plan = true) {
  const compiler = createCompiler(async () => ({ text, revision: "1" }), undefined, undefined, { renderPlan: plan })
  const page = await compiler.page({ scope: "guide", id: "sample", title: "Sample", file, text })
  return page.sections[0]!.artifacts[0]!
}

test("renderer inheritance and profiles preserve nested content, variants and canonical anchors", async () => {
  const text = "## Section\n\nA [local](#section) and [external](https://example.org/) link.\n\n> **Important**."
  const artifact = await compile(text)
  const legacy = await compile(text, "sample.md", false)
  assert.equal(legacy.renderPlan, undefined)
  assert.equal(renderArtifact(artifact, context), legacy.html)
  assert.equal(renderArtifact(legacy, context, { heading: wrap("mark") }), legacy.html)
  const parent = defineTheme({ renderers: { link: { default: wrap("b"), variants: { external: wrap("i") } } } })
  const theme = defineTheme({ extends: parent, renderers: {
    paragraph: props => props.renderDefault(), link: { variants: { anchor: wrap("mark") } },
  }, profiles: { print: { renderers: { link: { variants: { external: null } } } } } })
  const html = renderArtifact(artifact, context, themeRenderers(theme))
  assert.match(html, /<mark[^>]*><a href="#section">local<\/a><\/mark>/)
  assert.match(html, /<i[^>]*><a href="https:\/\/example.org\/">external<\/a><\/i>/)
  assert.match(html, /<h2 id="section">Section<\/h2>/)
  checkRenderedContent(artifact, html)
  assert.throws(() => checkRenderedContent(artifact, renderArtifact(artifact, context, { heading: () => "missing" })), { code: "DOCS_RENDERER_ANCHOR" })
  assert.doesNotMatch(renderArtifact(artifact, context, themeRenderers(theme, "print")), /<i[ >]/)
  assert.equal(artifact.markdown, text)
})

test("semantic MDX, native content and generated fragments use the same server renderer", async () => {
  const artifact = await compile('<Callout type="info">\n\n**Read** the instructions.\n\n</Callout>', "sample.mdx")
  const html = renderArtifact(artifact, context, { callout: wrap("aside"), strong: wrap("mark") })
  assert.match(html, /<aside[^>]*><blockquote/)
  assert.match(html, /<mark[^>]*><strong>Read<\/strong><\/mark>/)
  assert.doesNotMatch(artifact.markdown, /<mark|<aside/)

  const compiler = createCompiler(async () => ({ text: "", revision: "1" }), undefined, undefined, { renderPlan: true })
  const native = await compiler.page({ ...document.identity, file: "sample.json", title: "Native", text: "",
    content: { schemaVersion: 1, blocks: [{ type: "paragraph", children: [{ type: "text", value: "Read <safe>" }] }] } })
  const apply = (page: Pick<Document, "sections">) => renderArtifact(page.sections[0]!.artifacts[0]!, context, { paragraph: wrap("mark") })
  assert.match(apply(native), /<mark[^>]*><p>Read (?:&#x3C;|&lt;)safe>/)
  const [generated] = await compiler.collection({ id: "api", scope: "api", load: () => [], template: {
    id: "reference", source: "template.ts", sections: [{ id: "description", build: () => ({ markdown: "Read the API." }) }],
  } }, [{ id: "endpoint", title: "Endpoint", data: {} }], { definitionRevision: "v1" })
  assert.match(apply(generated!), /<mark[^>]*><p>Read the API/)
  assert.doesNotMatch(apply(native), /<safe>/)
})
