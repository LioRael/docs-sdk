import assert from "node:assert/strict"
import { test } from "node:test"
import { strFromU8, unzipSync } from "fflate"
import { compile, starter } from "../apps/web/content/pages/_parts/playground-compiler"
import {
  draftURL,
  examples,
  maxInput,
  readDraft,
  type Draft,
} from "../apps/web/content/pages/_parts/playground-model"

test("a playground share contains just the active draft and selected controls", () => {
  const link = new URL("https://docs.example/zh-CN/playground/?private=secret")
  const initial = examples("zh-CN")
  const draft: Draft = {
    text: "# 你好 🌱\n\n## C++ & π # /?",
    source: "markdown",
    framework: "react",
    packageManager: "pnpm",
  }
  const share = new URL(draftURL(link, draft, "agent"))
  assert.equal(share.search, "")
  assert.ok(!share.href.includes("secret"))
  assert.deepEqual(readDraft(share, initial), { ...draft, view: "agent" })
  share.hash = "draft=" + "x".repeat(maxInput + 1)
  assert.throws(() => readDraft(share, initial), /Oversized/)
})

test("playground starter preserves authored text separately from resolved portable pages", async () => {
  const draft: Draft = {
    text: examples("en").template,
    source: "template",
    framework: "react",
    packageManager: "bun",
  }
  const result = await compile(draft, "en")
  assert.equal(result.pages.length, 2)
  for (const page of result.pages) {
    assert.match(page.markdown, /bun add @ui-sdk\/react/)
    assert.doesNotMatch(page.markdown, /\{\{/)
  }
  const files = unzipSync(await starter(draft, result))
  assert.deepEqual(JSON.parse(strFromU8(files["playground.json"]!)), draft)
  assert.match(strFromU8(files["content/pages/index.md"]!), /template: controls/)
  assert.match(strFromU8(files["content/pages/guide/toggle.md"]!), /template: controls/)
  assert.ok(
    strFromU8(files["content/pages/controls.template.ts"]!).includes(JSON.stringify(draft.text)),
  )
  assert.equal(JSON.parse(strFromU8(files["package.json"]!)).scripts.dev, "docs dev")
  await assert.rejects(compile({ ...draft, text: "x".repeat(maxInput + 1) }, "en"), /Oversized/)
})
