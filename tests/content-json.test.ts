import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { parseContentJson, replaceContentJsonBlock } from "@docs-sdk-dev/core/content-json"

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
