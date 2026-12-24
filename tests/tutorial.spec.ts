import { expect, test, type Locator, type Page } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { strFromU8, unzipSync } from "fflate"
import { tutorialGuide, tutorialSolution } from "@docs-sdk-dev/core/tutorial"
import { siteTutorial } from "../apps/web/content/examples/_shared/tutorial.js"
import { servePreview } from "../packages/site/src/dev.js"

let site: Awaited<ReturnType<typeof servePreview>>
test.beforeAll(async () => {
  site = await servePreview(resolve("apps/web"), { host: "127.0.0.1", port: 0 })
})
test.afterAll(async () => site?.close())

async function open(page: Page, zh = false) {
  await page.goto(new URL(zh ? "zh-CN/site/tutorial/" : "site/tutorial/", site.url).href)
  const panel = page.getByRole("region", {
    name: zh ? "编写一份站点手册" : "Write a site handbook",
  })
  await expect(panel).toBeVisible()
  await expect(panel.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0")
  // Copy controls inside the static solution have internal SVG IDs, not portable fragments.
  await expect(
    page.locator('[data-docs-component="SiteTutorial"] > [data-docs-code-frame]'),
  ).toHaveCount(0)
  return panel
}
const button = (panel: Locator, name: string) => panel.getByRole("button", { name, exact: true })
const draft = (page: Page) =>
  page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.includes("site-handbook")))
const progress = (panel: Locator, value: number) =>
  expect(panel.getByRole("progressbar")).toHaveAttribute("aria-valuenow", String(value))
const exercise = siteTutorial("en")
const [preview, build, links] = exercise.steps

test("a reader can complete a guide, navigate the preview, repair a link and take the exact draft home", async ({
  page,
  context,
}, info) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"])
  const panel = await open(page)
  const editor = panel.getByRole("textbox")
  await expect(editor).toHaveValue(exercise.files[preview!.file]!)
  await expect(panel.getByRole("tab")).toHaveCount(3)
  const width = await panel.evaluate((el) => el.getBoundingClientRect().width)
  expect((await editor.boundingBox())!.width).toBeGreaterThan(width * 0.85)
  await button(panel, "Check step").click()
  await expect(panel).toContainText("Use a second-level heading named Local preview.")
  await editor.fill(preview!.solution)
  await progress(panel, 1)
  await button(panel, "Next step →").click()
  await expect(editor).toHaveAccessibleName(build!.file)
  await button(panel, "Show solution").click()
  await button(panel, "Use solution").click()
  await progress(panel, 2)
  await button(panel, "Undo").click()
  await expect(editor).toHaveValue(exercise.files[build!.file]!)
  await progress(panel, 1)
  await editor.fill(build!.solution)
  await progress(panel, 2)
  await panel.getByRole("radio", { name: "Markdown" }).click()
  await button(panel, "Copy Markdown").click()
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain("dist/site")
  await panel.getByRole("radio", { name: "Preview" }).click()
  await button(panel, "Next step →").click()
  await editor.fill(links!.solution)
  await progress(panel, 3)
  const previewLink = panel.getByRole("link", { name: "Preview" })
  await previewLink.click()
  await expect(editor).toHaveAccessibleName(preview!.file)
  await expect(page).toHaveURL(/\/site\/tutorial\/$/)
  await editor.fill(preview!.solution.replace("Local preview", "Start here"))
  await progress(panel, 1)
  await button(panel, "Check step").click()
  await expect(panel).toContainText("Missing fragment /guide/preview/#local-preview")
  const edited = preview!.solution.replace("Local preview", "Start here [#local-preview]")
  await editor.fill(edited)
  await progress(panel, 3)
  await expect(panel).toContainText("All checks passed.")
  const downloading = page.waitForEvent("download")
  await panel.getByRole("button", { name: "Download project" }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe("site-handbook.zip")
  const output = info.outputPath(download.suggestedFilename())
  await download.saveAs(output)
  const files = unzipSync(await readFile(output))
  const expected = { ...tutorialSolution(exercise), [preview!.file]: edited }
  for (const [file, source] of Object.entries(expected))
    expect(strFromU8(files[file]!)).toBe(source)
  expect(strFromU8(files["tutorial.md"]!)).toBe(tutorialGuide(exercise, expected))
  expect(strFromU8(files["package.json"]!)).toContain('"build": "docs build"')
  expect(await draft(page)).toEqual([])
})

