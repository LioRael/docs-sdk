import assert from "node:assert/strict"
import test from "node:test"

test("the neutral editor surface can be imported without a browser renderer", async () => {
  assert.equal(typeof globalThis.document, "undefined")
  const { mountDocumentSurface } = await import("@docs-sdk-dev/editor/internal/headless")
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
  const { textPairs } = await import("../packages/editor/src/paired-input.ts")
  const scopes = (text: string) =>
    Array.from(textPairs(text), ([open, close]) => text.slice(open, close + 1))
  assert.deepEqual(scopes("📖《说明「a (b)」》"), ["(b)", "「a (b)」", "《说明「a (b)」》"])
  assert.deepEqual(scopes('3) \\(literal) [incomplete (line\nbreak) "ok"'), ['"ok"'])
  assert.deepEqual(scopes("([)]"), [])
})

test("CJK typing respects local script, incomplete code, URLs and numeric prefixes", async () => {
  const { cjkPunctuation } = await import("../packages/editor/src/cjk-input.ts")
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
  const { writeImage } = await import("../packages/editor/src/media-source.ts")
  const { writeFenceSource } = await import("../packages/editor/src/fenced-code.ts")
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

test("document tools map nested literal leaves without exposing attributes, code blocks or value bindings", async () => {
  const { documentBlocks } = await import("@docs-sdk-dev/core/internal/page-source")
  const source = [
    "---",
    'title: "Private metadata"',
    "---",
    "",
    "## Guide",
    "",
    '<Callout type="note" title="Private title">',
    "",
    'Use [**the *north* gate**](/private "Link title") and `map.id`.',
    "",
    "</Callout>",
    "",
    "<Tabs>",
    '<Tab value="one">',
    "",
    "First **choice**.",
    "",
    "</Tab>",
    '<Tab value="two">',
    "",
    "Second choice.",
    "",
    "</Tab>",
    "</Tabs>",
    "",
    "~~~js",
    "const secret=1",
    "~~~",
    "",
    "Leave {{version}} alone.",
    "",
    "<Custom>",
    "",
    "Outside the grant.",
    "",
    "</Custom>",
    "",
    "Plain text.",
  ].join("\r\n")
  const blocks = documentBlocks(source, "example.mdx")
  assert.deepEqual(
    blocks.map((b) => b.kind),
    ["h2", "component", "component", "paragraph"],
  )
  assert.doesNotMatch(JSON.stringify(blocks), /private|value=|secret|version|Outside/i)
  assert.deepEqual(blocks[1]?.runs.find((r) => r.text === "north")?.path, [
    "Callout",
    "part1",
    "link",
    "strong",
    "emphasis",
  ])
  assert.deepEqual(blocks[2]?.runs.at(-1)?.path, ["Tabs", "part2", "Tab", "part1"])
  assert.deepEqual(blocks[1]?.children?.[0]?.runs.find((r) => r.text === "north")?.path, [
    "link",
    "strong",
    "emphasis",
  ])
  const tabs = blocks[2]?.children
  assert.equal(tabs?.length, 2)
  assert.deepEqual(
    tabs?.[1]?.children?.[0]?.runs.map((r) => r.text),
    ["Second choice."],
  )
  for (const { runs } of blocks)
    for (const { text, from, to } of runs)
      assert.equal(source.slice(from, to).replaceAll("`", ""), text)
  assert.ok(blocks[3]!.index > blocks[2]!.index + 1)
  assert.deepEqual(
    documentBlocks('# Page\n\n:::restricted{access="team"}\n\nPrivate\n\n:::', "example.md"),
    [],
  )
})

test("document tools expose registered component text and only opted-in literal choices", async () => {
  const { documentBlocks } = await import("@docs-sdk-dev/core/internal/page-source")
  const registry = new Map([
    [
      "Card",
      {
        name: "Card",
        slots: ["Lead"],
        props: {
          tone: { type: "string" as const, editable: true, values: ["light", "dark"] },
          private: { type: "string" as const, values: ["secret"] },
        },
      },
    ],
  ])
  const source = [
    "# Heading",
    "",
    "<Card private='secret' tone='light'>",
    "",
    "<Card.Lead>",
    "",
    "**Heading**",
    "",
    "</Card.Lead>",
    "",
    "- One",
    "  - Nested",
    "",
    "</Card>",
    "",
    "| Top | Left |",
    "| --- | --- |",
    "| Here | There |",
    "",
    "Visit <Card private='secret'>the *town*</Card>.",
    "",
    "<Unknown>",
    "",
    "Hidden",
    "",
    "</Unknown>",
    "",
    "> Quoted",
    "",
    "1. Start",
    "2. End",
    "",
    "<Card {...props} />",
  ].join("\r\n")
  const blocks = documentBlocks(source, "sample.mdx", registry)
  assert.deepEqual(
    blocks.map((b) => b.kind),
    ["component", "table", "paragraph", "blockquote", "list"],
  )
  assert.doesNotMatch(JSON.stringify(blocks), /secret|private|Hidden|props/)
  assert.deepEqual(blocks[0]?.runs[0]?.choices, ["light", "dark"])
  assert.deepEqual(blocks[0]?.runs[1]?.path, ["Card", "part1", "slot", "Lead", "part1", "strong"])
  assert.equal(blocks[0]?.runs.at(-1)?.text, "Nested")
  for (const block of blocks)
    for (const run of block.runs) assert.equal(source.slice(run.from, run.to), run.text)
  assert.deepEqual(documentBlocks('<Card tone="dark" />', "sample.mdx"), [])
  assert.deepEqual(
    documentBlocks("<Card private={getValue()}>Hidden</Card>", "sample.mdx", registry),
    [],
  )
})

test("document plans preserve CRLF and reject cycles, duplicate moves, empty owners and implicit deletions", async () => {
  const { documentBlocks } = await import("@docs-sdk-dev/core/internal/page-source")
  const { destinations, documentCandidate, disclose } =
    await import("../packages/editor/src/document-blocks.ts")
  const a = 'Read [**this**](/original "Title").'
  const source = [
    "# Test",
    "",
    '<Callout type="note">',
    "",
    a,
    "",
    "Keep me.",
    "",
    "</Callout>",
    "",
    '<Callout type="warning">',
    "",
    "Stop.",
    "",
    "</Callout>",
  ].join("\r\n")
  const parse = async (value: string) => ({
    source: value,
    blocks: documentBlocks(value, "route.mdx"),
  })
  const roots = (await parse(source)).blocks
  const children = roots[0]!.children!
  const path = [0]
  const target = { path: [1], label: "Second" }
  assert.deepEqual(
    destinations(roots, [roots[0]!]).map((t) => t.path),
    [[1]],
  )
  const before = children.map((b, i) => ({ origin: i + 1, ...disclose(b) }))
  const [first, second] = before
  const moves = [{ block: first!, position: "end" as const }]
  const move = { before, after: [second!], moves, removed: [] }
  const valid = await documentCandidate(source, roots, path, children, move, target, parse)
  assert.equal(
    valid.source,
    source.replace(a + "\r\n\r\n", "").replace("Stop.", "Stop.\r\n\r\n" + a),
  )
  await assert.rejects(
    documentCandidate(source, roots, path, children, move, { path, label: "Self" }, parse),
    /destination/,
  )
  await assert.rejects(
    documentCandidate(source, roots, path, children, { ...move, after: before }, target, parse),
    /original/,
  )
  await assert.rejects(
    documentCandidate(source, roots, path, children, { ...move, after: [] }, target, parse),
    /Unreviewed/,
  )
  await assert.rejects(
    documentCandidate(
      source,
      roots,
      path,
      children,
      { ...move, after: [], removed: [2] },
      target,
      parse,
    ),
    /at least one/,
  )
  await assert.rejects(
    documentCandidate(source, roots, path, children, move, target, (s) =>
      parse(s.replace("Keep me.", "Other.")),
    ),
    /structure/,
  )
})

test("a plan exchanges singleton children without exposing ancestors as move targets", async () => {
  const { documentBlocks } = await import("@docs-sdk-dev/core/internal/page-source")
  const { disclose, sourcePaths, documentCandidate } =
    await import("../packages/editor/src/document-blocks.ts")
  const source =
    '# Page\n\n<Callout type="note">\n\nOne.\n\n</Callout>\n\n<Callout type="warning">\n\nTwo.\n\n</Callout>'
  const parse = async (source: string) => ({
    source,
    blocks: documentBlocks(source, "example.mdx"),
  })
  const roots = (await parse(source)).blocks
  const selected = roots.map((r) => r.children![0]!)
  assert.throws(() => sourcePaths(roots, [roots[0]!, selected[0]!]), /disjoint/)
  const before = selected.map((block, i) => ({ origin: i + 1, ...disclose(block) }))
  const targets = roots.map((_, i) => ({ path: [i], label: String(i + 1) }))
  const moves = before.map((block, i) => ({ block, position: "end" as const, destination: 2 - i }))
  const change = { before, after: [], removed: [], moves }
  const swapped = await documentCandidate(source, roots, [], selected, change, targets, parse)
  assert.equal(
    swapped.source,
    source.replace(/One\.|Two\./g, (word) => (word === "One." ? "Two." : "One.")),
  )
  await assert.rejects(
    documentCandidate(source, roots, [], selected, change, targets.slice(0, 1), parse),
    /destination/,
  )
  await assert.rejects(
    documentCandidate(source, roots, [], selected, change, [...targets].reverse(), parse),
    /destination/,
  )
  await assert.rejects(
    documentCandidate(
      source,
      roots,
      [],
      selected,
      { ...change, moves: [moves[0]!], after: [before[1]!] },
      targets,
      parse,
    ),
    /at least one/,
  )
})

test("document plans round-trip reviewed nesting on links and new paragraphs without changing the shell", async () => {
  const { documentBlocks } = await import("@docs-sdk-dev/core/internal/page-source")
  const { disclose, documentCandidate } = await import("../packages/editor/src/document-blocks.ts")
  const parse = async (source: string) => ({
    source,
    blocks: documentBlocks(source, "example.mdx"),
  })
  const source = '# Route\r\n\r\nRead [map](/private "Title") and `code`.'
  const { blocks } = await parse(source)
  const original = { origin: 1, ...disclose(blocks[0]!) }
  const before = [original]
  for (const path of [
    ["strong", "emphasis", "delete"],
    ["strong", "delete", "emphasis"],
    ["emphasis", "strong", "delete"],
    ["emphasis", "delete", "strong"],
    ["delete", "strong", "emphasis"],
    ["delete", "emphasis", "strong"],
  ]) {
    const link = {
      ...original,
      runs: original.runs.map((r) => (r.text === "map" ? { ...r, path: ["link", ...path] } : r)),
    }
    const added = { origin: 0, kind: "paragraph", created: "2.1", runs: [{ text: "A * B", path }] }
    const draft = await documentCandidate(
      source,
      blocks,
      [],
      blocks,
      { before, after: [link, added] },
      undefined,
      parse,
    )
    assert.ok(draft.source.includes('](/private "Title") and `code`.\r\n\r\n'))
    assert.deepEqual(draft.blocks[0]?.runs[1]?.path, ["link", ...path])
    assert.deepEqual(draft.blocks[1]?.runs[0]?.path, path)
    assert.equal(draft.blocks[1]?.runs[0]?.text, "A * B")
  }
  for (const [text, path] of [
    ["map", ["link", "strong", "strong"]],
    ["map", ["link", "strong", "custom"]],
    ["code", ["inlineCode", "emphasis"]],
  ] as const) {
    const runs = original.runs.map((r) => (r.text === text ? { ...r, path: [...path] } : r))
    await assert.rejects(
      documentCandidate(
        source,
        blocks,
        [],
        blocks,
        { before, after: [{ ...original, runs }] },
        undefined,
        async () => assert.fail("invalid formatting reached the compiler"),
      ),
      /format/i,
    )
  }
})

test("extra emphasis inside a protected strong mark preserves its original delimiters", async () => {
  const { documentBlocks } = await import("@docs-sdk-dev/core/internal/page-source")
  const { disclose, documentCandidate } = await import("../packages/editor/src/document-blocks.ts")
  const parse = async (source: string) => ({
    source,
    blocks: documentBlocks(source, "example.mdx"),
  })
  for (const [outer, inner] of [
    ["**", "_"],
    ["__", "*"],
  ] as const) {
    const source = "# Route\n\n[" + outer + "map" + outer + "](/private)"
    const { blocks } = await parse(source)
    const original = { origin: 1, ...disclose(blocks[0]!) }
    const runs = [{ text: "map", path: ["link", "strong", "emphasis"] }]
    const draft = await documentCandidate(
      source,
      blocks,
      [],
      blocks,
      { before: [original], after: [{ ...original, runs }] },
      undefined,
      parse,
    )
    assert.equal(draft.source, source.replace("map", inner + "map" + inner))
  }
})
