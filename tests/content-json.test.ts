import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { parseContentJson, replaceContentJsonBlock, upgradeContentJson } from "@docs-sdk-dev/core/content-json"

test("native JSON edits preserve surrounding source including CRLF, escapes, Unicode and formatting", async () => {
  const source = (await readFile("examples/content/content/sources/help.json", "utf8")).replaceAll("\n", "\r\n")
    .replace("fragment:authentication", "fragment:🔑authentication")
  const parsed = parseContentJson(source)
  const range = parsed.ranges[1]!
  const expected = source.slice(range.start, range.end)
  assert.deepEqual(JSON.parse(expected), parsed.content.blocks[1])
  const replacement = '{ "type":"markdown", "blockId":"endpoint", "value":"Revised \\u0065ndpoint." }'
  const edit = { blockId: "endpoint", expected, replacement }
  const updated = replaceContentJsonBlock(source, edit)
  assert.equal(updated.source, source.slice(0, range.start) + replacement + source.slice(range.end))
  assert.deepEqual(updated.content.blocks[1], { type: "markdown", blockId: "endpoint", value: "Revised endpoint." })
  assert.throws(() => replaceContentJsonBlock(updated.source, edit), { code: "DOCS_EDIT_INVALID" })
  for (const candidate of [replacement + "," + replacement, replacement.replace("endpoint", "other")])
    assert.throws(() => replaceContentJsonBlock(source, { ...edit, replacement: candidate }), { code: "DOCS_EDIT_INVALID" })
})
test("native content requires strict JSON and reports duplicate decoded property names at their source line", () => {
  for (const source of ['{"schemaVersion":1,"blocks":[],}', '{"schemaVersion":1,/*x*/"blocks":[]}'])
    assert.throws(() => parseContentJson(source), { code: "DOCS_CONTENT_JSON" })
  assert.throws(() => parseContentJson('{"schemaVersion":1,"blocks":[{"type":"markdown","value":"a",\r\n"v\\u0061lue":"b"}]}', "help.json"),
    { code: "DOCS_CONTENT_JSON", location: { source: "help.json", line: 2 } })
})

test("nested JSON edits retain adjacent bytes, including escaped keys, numeric notation and siblings", () => {
  const source = '{"schemaVersion":1,"blocks":[{"type":"custom","blockId":"card","name":"demo","attrs":{"n":1.0,"items":[{"ti\\u0074le":"A","extra":true}]}}]}'
  const edit = { blockId: "card", path: ["attrs", "items", 0, "title"], expected: '"A"', replacement: '"新"' }
  assert.equal(replaceContentJsonBlock(source, edit).source, source.replace('"A"', '"新"'))
  for (const path of [["attrs", "items", 12], ["attrs", "items", "0"], ["missing"]])
    assert.throws(() => replaceContentJsonBlock(source, { ...edit, path }), { code: "DOCS_EDIT_INVALID" })
  assert.throws(() => replaceContentJsonBlock(source, { ...edit, path: ["blockId"], expected: '"card"' }), { code: "DOCS_EDIT_INVALID" })
})

test("native content reports the version or offending block at its own source line", () => {
  const file = "content/sources/help.json"
  const doc = (value: unknown) => JSON.stringify(value, null, 2)
  const check = (source: string, line: string, message: RegExp) => {
    const index = source.lastIndexOf(line)
    assert.notEqual(index, -1)
    assert.throws(() => parseContentJson(source, file), {
      code: "DOCS_CONTENT_JSON", message, location: { source: file, line: source.slice(0, index).split("\n").length },
    })
  }
  check(doc({ schemaVersion: 3, blocks: [] }), "3", /schemaVersion 3/)
  const good = { type: "markdown", value: "First", blockId: "first" }
  check(doc({ schemaVersion: 1, blocks: [good, { type: "unsupported" }] }), "{\n      \"type\": \"unsupported", /blocks\[1\]/)
  check(doc({ schemaVersion: 1, blocks: [good, good] }), '"first"', /Duplicate block ID "first"/)
  check(doc({ schemaVersion: 1, blocks: [good], parameters: { greeting: 42 } }), '"parameters"', /parameters/)
})

test("the help host reviews a complete native migration while preserving unrelated source bytes", async () => {
  const { reviewHelpUpgrade } = await import("../examples/content/src/help.ts")
  const old = (await readFile("examples/content/content/sources/help.json", "utf8")).replaceAll("\n", "\r\n")
  const upgraded = reviewHelpUpgrade(old)
  assert.equal(upgraded.source, old.replace('"attrs": "api:sessions/signIn"', '"attrs": {"entity":"api:sessions/signIn"}')
    .replace('a session." }', 'a session.", "version": 2 }'))
  assert.equal(reviewHelpUpgrade(upgraded.source).source, upgraded.source)
  const range = upgraded.ranges[1]!
  assert.deepEqual(JSON.parse(upgraded.source.slice(range.start, range.end)), upgraded.content.blocks[1])
})

test("nested upgrades visit only owned defaults and overrides and locate a failed migration", () => {
  const legacy = { type: "custom", name: "example", attrs: 6, version: 1 }
  const other = { type: "custom", name: "private", attrs: { nested: legacy } }
  const source = JSON.stringify({ schemaVersion: 1, blocks: [{ type: "slot", name: "intro", fallback: [legacy,
    { type: "include", target: "fragment:welcome", overrides: { nested: [other, legacy] } }] }], metadata: legacy }, null, 2)
    .replaceAll('"attrs": 6', '"attrs": 6.0')
  const schemas = new Map([["example", { version: 2, validate: () => true, migrations: new Map([[1, (value: unknown) => Number(value)]]) }]])
  const next = upgradeContentJson(source, schemas)
  assert.equal(next.source.match(/"version": 2/g)?.length, 2)
  assert.equal(next.source.replaceAll('"version": 2', '"version": 1'), source)
  const broken = next.source.replace('"version": 2', '"version": 3')
  assert.throws(() => upgradeContentJson(broken, schemas, "nested.json"), { code: "DOCS_BLOCK_SCHEMA",
    location: { source: "nested.json", line: broken.slice(0, broken.indexOf('"type": "custom"')).split("\n").length - 1 } })
})
