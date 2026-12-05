import test from "node:test"
import assert from "node:assert/strict"
import renderMath from "../packages/site/assets/math.ts"
import { highlightHtml } from "../packages/site/assets/highlight-html.ts"

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&")
    .replace(/&#x([\da-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))

test("labelled code blocks are highlighted with light and dark token colors, and keep their text exactly", () => {
  const source = 'const tag = "<script>alert(1)</script>" && a < b // note\n'
  const html = `<p>Before.</p>\n<pre><code class="language-ts">${source.replaceAll("&", "&#x26;").replaceAll("<", "&#x3C;")}</code></pre>`
  const out = highlightHtml(html)
  assert.match(out, /^<p>Before\.<\/p>\n<pre data-highlighted><code class="language-ts">/)
  assert.ok(out.includes('<span style="--docs-token-light:#'), "tokens carry colors")
  assert.ok(
    [...out.matchAll(/--docs-token-(?:light|dark):([^;"]+)/g)].every(([, color]) =>
      /^#[\da-f]{3,8}$/i.test(color!),
    ),
    "colors are hex",
  )
  assert.equal(
    text(out),
    `Before.\n${source}`,
    "the code reads exactly as written, trailing newline included",
  )
  assert.ok(!out.includes("<script>"), "markup in code stays text")
})

test("only code elements are highlighted and HTML character references keep their displayed text", () => {
  const comment = '<!-- <pre><code class="language-ts">const ignored = 1</code></pre> -->'
  const code = '<pre><code class="language-ts">const mark = "&copy;"</code></pre>'
  const highlighted = highlightHtml(comment + code)
  assert.ok(highlighted.startsWith(comment))
  assert.match(highlighted.slice(comment.length), /^<pre data-highlighted>/)
  assert.equal(text(highlighted.slice(comment.length)), 'const mark = "©"')
})

test("unknown languages and unlabelled blocks are left as they are", () => {
  for (const html of [
    '<pre><code class="language-not-a-language">x = 1\n</code></pre>',
    "<pre><code>plain\n</code></pre>",
    "<p>No code.</p>",
  ])
    assert.equal(highlightHtml(html), html)
})

test("the same block is tokenized once and gives the same output", () => {
  const html = '<pre><code class="language-sh">bun install\n</code></pre>'
  assert.equal(highlightHtml(html), highlightHtml(html))
})

test("invalid display TeX stays readable in its original escaped fence", () => {
  const invalid = '<pre><code class="language-math">\\frac{a &amp; b\n</code></pre>'
  assert.equal(highlightHtml(invalid, renderMath), invalid)
  const fraction = '<pre><code class="language-math">\\frac{a}{b}\n</code></pre>'
  assert.match(highlightHtml(fraction, renderMath), /<mfrac>/)
  assert.equal(highlightHtml(fraction), fraction)
})

test("palette choices are independent and cached code keeps its original whitespace with line numbers", () => {
  const block = '<pre><code class="language-ts">const value = "demo"\n\n  value\n</code></pre>'
  const standard = highlightHtml(block)
  const mixed = highlightHtml(block, undefined, { light: "ayu", dark: "github", lineNumbers: true })
  const contrast = highlightHtml(block, undefined, {
    light: "ayu",
    dark: "github-high-contrast",
    lineNumbers: false,
  })
  const colors = (html: string, scheme: string) =>
    Array.from(
      html.matchAll(new RegExp("--docs-token-" + scheme + ':([^;"]+)', "g")),
      (match) => match[1],
    )
  assert.notDeepEqual(colors(mixed, "light"), colors(standard, "light"))
  assert.deepEqual(colors(mixed, "dark"), colors(standard, "dark"))
  assert.notDeepEqual(colors(mixed, "dark"), colors(contrast, "dark"))
  assert.deepEqual(colors(mixed, "light"), colors(contrast, "light"))
  assert.deepEqual(
    Array.from(mixed.matchAll(/data-docs-line="(\d+)"/g), (m) => m[1]),
    ["1", "2", "3"],
  )
  assert.equal(text(mixed), text(block))
  assert.equal(highlightHtml(block), standard)
  for (const label of ["", ' class="language-unknown"']) {
    const plain = "<pre><code" + label + ">a &lt; b\n\n</code></pre>"
    const numbered = highlightHtml(plain, undefined, {
      light: "github",
      dark: "github",
      lineNumbers: true,
    })
    assert.equal(text(numbered), text(plain))
    assert.match(numbered, /data-docs-line="2"/)
    assert.doesNotMatch(numbered, /data-highlighted/)
  }
})
