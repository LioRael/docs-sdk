import test from "node:test"
import assert from "node:assert/strict"
import { compileMarkdown } from "../packages/core/src/markdown.ts"
import { highlightHtml } from "../packages/site/assets/highlight-html.ts"
import { createTwoslashAnnotator } from "../packages/typescript/src/twoslash.ts"
import { annotatedCodeLines, type CodeAnnotations } from "../packages/web/src/code-block.ts"
import { annotateDocuments } from "../packages/node/src/code-annotations.ts"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createCompiler } from "@docs-sdk-dev/core"
import { renderArtifact } from "@docs-sdk-dev/react/content"

const annotate = createTwoslashAnnotator()

test("a twoslash fence marks its code block and other fences stay plain", () => {
  const html = JSON.stringify(
    compileMarkdown(
      '# T\n\n```ts twoslash\nconst a = 1\n```\n\n```ts title="b.ts" twoslash\nconst b = 2\n```\n\n```ts\nconst c = 3\n```\n',
      "page.md",
    ),
  )
  assert.deepEqual(html.match(/<pre[^>]*>/g), [
    '<pre data-docs-twoslash=\\"\\">',
    '<pre data-docs-twoslash=\\"\\">',
    "<pre>",
  ])
})

test("the Twoslash annotator reads types, queries and declared errors from opted-in blocks", () => {
  assert.equal(annotate({ code: "const a = 1", language: "ts", meta: "" }), undefined)
  assert.equal(annotate({ code: "a = 1", language: "python", meta: "twoslash" }), undefined)
  const result = annotate({
    code: 'interface User { name: string }\n// ---cut---\nconst user: User = { name: "Ada" }\n//    ^?\n',
    language: "ts",
    meta: "twoslash",
  })!
  assert.equal(result.code, 'const user: User = { name: "Ada" }\n')
  assert.ok(result.hovers.some((hover) => hover.text === "const user: User" && hover.start === 6))
  assert.deepEqual(result.queries, [{ start: 6, length: 4, text: "const user: User" }])
  const failing = annotate({
    code: '// @errors: 2322\nconst count: number = "three"',
    language: "typescript",
    meta: 'title="count.ts" twoslash',
  })!
  assert.deepEqual(
    failing.errors.map(({ code, text }) => ({ code, text })),
    [{ code: 2322, text: "Type 'string' is not assignable to type 'number'." }],
  )
})

test("an error a block does not declare fails with its source", () => {
  assert.throws(
    () =>
      annotate({
        code: 'const count: number = "three"',
        language: "ts",
        meta: "twoslash",
        source: "page.md",
      }),
    (error: { code?: string; location?: { source?: string }; message: string }) =>
      error.code === "DOCS_TWOSLASH" &&
      error.location?.source === "page.md" &&
      /2322/.test(error.message),
  )
})

test("annotated code keeps its exact text, with notes that copying leaves out", () => {
  const annotations: CodeAnnotations = {
    code: 'const name = "a<b"\nname.length',
    hovers: [
      { start: 6, length: 4, text: 'const name: "a<b"', docs: "A & B" },
      { start: 24, length: 6, text: "(property) String.length: number" },
    ],
    queries: [{ start: 6, length: 4, text: 'const name: "a<b"' }],
    errors: [{ start: 19, length: 4, text: "Not really an error.", code: 1 }],
  }
  const html = highlightHtml(
    '<pre data-docs-twoslash=""><code class="language-ts">const name = "a&lt;b"\nname.length\n</code></pre>',
    undefined,
    undefined,
    false,
    { annotator: (input) => (input.meta === "twoslash" ? annotations : undefined) },
  )
  assert.match(
    html,
    /^<pre data-highlighted data-docs-twoslash data-docs-type-palette="[^"]+"><code class="language-ts">/,
  )
  assert.match(
    html,
    /<span data-docs-type="const name: &quot;a&lt;b&quot;" data-docs-type-colors="[^"]+" data-docs-type-docs="A &amp; B">/,
  )
  assert.match(html, /<span data-docs-code-error>/)
  const decode = (text: string) =>
    text
      .replace(/<[^>]+>/g, "")
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&quot;", '"')
      .replaceAll("&amp;", "&")
  const code = /<code[^>]*>([^]*)<\/code>/.exec(html)![1]!
  assert.equal(
    decode(code.replace(/<span data-docs-code-annotation[^>]*>[^<]*<\/span>/g, "")),
    'const name = "a<b"\nname.length\n',
  )
  assert.match(
    decode(code),
    /const name = "a<b"\n {6}\^ const name: "a<b"\nname.length\nNot really an error\. \(1\)\n/,
  )
  // Without an annotator, the block is highlighted as usual.
  assert.match(
    highlightHtml(
      '<pre data-docs-twoslash=""><code class="language-ts">const a = 1\n</code></pre>',
    ),
    /^<pre data-highlighted><code class="language-ts">/,
  )
})

