import { expect, test, type Page } from "@playwright/test"
import { resolve } from "node:path"
import { servePreview } from "../packages/site/src/dev.js"

let site: Awaited<ReturnType<typeof servePreview>>
const hosts = "/framework/hosts/"
const nextPreview = hosts + "next-native-preview/"
const selector = (page: Page) => page.getByRole("combobox", { name: "Framework", exact: true })
const article = (page: Page) => page.locator("main")

test.beforeAll(async () => {
  site = await servePreview(resolve("apps/web"), { host: "127.0.0.1", port: 0 })
})
test.afterAll(async () => site?.close())

async function choose(page: Page, framework: string) {
  await selector(page).click()
  await page.getByRole("option", { name: framework, exact: true }).click()
}

test("the official reading choice selects article, navigation, Markdown and share URL together", async ({
  page,
  browser,
}) => {
  await page.goto(new URL(hosts, site.url).href + "#quick-start")
  const header = page.getByRole("banner")
  await expect(header.getByRole("button", { name: "Language", exact: true })).toBeVisible()
  await expect(header.getByRole("combobox", { name: "Framework", exact: true })).toHaveText(
    "SolidJS",
  )
  await expect(article(page)).toContainText("--framework solid")
  await expect(article(page)).not.toContainText("--framework react")
  await expect(page.getByRole("link", { name: "Next.js native preview", exact: true })).toHaveCount(
    0,
  )

  await choose(page, "React")
  await expect(page).toHaveURL(/ctx\.framework=react#quick-start$/)
  await expect(article(page)).toContainText("--framework react")
  await expect(article(page)).not.toContainText("--framework solid")
  await expect(selector(page)).toBeFocused()
  const markdown = await article(page).getAttribute("data-docs-markdown")
  expect(markdown).toBeTruthy()
  const response = await page.request.get(new URL(markdown!, site.url).href)
  expect(response.ok()).toBeTruthy()
  expect(await response.text()).toContain("--framework react")
  expect(await response.text()).not.toContain("--framework solid")
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://docs-sdk.dev/framework/hosts/",
  )

  const shared = await browser.newPage()
  try {
    await shared.goto(page.url())
    await expect(article(shared)).toContainText("--framework react")
  } finally {
    await shared.close()
  }

  await page.goto(new URL(hosts, site.url).href)
  await expect(article(page)).toContainText("--framework react")
  await page.reload()
  await expect(selector(page)).toHaveText("React")
  await expect(article(page)).toContainText("--framework react")

  await choose(page, "Next.js")
  await expect(article(page)).toContainText("--framework next")
  const navigation = page.locator('[data-docs-nav="sidebar"]')
  await expect(navigation.getByRole("link", { name: "Next.js native preview" })).toBeVisible()
  await navigation.getByRole("link", { name: "Next.js native preview" }).click()
  await expect(page).toHaveURL(new RegExp(nextPreview))
  await expect(article(page)).toContainText("Next.js sends a Server Action request")
  await choose(page, "SolidJS")
  await expect(
    article(page).getByRole("status").filter({ hasText: "This document is available for" }),
  ).toBeVisible()
  await expect(article(page)).not.toContainText("Next.js sends a Server Action request")
  await expect(selector(page)).toHaveText("SolidJS")
})

test("a narrow viewport retains orthogonal language and framework choices", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(new URL("/zh-CN" + hosts + "?ctx.framework=react&pm=pnpm", site.url).href)
  const menu = page.getByRole("button", { name: "菜单", exact: true })
  await expect(page.getByRole("banner").getByRole("combobox", { name: "Framework" })).toBeHidden()
  await menu.click()
  const drawer = page.getByRole("navigation", { name: "文档导航", exact: true })
  await expect(drawer.getByRole("button", { name: "语言", exact: true })).toBeVisible()
  await expect(drawer.getByRole("combobox", { name: "Framework" })).toHaveText("React")
  await expect(article(page)).toContainText("--framework react")
  await choose(page, "Next.js")
  await expect(article(page)).toContainText("--framework next")
  const location = new URL(page.url())
  expect(location.pathname).toBe("/zh-CN" + hosts)
  expect(location.searchParams.get("pm")).toBe("pnpm")
  expect(location.searchParams.get("ctx.framework")).toBe("next")
  await page.goto(new URL("/sdk/overview/", site.url).href)
  await page.getByRole("button", { name: "Menu", exact: true }).click()
  await expect(selector(page)).toHaveText("Next.js")
})

test("official search follows framework availability", async ({ page }) => {
  await page.goto(new URL(hosts + "?ctx.framework=react", site.url).href)
  await expect(article(page)).toContainText("--framework react")
  const search = page.getByRole("button", { name: /^Search/ }).first()
  await search.click()
  const query = page.getByRole("combobox", { name: "Search query" })
  await query.fill("Next.js native preview")
  const result = page.getByRole("option").filter({ hasText: "Next.js native preview" })
  await expect(result).toHaveCount(0)
  await query.press("Escape")
  await choose(page, "Next.js")
  await expect(article(page)).toContainText("--framework next")
  await search.click()
  await query.fill("Next.js native preview")
  await expect(result.first()).toBeVisible()
})
