import test from "node:test"
import assert from "node:assert/strict"
import renderMath from "../packages/solid/assets/math.ts"
import { highlightHtml } from "../packages/solid/assets/highlight.ts"

const text = (html: string) => html.replace(/<[^>]+>/g, "").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&")
  .replace(/&#x([\da-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))

test("labelled code blocks are highlighted with light and dark token colors, and keep their text exactly", () => {
  const source = 'const tag = "<script>alert(1)</script>" && a < b // note\n'
  const html = `<p>Before.</p>\n<pre><code class="language-ts">${source.replaceAll("&", "&#x26;").replaceAll("<", "&#x3C;")}</code></pre>`
  const out = highlightHtml(html)
  assert.match(out, /^<p>Before\.<\/p>\n<pre data-highlighted><code class="language-ts">/)
  assert.ok(out.includes('<span style="--docs-token-light:#'), "tokens carry colors")
  assert.ok([...out.matchAll(/--docs-token-(?:light|dark):([^;"]+)/g)].every(([, color]) => /^#[\da-f]{3,8}$/i.test(color!)), "colors are hex")
  assert.equal(text(out), `Before.\n${source}`, "the code reads exactly as written, trailing newline included")
  assert.ok(!out.includes("<script>"), "markup in code stays text")
})

test("unknown languages and unlabelled blocks are left as they are", () => {
  for (const html of ['<pre><code class="language-not-a-language">x = 1\n</code></pre>', "<pre><code>plain\n</code></pre>", "<p>No code.</p>"])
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