const sample: CodeAnnotations = {
  code: "const a = 1\nconst b = a",
  hovers: [
    { start: 6, length: 1, text: "const a: 1" },
    { start: 18, length: 1, text: "const b: 1" },
    { start: 22, length: 1, text: "const a: 1" },
  ],
  queries: [{ start: 18, length: 1, text: "const b: 1" }],
  errors: [],
}
const withoutNotes = (html: string) =>
  html.replace(/<span data-docs-code-annotation[^>]*>(?:[^<]|<span[^>]*><\/span>)*<\/span>/g, "")
const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&")

test("annotated lines split tokens at type boundaries and indent notes to their column", () => {
  const lines = annotatedCodeLines(sample, [
    [{ text: "const " }, { text: "a = 1" }],
    [{ text: "const b = a" }],
  ])
  assert.deepEqual(
    lines[0]!.pieces.map((piece) => [piece.text, piece.type?.text]),
    [
      ["const ", undefined],
      ["a", "const a: 1"],
      [" = 1", undefined],
    ],
  )
  assert.deepEqual(lines[1]!.notes, [{ kind: "query", lines: ["      ^ const b: 1"] }])
})

test("overlapping notes keep every explanation and span syntax tokens without extra stops", () => {
  const annotations: CodeAnnotations = {
    code: "let name = 1",
    hovers: [{ start: 4, length: 4, text: "let name: number", docs: "Type documentation" }],
    errors: [{ start: 4, length: 4, text: "Diagnostic" }],
    queries: [],
    notes: [
      { start: 0, length: 8, text: "Declaration" },
      { start: 4, length: 4, text: "Read <name>" },
      { start: 6, length: 0, text: "Ignore" },
    ],
  }
  const [line] = annotatedCodeLines(annotations)
  assert.deepEqual(
    line!.pieces.map((p) => [p.text, p.type?.text, p.type?.docs, p.error]),
    [
      ["let ", "", "Declaration", undefined],
      ["name", "let name: number", "Type documentation\n\nDeclaration\n\nRead <name>", true],
      [" = 1", undefined, undefined, undefined],
    ],
  )
  const html = highlightHtml(
    '<pre data-docs-twoslash=""><code class="language-ts">let name = 1</code></pre>',
    undefined,
    undefined,
    false,
    { annotator: () => annotations },
  )
  assert.equal(html.match(/data-docs-type=/g)?.length, 2)
  assert.ok(html.includes("Read &lt;name&gt;"))
  assert.ok(html.includes('data-docs-code-note="error"'))
  assert.equal(plain(withoutNotes(html)), annotations.code)
})

