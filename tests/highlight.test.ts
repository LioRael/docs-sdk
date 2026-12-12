import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { gzipSync } from "node:zlib"
import { highlightLine, pieceHtml } from "../packages/site/assets/highlight.ts"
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
  assert.match(out, /--docs-token-light:[^;"]+/)
  assert.match(out, /--docs-token-dark:[^;"]+/)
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

test("shared Site token pairs retain both colors without repeating inline CSS", async () => {
  const css = await readFile(new URL("../packages/web/styles/site.css", import.meta.url), "utf8")
  const palette = new Map(
    [
      ...css.matchAll(
        /\[data-docs-token="(\d+)"\]\s*\{\s*--docs-token-light: ([^;]+);\s*--docs-token-dark: ([^;]+);/g,
      ),
    ].map(([, key, light, dark]) => [key, `--docs-token-light:${light};--docs-token-dark:${dark}`]),
  )
  const source = "const demo = { label: 'hello', enabled: true } // comment"
  const html = '<pre><code class="language-ts">' + (source + "\n").repeat(64) + "</code></pre>"
  const classic = highlightHtml(html)
  const compact = highlightHtml(html, undefined, undefined, true, { sharedPalette: true })
  assert.match(compact, /data-docs-token="3">const\s*</)
  assert.equal(
    compact.replace(/data-docs-token="(\d+)"/g, (_, key) => `style="${palette.get(key)}"`),
    classic,
  )
  assert.ok(Buffer.byteLength(compact) < Buffer.byteLength(classic) * 0.65)
  assert.ok(gzipSync(compact).length < gzipSync(classic).length)

  const unknown = { text: "<fallback>", light: "#abcdef", dark: "#fedcba" }
  assert.equal(pieceHtml(unknown, unknown.text, true), pieceHtml(unknown))
})

test("adjacent code spans share markup only when both appearance modes match", () => {
  const a = { text: "export ", light: "#d73a49", dark: "#f97583" }
  const b = { ...a, text: "type " }
  const c = { ...a, text: "<&>", dark: "#b392f0" }
  const indent = { ...c, text: "  \t" }
  const html = highlightLine([indent, a, b, c], true)
  assert.ok(html.startsWith(indent.text + "<span"))
  assert.match(html, /data-docs-token="3">export type <\/span>/)
  assert.match(html, /--docs-token-dark:#b392f0[^>]*>&lt;&amp;&gt;</)
  assert.equal(text(html), indent.text + "export type <&>")
})

test("large listings retain the source and only defer plain, shared-palette syntax runs", () => {
  const code = 'export const label = "👋 你好 &amp; &lt;tag&gt;"\n'
  const fence = `<pre><code class="language-ts">${code.repeat(16)}</code></pre>`
  const html = fence.repeat(32)
  const compact = { sharedPalette: true, deferTokens: true }
  const render = (input: string) => highlightHtml(input, undefined, undefined, true, compact)
  const full = highlightHtml(html, undefined, undefined, true, { sharedPalette: true })
  const out = render(html)
  assert.equal(text(out), text(full))
  assert.equal(out.match(/data-docs-tokens=/g)?.length, 30)
  assert.equal(out.match(/data-highlighted/g)?.length, 2)
  assert.ok(out.length < full.length / 2)
  assert.ok(!out.includes("<tag>"))
  assert.doesNotMatch(render(fence), /data-docs-tokens=/)
  assert.match(render(fence.replace(code.repeat(16), code.repeat(480))), /data-docs-tokens=/)
  assert.doesNotMatch(full, /data-docs-tokens=/)
  assert.doesNotMatch(
    highlightHtml(
      html,
      undefined,
      { light: "github", dark: "github", lineNumbers: true },
      true,
      compact,
    ),
    /data-docs-tokens=/,
  )
})
