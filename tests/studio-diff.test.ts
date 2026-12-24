import test from "node:test"
import assert from "node:assert/strict"
import { compareSource } from "../packages/site/assets/source-diff.ts"

test("Studio keeps unchanged paragraphs out of separate changes and tracks shifted line numbers", () => {
  const before = "# Guide\n\nSetup\n\nFirst paragraph.\n\nSecond paragraph.\n\nNext step.\n"
  const after =
    "# Guide\n\nNew intro.\n\nInstall\n\nFirst paragraph.\n\nSecond paragraph.\n\nLast step.\n"
  const changes = compareSource(before, after)
  assert.deepEqual(
    changes.map(({ beforeLine, afterLine, removed, added }) => [
      beforeLine,
      afterLine,
      removed,
      added,
    ]),
    [
      [3, 3, ["Setup"], ["New intro.", "", "Install"]],
      [9, 11, ["Next step."], ["Last step."]],
    ],
  )
  assert.equal(changes[1]?.contextBefore, "Second paragraph.")
})

test("Studio highlights intact grapheme clusters, versions, insertions and deletions", () => {
  for (const [original, replacement] of [
    ["👩🏽‍💻", "👩🏻‍💻"],
    ["e\u0301", "e\u0300"],
    ["", "已"],
    ["已", ""],
  ]) {
    const [change] = compareSource(`文档${original}更新`, `文档${replacement}更新`)
    assert.deepEqual(change?.inline, {
      prefix: "文档",
      removed: original,
      added: replacement,
      suffix: "更新",
    })
  }
  assert.deepEqual(compareSource("install sdk@1.0.0", "install sdk@1.1.0")[0]?.inline, {
    prefix: "install sdk@1.",
    removed: "0",
    added: "1",
    suffix: ".0",
  })
})

test("Studio can reconstruct each revision including repeated, blank and CRLF lines", () => {
  const samples = [
    null,
    "",
    "\n",
    "# 文档\n",
    "a\nb\na\n",
    "a\r\nb\r\na\r\n",
    "\nb\nb\na",
    "a\n\nb\n",
  ]
  for (const before of samples) {
    for (const after of samples) {
      const revised = before?.split("\n") ?? []
      const changes = compareSource(before, after)
      if (before === after) assert.deepEqual(changes, [])
      for (const change of changes) {
        const removed = revised.splice(change.afterLine - 1, change.removed.length, ...change.added)
        assert.deepEqual(removed, change.removed)
      }
      assert.deepEqual(revised, after?.split("\n") ?? [])
    }
  }
})

test("Studio bounds comparisons of large replacements and keeps all the changed lines", () => {
  const [change] = compareSource("start\n" + "a\n".repeat(5000), "start\n" + "b\n".repeat(5000))
  assert.equal(change?.beforeLine, 2)
  assert.equal(change?.removed.length, 5000)
  assert.equal(change?.added.length, 5000)
})
