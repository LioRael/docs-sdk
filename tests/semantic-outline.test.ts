import assert from "node:assert/strict"
import test from "node:test"
import { defineOutline, outlineTree, semanticOutline } from "@docs-sdk-dev/reader"
import { pageOutline } from "@docs-sdk-dev/core/reader"

const document = {
  sections: [
    {
      id: "section",
      title: "Section",
      artifacts: [
        {
          headings: [
            { id: "install", depth: 2, text: "Install" },
            { id: "options", depth: 3, text: "Options" },
          ],
          outline: [
            {
              anchor: "endpoint",
              kind: "http/endpoint",
              text: "API endpoint",
              position: { index: 1, level: 3 },
            },
            {
              anchor: "response",
              kind: "http/response",
              text: "Success response",
              parent: "endpoint",
              position: { index: 1, level: 4 },
            },
          ],
        },
      ],
    },
  ],
}

test("outline views select, promote, group and sort canonical anchors", () => {
  const full = semanticOutline(document)
  assert.deepEqual(
    full.map(({ anchor, parent }) => [anchor, parent]),
    [
      ["section", undefined],
      ["install", "section"],
      ["endpoint", "install"],
      ["response", "endpoint"],
      ["options", "install"],
    ],
  )
  const view = defineOutline({
    exclude: ["section", "http/endpoint"],
    depth: [2, 6],
    filter: (entry) => entry.anchor !== "install",
    group: (entry) => (entry.kind.startsWith("http/") ? "API" : "Guide"),
    compare: (left, right) => right.text.localeCompare(left.text),
  })
  assert.deepEqual(
    semanticOutline(document, view).map(({ anchor, group, parent }) => [anchor, group, parent]),
    [
      ["response", "API", undefined],
      ["options", "Guide", undefined],
    ],
  )
  const compact = pageOutline(document)
  assert.deepEqual(
    compact.map(({ anchor }) => anchor),
    ["section", "install", "endpoint", "response"],
  )
  assert.equal(
    outlineTree(full)[0]!.children[0]!.children[0]!.children[0]!.entry.anchor,
    "response",
  )
})

test("a view cannot hide canonical anchor errors", () => {
  const invalid = structuredClone(document)
  invalid.sections[0]!.artifacts[0]!.outline[1]!.anchor = "install"
  assert.throws(() => semanticOutline(invalid, { include: [] }), { code: "DOCS_OUTLINE_INVALID" })
})
