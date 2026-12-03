import test from "node:test"
import assert from "node:assert/strict"
import { compileMarkdown } from "../packages/core/src/markdown.ts"
import { highlightHtml } from "../packages/site/assets/highlight.ts"
import { createTwoslashAnnotator } from "../packages/typescript/src/twoslash.ts"
import type { CodeAnnotations } from "../packages/web/src/code-block.ts"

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
  assert.match(html, /^<pre data-highlighted data-docs-twoslash><code class="language-ts">/)
  assert.match(
    html,
    /<span data-docs-type="const name: &quot;a&lt;b&quot;" data-docs-type-docs="A &amp; B">/,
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