test("mobile readers opt in to storage, reload in the same language and can clear or reset progress", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.emulateMedia({ colorScheme: "dark" })
  const panel = await open(page, true)
  const editor = panel.getByRole("textbox")
  const saved = panel.getByRole("checkbox", { name: "在此设备保存进度" })
  await button(panel, "查看答案").click()
  await button(panel, "应用答案").click()
  await progress(panel, 1)
  await button(panel, "下一步 →").click()
  await editor.fill("# 构建站点\n\n未完成的练习")
  expect(await draft(page)).toEqual([])
  await saved.click()
  await expect(saved).toBeChecked()
  await expect.poll(() => draft(page)).toHaveLength(1)
  await page.reload()
  await expect(editor).toHaveValue("# 构建站点\n\n未完成的练习")
  await expect(panel.getByRole("tab", { name: "build.md" })).toHaveAttribute(
    "aria-selected",
    "true",
  )
  await progress(panel, 1)
  await expect(saved).toBeChecked()
  await saved.click()
  await expect(saved).not.toBeChecked()
  await expect.poll(() => draft(page)).toHaveLength(0)
  await button(panel, "重置此文件").click()
  await expect(editor).not.toHaveValue(/未完成的练习/)
  await button(panel, "撤销").click()
  await expect(editor).toHaveValue(/未完成的练习/)
  await saved.click()
  await button(panel, "重新开始").click()
  await button(panel, "取消").click()
  await expect(editor).toHaveValue(/未完成的练习/)
  await button(panel, "重新开始").click()
  await button(panel, "确认重置").click()
  await progress(panel, 0)
  await expect(saved).not.toBeChecked()
  await expect.poll(() => draft(page)).toHaveLength(0)
  await expect(editor).toHaveAccessibleName(preview!.file)
  expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1)
  const box = await editor.boundingBox()
  expect(box!.x + box!.width).toBeLessThan(360)
})

test("parameters and Markdown stay local, storage denial does not block edits or keyboard navigation", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw Error("denied")
      },
    }),
  )
  const external: string[] = []
  await page.route("https://remote.example/**", (route) => {
    external.push(route.request().url())
    return route.abort()
  })
  const panel = await open(page)
  const first = panel.getByRole("tab", { name: "preview.md" })
  await first.focus()
  await first.press("ArrowRight")
  await expect(panel.getByRole("tab", { name: "build.md" })).toBeFocused()
  await page.keyboard.press("Enter")
  const editor = panel.getByRole("textbox")
  await expect(editor).toHaveAccessibleName(build!.file)
  await editor.fill(
    "# Draft\n\n![remote](https://remote.example/draft.png)\n\n[Outside](https://remote.example/out)\n\nunique-draft-name",
  )
  const preview = panel.getByRole("region", { name: "Live preview" })
  await expect(preview).toContainText("unique-draft-name")
  await expect(preview.locator("img,script,a,iframe")).toHaveCount(0)
  await expect(panel.getByRole("alert")).toContainText("Local storage is unavailable")
  await expect(panel.getByRole("button", { name: "Download project" })).toBeEnabled()
  expect(external).toEqual([])
  expect(page.url()).not.toContain("unique-draft-name")
})

test("the optional request reads the live manifest without sending the draft", async ({ page }) => {
  const panel = await open(page)
  await panel.getByRole("textbox").fill("# Draft stays here\n\nprivate-note-from-editor")
  await expect(panel.getByRole("region", { name: "Live preview" })).toContainText(
    "private-note-from-editor",
  )
  const example = page.locator('[data-docs-component="SiteManifest"]')
  await example.scrollIntoViewIfNeeded()
  const read = example.getByRole("button", { name: "Read manifest" })
  await expect(read).toBeVisible()
  const [received] = await Promise.all([
    page.waitForResponse(new URL("/manifest.json", site.url).href),
    read.click(),
  ])
  expect(received.request().method()).toBe("GET")
  expect(received.request().postData()).toBeNull()
  expect(received.status()).toBe(200)
  const manifest = (await received.json()) as { buildRevision: string }
  expect(manifest.buildRevision).toMatch(/^[a-f0-9]{64}$/)
  await expect(example.locator("output")).toContainText("200")
  await expect(example.locator("pre")).toContainText(manifest.buildRevision)
  await expect(panel.getByRole("textbox")).toHaveValue(/private-note-from-editor/)
})

test("the portable projection contains each step and its actual reference answer", async ({
  browser,
}) => {
  const page = await browser.newPage({ javaScriptEnabled: false })
  try {
    for (const locale of ["en", "zh-CN"] as const) {
      await page.goto(
        new URL(locale === "en" ? "site/tutorial/" : "zh-CN/site/tutorial/", site.url).href,
      )
      const fallback = page.locator('[data-docs-component="SiteTutorial"]')
      for (const step of siteTutorial(locale).steps) {
        await expect(fallback).toContainText(step.file)
        await expect(fallback).toContainText(step.instruction)
        await expect(fallback).toContainText(step.solution.trim())
      }
      await expect(page.locator("main")).toContainText(
        "npx docs verify-guide tutorial.md --allow-execute",
      )
    }
  } finally {
    await page.close()
  }
})
