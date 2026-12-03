import { expect, test, type Page } from "@playwright/test"
import { resolve } from "node:path"

const base = "http://localhost"
const output = process.env.DOCS_OFFICIAL_TEST_OUTPUT ?? "apps/web/dist/site"
const components = "/framework/components/"
const codeBlock = components + "code/code-block/"

async function serveSite(page: Page) {
  await page.route(base + "/**", async (route) => {
    const { pathname } = new URL(route.request().url())
    const file = resolve(output, "." + pathname + (pathname.endsWith("/") ? "index.html" : ""))
    try {
      await route.fulfill({ path: file })
    } catch {
      await route.fulfill({ status: 404 })
    }
  })
}

test.beforeEach(async ({ page }) => {
  await serveSite(page)
})

test("the Code Block copies exact source and preserves collapsed and selected state", async ({
  context,
  page,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base })
  await page.goto(base + codeBlock)
  await page.getByRole("button", { name: "Run framework-code-block example" }).click()
  const demo = page.locator(".framework-demo")
  await expect(demo.locator("figcaption")).toContainText("retention.ts")
  const toggle = demo.getByRole("button", { name: "Toggle code visibility" })
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  await expect(demo.locator("pre")).toBeHidden()
  await demo.getByRole("button", { name: "Copy source" }).click()
  await expect(demo.getByRole("button", { name: "Copy source" })).toHaveAttribute(
    "data-copy-status",
    "copied",
  )
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "const days = 7\nconst dailyGB = 8\nconst storageGB = days * dailyGB",
  )
  await demo.getByRole("button", { name: "Show line 3" }).click()
  await expect(demo.locator('[data-line="3"]')).toHaveAttribute("data-selected", "")
  await expect(toggle).toHaveAttribute("aria-expanded", "true")
})

test("React and Next.js previews use the React example with manual keyboard activation", async ({
  page,
}) => {
  await page.goto(base + components + "disclosure/tabs/?ctx.framework=react")
  const demo = page.locator(".framework-demo")
  const reader = demo.getByRole("tab", { name: "Reader" })
  const author = demo.getByRole("tab", { name: "Author" })
  await expect(reader).toHaveAttribute("aria-selected", "true")
  await reader.focus()
  await reader.press("ArrowRight")
  await expect(author).toBeFocused()
  await expect(reader).toHaveAttribute("aria-selected", "true")
  await author.press("Enter")
  await expect(author).toHaveAttribute("aria-selected", "true")
  await expect(demo.getByRole("tabpanel")).toContainText("Edit a source page")

  await page.getByRole("tab", { name: "Next.js", exact: true }).click()
  await expect(page).toHaveURL(/ctx\.framework=next/)
  await expect(reader).toHaveAttribute("aria-selected", "true")
  await author.click()
  await expect(demo.getByText("Selected tab author")).toBeVisible()
})

test("feedback reports authorization, pending, rejection and a successful retry", async ({
  page,
}) => {
  await page.goto(base + components + "reading/feedback/")
  await page.getByRole("button", { name: "Run framework-feedback example" }).click()
  const demo = page.locator(".framework-demo")
  await expect(demo.getByRole("button", { name: "Report another page" })).toBeDisabled()
  const reject = demo.getByRole("checkbox", { name: "Reject writes" })
  await reject.press("Space")
  const submit = demo.getByRole("button", { name: "Helpful", exact: true })
  await submit.click()
  await expect(demo.getByText("Status pending")).toBeVisible()
  await expect(demo.getByText("Status error")).toBeVisible()
  await reject.press("Space")
  await submit.click()
  await expect(demo.getByText("Status sent")).toBeVisible()
  await expect(demo.getByLabel("Feedback event trace")).toHaveText(
    "idle → pending → error → pending → sent",
  )
})

