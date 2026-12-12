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
