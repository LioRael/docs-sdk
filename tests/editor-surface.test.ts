import assert from "node:assert/strict"
import test from "node:test"

test("the neutral editor surface can be imported without a browser renderer", async () => {
  assert.equal(typeof globalThis.document, "undefined")
  const { mountDocumentSurface } = await import("../packages/editor/assets/headless.ts")
  assert.equal(typeof mountDocumentSurface, "function")
})

test("the editor only maps literal source and complete undecorated code fences", async () => {
  const { pageEditorialSpans } = await import("@docs-sdk-dev/core/internal/page-source")
  const source = [
    "# Title",
    "",
    "A wrapped",
    "paragraph with `get({x})` and [a link](/path/).",
    "",
    "Keep {{version}} intact.",
    "",
    "<Callout>",
    "",
    "A nested paragraph.",
    "",
    "</Callout>",
    "",
    "~~~ts title=demo.ts",
    "const n = 42",
    "~~~",
    "",
    "```ts twoslash",
    "const n = 42",
    "```",
    "",
    "```mermaid",
    "graph TD",
    "```",
    "",
    "```js",
    "unterminated",
  ].join("\r\n")
  const { prose, fences } = pageEditorialSpans(source, source.indexOf("A wrapped"), "example.mdx")
  assert.deepEqual(
    prose.map((p) => p.line),
    [3],
  )
  assert.equal(prose[0]?.inline?.find((part) => part.mark === "inlineCode")?.value, "get({x})")
  assert.equal(prose[0]?.inline?.find((part) => part.mark === "link")?.linkSuffix, "](/path/)")
  assert.deepEqual(
    fences.map((fence) => source.slice(...fence.range)),
    ["~~~ts title=demo.ts\r\nconst n = 42\r\n~~~"],
  )
})

test("only single-line quotes and literal list labels receive source ranges", async () => {
  const { pageEditorialSpans } = await import("@docs-sdk-dev/core/internal/page-source")
  const body = [
    "> Keep ~~this~~",
    "",
    "> {{skip}}",
    "",
    "> two",
    "> lines",
    "",
    "- [ ] First",
    "  - [x] Nested",
    "",
    "Protected {{value}}",
    "",
    "- Parent",
    "  - **Rich item**",
  ].join("\r\n")
  const { prose, listItems } = pageEditorialSpans(body, 0, "start.md")
  assert.deepEqual(
    prose.map((p) => body.slice(...p.blockRange)),
    ["> Keep ~~this~~"],
  )
  assert.equal(prose[0]?.quote, true)
  assert.equal(prose[0]?.inline?.at(-1)?.mark, "delete")
  assert.deepEqual(
    listItems.map((p) => body.slice(...p.range)),
    ["First", "Nested"],
  )
  const mdx = pageEditorialSpans("> Skip\n\n- [ ] First", 0, "start.mdx")
  assert.deepEqual(mdx.prose, [])
  assert.deepEqual(mdx.listItems, [])
})

test("pair scopes use native offsets and leave escaped or incomplete punctuation alone", async () => {
  const { textPairs } = await import("../packages/editor/assets/paired-input.ts")
  const scopes = (text: string) =>
    Array.from(textPairs(text), ([open, close]) => text.slice(open, close + 1))
  assert.deepEqual(scopes("📖《说明「a (b)」》"), ["(b)", "「a (b)」", "《说明「a (b)」》"])
  assert.deepEqual(scopes('3) \\(literal) [incomplete (line\nbreak) "ok"'), ['"ok"'])
  assert.deepEqual(scopes("([)]"), [])
})

test("CJK typing respects local script, incomplete code, URLs and numeric prefixes", async () => {
  const { cjkPunctuation } = await import("../packages/editor/assets/cjk-input.ts")
  for (const [key, expected] of [
    [",", "，"],
    [".", "。"],
    [":", "："],
    [";", "；"],
    ["!", "！"],
    ["?", "？"],
  ] as const) {
    for (const text of ["「测试」", "例（かな）", "한글", "𠮷"]) {
      assert.equal(cjkPunctuation(text, text.length, key), expected)
    }
    assert.equal(cjkPunctuation("中文", 0, key), expected)
    for (const text of ["中文 English", "https://example.org/测试", "`中文", "12", "中文\\"]) {
      assert.equal(cjkPunctuation(text, text.length, key), undefined)
    }
  }
  assert.equal(cjkPunctuation("1项目", 1, "."), undefined)
  assert.equal(cjkPunctuation("图片png", 2, "."), undefined)
  assert.equal(cjkPunctuation("测试", 2, ",paste"), undefined)
  assert.equal(cjkPunctuation("他说：", 3, '"'), "“")
  assert.equal(cjkPunctuation("“测试”", 3, '"'), "”")
  assert.equal(cjkPunctuation("‘测试", 3, "'"), "’")
  assert.equal(cjkPunctuation("don't", 3, "'"), undefined)
  assert.equal(cjkPunctuation("3中文", 1, '"'), undefined)
})

test("editor objects preserve raw destinations, literal cells and opening fences", async () => {
  const { pageEditorialSpans } = await import("@docs-sdk-dev/core/internal/page-source")
  const { writeImage } = await import("../packages/editor/assets/media-source.ts")
  const { writeFenceSource } = await import("../packages/editor/assets/fenced-code.ts")
  const input = [
    "# Title",
    "",
    "![A \\[label\\]](<img (1).jpg> 'Photo')",
    "",
    "Mixed ![icon](example.png) text",
    "",
    "| **Key** | Value |",
    "| --- | :---: |",
    "| a\\|b | x |",
    "",
    "| A | B |",
    "| --- | --- |",
    "| {{id}} | name |",
    "",
    "~~~math",
    "x^2",
    "~~~",
    "",
  ].join("\r\n")
  const spans = pageEditorialSpans(input, input.indexOf("!["), "test.md")
  assert.equal(spans.images?.length, 1)
  const picture = spans.images![0]!
  assert.equal(writeImage(input, picture, "A [label]", "Photo"), undefined)
  assert.equal(
    writeImage(input, picture, "New [alt]", "Photo"),
    "![New \\[alt\\]](<img (1).jpg> 'Photo')",
  )
  assert.equal(writeImage(input, picture, picture.alt, ""), "![A \\[label\\]](<img (1).jpg>)")
  assert.equal(spans.tables?.length, 1)
  assert.equal(spans.tables![0]!.rows[0]![0]!.locked, true)
  assert.equal(spans.tables![0]!.rows[1]![0]!.value, "a|b")
  const formula = spans.fences[0]!
  assert.equal(formula.math, true)
  assert.equal(writeFenceSource(input, formula, "~~~\nx"), "~~~~math\r\n~~~\r\nx\r\n~~~~")
})
