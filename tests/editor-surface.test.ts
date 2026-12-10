import assert from "node:assert/strict"
import test from "node:test"

test("the neutral editor surface can be imported without a browser renderer", async () => {
  assert.equal(typeof globalThis.document, "undefined")
  const { mountDocumentSurface } = await import("../packages/editor/assets/document-surface.ts")
  assert.equal(typeof mountDocumentSurface, "function")
})
