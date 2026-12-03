import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import {
  parseContentJson,
  replaceContentJsonBlock,
  upgradeContentJson,
} from "@docs-sdk-dev/core/content-json"

test("native JSON edits preserve surrounding source including CRLF, escapes, Unicode and formatting", async () => {
  const source = (await readFile("examples/content/content/sources/help.json", "utf8"))
    .replaceAll("\n", "\r\n")
    .replace("fragment:authentication", "fragment:🔑authentication")
  const parsed = parseContentJson(source)
  const range = parsed.ranges[1]!
  const expected = source.slice(range.start, range.end)
  assert.deepEqual(JSON.parse(expected), parsed.content.blocks[1])
  const replacement =
    '{ "type":"markdown", "blockId":"endpoint", "value":"Revised \\u0065ndpoint." }'
  const edit = { blockId: "endpoint", expected, replacement }
  const updated = replaceContentJsonBlock(source, edit)
  assert.equal(updated.source, source.slice(0, range.start) + replacement + source.slice(range.end))
  assert.deepEqual(updated.content.blocks[1], {
    type: "markdown",
    blockId: "endpoint",
    value: "Revised endpoint.",
  })
  assert.throws(() => replaceContentJsonBlock(updated.source, edit), { code: "DOCS_EDIT_INVALID" })
  for (const candidate of [
    replacement + "," + replacement,
    replacement.replace("endpoint", "other"),
  ])
    assert.throws(() => replaceContentJsonBlock(source, { ...edit, replacement: candidate }), {
      code: "DOCS_EDIT_INVALID",
    })
})
test("native content requires strict JSON and reports duplicate decoded property names at their source line", () => {
  for (const source of ['{"schemaVersion":1,"blocks":[],}', '{"schemaVersion":1,/*x*/"blocks":[]}'])
    assert.throws(() => parseContentJson(source), { code: "DOCS_CONTENT_JSON" })
  assert.throws(
    () =>
      parseContentJson(
        '{"schemaVersion":1,"blocks":[{"type":"markdown","value":"a",\r\n"v\\u0061lue":"b"}]}',
        "help.json",
      ),
    { code: "DOCS_CONTENT_JSON", location: { source: "help.json", line: 2 } },
  )
})

test("nested JSON edits retain adjacent bytes, including escaped keys, numeric notation and siblings", () => {
  const source =
    '{"schemaVersion":1,"blocks":[{"type":"custom","blockId":"card","name":"demo","attrs":{"n":1.0,"items":[{"ti\\u0074le":"A","extra":true}]}}]}'
  const edit = {
    blockId: "card",
    path: ["attrs", "items", 0, "title"],
    expected: '"A"',
    replacement: '"新"',
  }
  assert.equal(replaceContentJsonBlock(source, edit).source, source.replace('"A"', '"新"'))
  for (const path of [["attrs", "items", 12], ["attrs", "items", "0"], ["missing"]])
    assert.throws(() => replaceContentJsonBlock(source, { ...edit, path }), {
      code: "DOCS_EDIT_INVALID",
    })
  assert.throws(
    () => replaceContentJsonBlock(source, { ...edit, path: ["blockId"], expected: '"card"' }),
    { code: "DOCS_EDIT_INVALID" },
  )
})

test("native content reports the version or offending block at its own source line", () => {
  const file = "content/sources/help.json"
  const doc = (value: unknown) => JSON.stringify(value, null, 2)
  const check = (source: string, line: string, message: RegExp) => {
    const index = source.lastIndexOf(line)
    assert.notEqual(index, -1)
    assert.throws(() => parseContentJson(source, file), {
      code: "DOCS_CONTENT_JSON",
      message,
      location: { source: file, line: source.slice(0, index).split("\n").length },
    })
  }
  check(doc({ schemaVersion: 3, blocks: [] }), "3", /schemaVersion 3/)
  const good = { type: "markdown", value: "First", blockId: "first" }
  check(
    doc({ schemaVersion: 1, blocks: [good, { type: "unsupported" }] }),
    '{\n      "type": "unsupported',
    /blocks\[1\]/,
  )
  check(doc({ schemaVersion: 1, blocks: [good, good] }), '"first"', /Duplicate block ID "first"/)
  check(
    doc({ schemaVersion: 1, blocks: [good], parameters: { greeting: 42 } }),
    '"parameters"',
    /parameters/,
  )
})

test("the help host reviews a complete native migration while preserving unrelated source bytes", async () => {
  const { reviewHelpUpgrade } = await import("../examples/content/src/help.ts")
  const old = (await readFile("examples/content/content/sources/help.json", "utf8")).replaceAll(
    "\n",
    "\r\n",
  )
  const upgraded = reviewHelpUpgrade(old)
  assert.equal(
    upgraded.source,
    old
      .replace('"attrs": "api:sessions/signIn"', '"attrs": {"entity":"api:sessions/signIn"}')
      .replace('a session." }', 'a session.", "version": 2 }'),
  )
  assert.equal(reviewHelpUpgrade(upgraded.source).source, upgraded.source)
  const range = upgraded.ranges[1]!
  assert.deepEqual(
    JSON.parse(upgraded.source.slice(range.start, range.end)),
    upgraded.content.blocks[1],
  )
})