test("search behavior reads the published index and exposes its real transitions", async ({
  page,
}) => {
  await page.goto(base + "/framework/behaviors/search/#createsearchstore")
  await page.getByRole("button", { name: "Run framework-search-trace example" }).click()
  const demo = page.locator(".framework-demo")
  await demo.getByRole("textbox", { name: "Search the current publication" }).fill("code block")
  const trace = demo.getByLabel("Search event trace")
  await expect(trace).toHaveText("idle → loading → ready")
  await demo.getByRole("button", { name: "Select first result" }).click()
  await expect(demo.locator("dt").filter({ hasText: "Selected route" }).locator("+ dd")).toHaveText(
    /^\/[^ ]+/,
  )
  await expect(demo.locator("dt").filter({ hasText: "History" }).locator("+ dd")).toHaveText(
    "code block",
  )
  await demo.getByRole("button", { name: "Clear", exact: true }).click()
  await expect(trace).toHaveText("idle → loading → ready → idle")
})

test("request preview reads the real manifest and a media preview restores focus", async ({
  page,
}) => {
  await page.goto(base + components + "references/api-request/")
  await page.getByRole("button", { name: "Run framework-api-request example" }).click()
  const demo = page.locator(".framework-demo")
  await demo.getByRole("button", { name: "Read manifest" }).click()
  await expect(demo.locator("output")).toContainText("200")
  await expect(demo.locator("pre")).toContainText("schemaVersion")

  await page.goto(base + components + "disclosure/media-zoom/")
  await page.getByRole("button", { name: "Run framework-media-zoom example" }).click()
  const trigger = page.getByRole("button", { name: "Enlarge app icon" })
  await trigger.click()
  await expect(page.getByRole("dialog", { name: "Docs SDK app icon" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog")).toBeHidden()
  await expect(trigger).toBeFocused()
})

test("component catalog and portable example copy are visible without JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  try {
    const page = await context.newPage()
    await serveSite(page)
    await page.goto(base + components + "catalog/")
    await expect(
      page.getByRole("link", { name: /Code Block — Display a named code source/ }),
    ).toBeVisible()
    await page.goto(base + "/zh-CN" + components + "catalog/")
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("组件目录")
    const localizedEntry = page.getByRole("link", { name: /Code Block — 展示带标题的代码/ })
    await expect(localizedEntry).toHaveAttribute("href", "/zh-CN" + codeBlock)
    await localizedEntry.click()
    await expect(page.getByRole("heading", { level: 2, name: "用法和源码" })).toBeVisible()
    await page.goto(base + codeBlock)
    await expect(page.getByText(/The retention\.ts example displays three lines/)).toBeVisible()
    await expect(
      page.locator("pre").filter({ hasText: "createCodeBlockBehavior" }).first(),
    ).toBeVisible()
  } finally {
    await context.close()
  }
})

test("the document and resource previews load data from the published revision", async ({
  page,
}) => {
  await page.goto(base + components + "document/document-content/")
  await page.getByRole("button", { name: "Run framework-document example" }).click()
  const document = page.locator(".framework-demo")
  await expect(document.getByRole("heading", { name: "Compose content primitives" })).toBeVisible()
  await expect(document.getByText(/Use published content for the body/)).toBeVisible()

  await page.goto(base + "/zh-CN" + components + "document/document-content/")
  await page.getByRole("button", { name: /framework-document/ }).click()
  await expect(document.getByRole("heading", { name: "组合内容基础部件" })).toBeVisible()
  await expect(document.getByText(/文档正文应使用已发布的内容/)).toBeVisible()

  await page.goto(base + components + "examples/resource-preview/#interactive-preview")
  const version = page.getByLabel("Published resource version")
  await expect(version).toHaveText(/Schema version \d+ · \d+ published documents/)
})

test("the official site shows Twoslash types and page actions from its opt-in plugins", async ({
  page,
}) => {
  await page.goto(base + "/site/appearance/")
  await expect(page.locator("[data-docs-page-actions]")).toContainText("Open in Claude")
  const demo = page.locator("pre[data-docs-twoslash]").filter({ hasText: "const config" })
  await expect(demo).toContainText("^ const config: DocsConfig")
  const target = demo.locator('[data-docs-type^="(alias) defineConfig"]').first()
  await target.scrollIntoViewIfNeeded()
  // Scroll first: the scroll a hover would cause hides the tooltip until the pointer moves again.
  await target.hover()
  await expect(page.getByRole("tooltip")).toContainText("defineConfig")
  await page.goto(base + "/zh-CN/site/appearance/")
  await expect(page.locator("[data-docs-page-actions]")).toContainText("在 Claude 中打开")
})