test("numbered annotated code gives note lines an empty gutter", () => {
  const html = highlightHtml(
    '<pre data-docs-twoslash=""><code class="language-ts">const a = 1\nconst b = a\n</code></pre>',
    undefined,
    { light: "github", dark: "github", lineNumbers: true },
    false,
    { annotator: () => sample },
  )
  assert.match(
    html,
    /^<pre data-highlighted data-docs-twoslash data-docs-type-palette="[^"]+" style="--docs-line-digits:1ch">/,
  )
  assert.deepEqual(html.match(/data-docs-line="\d*"/g), [
    'data-docs-line="1"',
    'data-docs-line="2"',
    'data-docs-line=""',
  ])
  const code = /<code[^>]*>([^]*)<\/code>/.exec(html)![1]!
  assert.equal(plain(withoutNotes(code)), "const a = 1\nconst b = a\n")
})

test("a Web publication carries code annotations that React renders without a compiler", async () => {
  const text = "Sample:\n\n```ts twoslash\nconst a = 1\nconst b = a\n//    ^?\n```\n"
  const compiler = createCompiler(async () => ({ text, revision: "1" }), undefined, undefined, {
    renderPlan: true,
  })
  const page = await compiler.page({
    scope: "guide",
    id: "sample",
    title: "Sample",
    file: "sample.md",
    text,
  })
  const [annotated] = annotateDocuments([page], (input) => ({
    ...annotate(input)!,
    notes: [{ start: 6, length: 1, text: "The first value." }],
  }))
  const artifact = annotated!.sections[0]!.artifacts[0]!
  const offset = artifact.html.indexOf("<pre data-docs-twoslash")
  assert.deepEqual(Object.keys(artifact.codeAnnotations ?? {}), [String(offset)])
  assert.equal(artifact.codeAnnotations![offset]!.code, "const a = 1\nconst b = a")
  assert.equal(page.sections[0]!.artifacts[0]!.codeAnnotations, undefined)

  const context = {
    document: {
      route: "/guide/sample/",
      title: "Sample",
      identity: { scope: "guide", id: "sample", dimensions: {} },
    },
    section: { id: "body" },
    source: undefined,
    locale: "en",
    surface: "page" as const,
  }
  const html = renderToStaticMarkup(createElement("div", null, renderArtifact(artifact, context)))
  assert.match(html, /<pre[^>]*data-docs-twoslash=""[^>]*style="--docs-line-digits:1ch"/)
  assert.match(html, /data-docs-type-docs="The first value\."/)
  assert.match(html, /<span data-docs-type="const b: 1">b<\/span>/)
  assert.match(html, /<span data-docs-code-annotation="" data-docs-code-note="query">/)
  const code = /<code[^>]*>([^]*?)<\/code>/.exec(html)![1]!
  assert.equal(plain(withoutNotes(code)), "const a = 1\nconst b = a\n")
  assert.match(plain(code), /const b = a\n {6}\^ const b: 1\n$/)
  // Without annotations the block renders as before.
  assert.doesNotMatch(
    renderToStaticMarkup(
      createElement("div", null, renderArtifact(page.sections[0]!.artifacts[0]!, context)),
    ),
    /data-docs-type=/,
  )
})

test("UTF-16 ranges cross token and CRLF boundaries without replacing syntax tokens", () => {
  const tokens = [[{ text: "🌊a" }, { text: "b" }], [{ text: "cd" }]]
  const lines = annotatedCodeLines(
    {
      code: "🌊ab\r\ncd",
      hovers: [{ start: 2, length: 5, text: "shared" }],
      errors: [{ start: 3, length: 1, text: "diagnostic" }],
      queries: [],
    },
    tokens,
  )
  const pieces = lines.flatMap((line) => line.pieces)
  assert.deepEqual(
    pieces.map((piece) => [piece.text, piece.type?.text, piece.error]),
    [
      ["🌊", undefined, undefined],
      ["a", "shared", undefined],
      ["b", "shared", true],
      ["c", "shared", undefined],
      ["d", undefined, undefined],
    ],
  )
  assert.equal(pieces[1]!.token, tokens[0]![0])
  assert.equal(pieces[3]!.token, tokens[1]![0])
})