test("nested upgrades visit only owned defaults and overrides and locate a failed migration", () => {
  const legacy = { type: "custom", name: "example", attrs: 6, version: 1 }
  const other = { type: "custom", name: "private", attrs: { nested: legacy } }
  const source = JSON.stringify(
    {
      schemaVersion: 1,
      blocks: [
        {
          type: "slot",
          name: "intro",
          fallback: [
            legacy,
            { type: "include", target: "fragment:welcome", overrides: { nested: [other, legacy] } },
          ],
        },
      ],
      metadata: legacy,
    },
    null,
    2,
  ).replaceAll('"attrs": 6', '"attrs": 6.0')
  const schemas = new Map([
    [
      "example",
      {
        version: 2,
        validate: () => true,
        migrations: new Map([[1, (value: unknown) => Number(value)]]),
      },
    ],
  ])
  const next = upgradeContentJson(source, schemas)
  assert.equal(next.source.match(/"version": 2/g)?.length, 2)
  assert.equal(next.source.replaceAll('"version": 2', '"version": 1'), source)
  const broken = next.source.replace('"version": 2', '"version": 3')
  assert.throws(() => upgradeContentJson(broken, schemas, "nested.json"), {
    code: "DOCS_BLOCK_SCHEMA",
    location: {
      source: "nested.json",
      line: broken.slice(0, broken.indexOf('"type": "custom"')).split("\n").length - 1,
    },
  })
})

test("registered annotations upgrade inside authored cells and slots without visiting opaque attributes or host metadata", async () => {
  const { upgradeContentBlocks } = await import("@docs-sdk-dev/core/content")
  const mark = {
    type: "annotation",
    name: "same",
    attrs: "v1",
    version: 1,
    children: [{ type: "text", value: "📖" }],
  }
  const cell = { type: "table", align: [null], rows: [[[{ type: "strong", children: [mark] }]]] }
  const quote = {
    type: "blockquote",
    blocks: [{ type: "list", ordered: false, items: [{ blocks: [cell] }] }],
  }
  const opaque = { type: "custom", name: "same", attrs: mark }
  const source = JSON.stringify(
    {
      schemaVersion: 1,
      blocks: [
        {
          type: "slot",
          name: "intro",
          fallback: [
            { type: "include", target: "fragment:other", overrides: { detail: [quote, opaque] } },
          ],
        },
      ],
      host: mark,
    },
    null,
    2,
  ).replaceAll("\n", "\r\n")
  const schemas = {
    annotations: new Map([
      [
        "same",
        {
          version: 2,
          validate: (v: unknown) => v === "v2",
          migrations: new Map([[1, () => "v2"]]),
        },
      ],
    ]),
  }
  const next = upgradeContentJson(source, schemas, "nested.json")
  assert.equal(
    next.source,
    source.replace('"attrs": "v1"', '"attrs": "v2"').replace('"version": 1', '"version": 2'),
  )
  const previous = parseContentJson(source).content
  assert.deepEqual(upgradeContentBlocks(previous, schemas), next.content)
  assert.deepEqual(previous, JSON.parse(source))
  assert.equal(upgradeContentJson(next.source, schemas).source, next.source)
  const future = source.replace('"version": 1', '"version": 3')
  assert.throws(() => upgradeContentJson(future, schemas, "nested.json"), {
    code: "DOCS_BLOCK_SCHEMA",
    location: {
      source: "nested.json",
      line: future.slice(0, future.indexOf('"type": "annotation"')).split("\r\n").length - 1,
    },
  })
})

test("review the blog's legacy tag annotation without touching its publication metadata or formatted label", async () => {
  const { reviewTagUpgrade } = await import("../examples/blog/src/archive.ts")
  const file = "examples/blog/posts/seedlings.json"
  const old = await readFile(file, "utf8")
  const next = reviewTagUpgrade(old, file)
  assert.equal(
    next.source,
    old
      .replace('"attrs": "Shade"', '"attrs": {"tag":"Shade"}')
      .replace('"afternoon shade" }] }', '"afternoon shade" }], "version": 2 }'),
  )
  assert.equal(reviewTagUpgrade(next.source, file).source, next.source)
})

test("whole-document migration adds durable root addresses while preserving other source bytes", async () => {
  const { projectContent } = await import("@docs-sdk-dev/core/content")
  const { upgradeContentJsonDocument } = await import("@docs-sdk-dev/core/content-json")
  const original =
    '{"blocks":[{"type":"markdown","value":"Spring 🌱"},\r\n {"blockId":"block-1","type":"markdown","value":"Later"}],"schemaVersion":1.0,"host":1e2}'
  const next = upgradeContentJsonDocument(original)
  assert.equal(
    next.source,
    original
      .replace('{"type"', '{"blockId":"block-2","type"')
      .replace('"schemaVersion":1.0', '"schemaVersion":2'),
  )
  assert.equal(upgradeContentJsonDocument(next.source).source, next.source)
  assert.throws(() => parseContentJson(original.replace("1.0,", "2,"), "spring.json"), {
    code: "DOCS_CONTENT_JSON",
    location: { source: "spring.json", line: 1 },
  })
  for (const source of [original, next.source]) {
    const blocks = parseContentJson(source).content.blocks.filter(
      (block) => block.type === "markdown",
    )
    const projected = projectContent({ schemaVersion: 1, blocks })
    assert.equal(projected.markdown, "Spring 🌱\n\nLater")
    assert.match(projected.html, /<p>Spring 🌱<\/p>\n<p>Later<\/p>/)
  }
})
