import test from "node:test"
import assert from "node:assert/strict"
import { pageActions } from "@docs-sdk-dev/web/page-actions"

test("a public page offers Copy page and assistant links that name its absolute Markdown URL", () => {
  const actions = pageActions({
    markdown: "/content/guide/a/index.md",
    absoluteMarkdown: "https://docs.example/content/guide/a/index.md",
  })
  assert.deepEqual(
    actions.map((action) => action.id),
    ["copy", "chatgpt", "claude"],
  )
  assert.deepEqual(actions[0], { id: "copy", kind: "copy", markdown: "/content/guide/a/index.md" })
  const prompt = encodeURIComponent(
    "Read https://docs.example/content/guide/a/index.md so I can ask questions about it.",
  )
  assert.equal(
    actions[1]!.kind === "link" && actions[1]!.href,
    "https://chatgpt.com/?hints=search&q=" + prompt,
  )
  assert.equal(actions[2]!.kind === "link" && actions[2]!.href, "https://claude.ai/new?q=" + prompt)
})

test("assistants need an absolute URL, private pages offer nothing, and the theme chooses the actions", () => {
  assert.deepEqual(
    pageActions({ markdown: "/content/a/index.md" }).map((action) => action.id),
    ["copy"],
  )
  assert.deepEqual(
    pageActions({ absoluteMarkdown: "https://docs.example/content/a/index.md" }),
    [],
    "no published Markdown, no actions",
  )
  assert.deepEqual(
    pageActions({ markdown: "/m.md", absoluteMarkdown: "https://x/m.md", targets: ["claude"] }).map(
      (action) => action.id,
    ),
    ["claude"],
  )
})

test("Share needs a public page and omits credentials, queries and fragments", () => {
  const options = { markdown: "/m.md", targets: ["share"] as const }
  for (const pageUrl of [
    undefined,
    "/a/",
    "data:text/html,hello",
    "https://user:password@example.org/",
  ])
    assert.deepEqual(pageActions({ ...options, pageUrl }), [])
  const pageUrl = "https://example.org/docs/zh-CN/a/?draft=1#private"
  assert.deepEqual(pageActions({ targets: ["share"], pageUrl }), [])
  assert.deepEqual(pageActions({ ...options, pageUrl }), [
    { kind: "share", id: "share", url: "https://example.org/docs/zh-CN/a/" },
  ])
})
