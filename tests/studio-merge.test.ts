import test from "node:test"
import assert from "node:assert/strict"
import { mergeSource } from "../packages/site/assets/studio-merge.ts"

test("merge separate edits against the original lines, including changes before a deletion", () => {
  const original = "# Title\r\n\r\nOnce\r\nTwice\r\nAgain\r\n"
  const mine = "# Title\r\n\r\nAnother\r\nOnce\r\nAgain\r\n"
  const disk = "# Introduction\r\n\r\nOnce\r\nTwice\r\nDone"
  const merged = "# Introduction\r\n\r\nAnother\r\nOnce\r\nDone"
  assert.equal(mergeSource(original, mine, disk).resolve(), merged)
  assert.equal(mergeSource(original, disk, mine).resolve(), merged)
  assert.equal(mergeSource("a\nb", "a\nx\nb", "A\nB").resolve(), undefined)
  assert.equal(mergeSource("a\nb", "a\nx\nb", "a\nB").resolve(), "a\nx\nB")
})

test("each conflict requires a choice, and manual resolutions preserve empty and deleted lines", () => {
  const merge = mergeSource("a\nb\nc\nd\ne", "a\nc\none\ne\n", "a\nB\nc\ntwo\ne\n")
  assert.deepEqual(
    merge.conflicts.map(({ line, mine, disk }) => [line, mine, disk]),
    [
      [2, [], ["B"]],
      [4, ["one"], ["two"]],
    ],
  )
  assert.equal(merge.resolve(), undefined)
  assert.equal(merge.resolve(["mine"]), undefined)
  assert.equal(merge.resolve(["mine", "disk"]), "a\nc\ntwo\ne\n")
  assert.equal(merge.resolve(["disk", "mine"]), "a\nB\nc\none\ne\n")
  assert.equal(merge.resolve([{ lines: [""] }, { lines: ["甲", "乙"] }]), "a\n\nc\n甲\n乙\ne\n")
})

test("resolve overlapping ranges once, without duplicating identical insertions", () => {
  const original = "a\nb\nc\nd\ne"
  const mine = "top\na\nB\nc\nD\ne"
  const disk = "top\na\nX\ne"
  const merge = mergeSource(original, mine, disk)
  assert.deepEqual(merge.conflicts, [
    { line: 2, original: ["b", "c", "d"], mine: ["B", "c", "D"], disk: ["X"] },
  ])
  assert.equal(merge.resolve(["mine"]), mine)
  assert.equal(merge.resolve(["disk"]), disk)
  assert.equal(mergeSource(original, mine, "other\n" + original).resolve(), undefined)
})

test("merging with a clean or identical copy keeps exact bytes, even with a bounded diff", () => {
  const sources = [
    "",
    "a\n",
    "\r\n",
    "\n\n\n",
    "🧑🏻‍💻",
    "# 你好\r\n一\r\n",
    "a\nb\n".repeat(2000),
    "新版\n".repeat(3000),
  ]
  for (const original of sources) {
    for (const edited of sources) {
      assert.equal(mergeSource(original, edited, original).resolve(), edited)
      assert.equal(mergeSource(original, original, edited).resolve(), edited)
      assert.equal(mergeSource(original, edited, edited).resolve(), edited)
    }
  }
})
