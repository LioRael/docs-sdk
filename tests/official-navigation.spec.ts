import { test, expect, type Page } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { extname, resolve } from "node:path"

const origin = "http://localhost"
const output = "apps/web/dist/site"
const contentTypes: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
}

async function openSite(page: Page, path: string) {
  await page.route(origin + "/**", async (route) => {
    const url = new URL(route.request().url())
    const file = resolve(
      output,
      "." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""),
    )
    try {
      await route.fulfill({
        body: await readFile(file),
        contentType: contentTypes[extname(file)],
      })
    } catch {
      await route.fulfill({ status: 404 })
    }
  })
  await page.goto(origin + path)
}

test("the brand menu uses keyboard navigation and follows the current product through history", async ({
  page,
}) => {
  await openSite(page, "/get-started/introduction/?ctx.framework=react")
  const trigger = page.getByRole("button", { name: "Docs Site product" })
  await trigger.focus()
  await trigger.press("ArrowDown")
  const menu = page.getByRole("menu")
  const items = menu.getByRole("menuitem")
  await expect(items).toHaveCount(3)
  await expect(items.first()).toHaveAttribute("aria-current", "true")
  await expect(items.first()).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(menu).toBeHidden()
  await expect(trigger).toBeFocused()

  await trigger.press("ArrowDown")
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/framework\/overview\/\?ctx\.framework=react$/)
  const framework = page.getByRole("button", { name: "Docs Framework product" })
  const sections = page.getByRole("navigation", { name: "Documentation sections" })
  await expect(framework).toBeVisible()
  await expect(sections.getByRole("link", { name: "Overview" })).toHaveAttribute(
    "aria-current",
    "true",
  )
  await sections.getByRole("link", { name: "Guides" }).click()
  await expect(sections.getByRole("link", { name: "Guides" })).toHaveAttribute(
    "aria-current",
    "true",
  )
  const rail = page.locator(".nav-desktop")
  await expect(rail.getByRole("paragraph").filter({ hasText: /^Connect content$/ })).toBeVisible()
  await expect(rail.getByRole("paragraph").filter({ hasText: /^Customize$/ })).toBeVisible()
  const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" })
  await expect(breadcrumb.getByRole("link", { name: "Docs Framework" })).toHaveAttribute(
    "href",
    "/framework/overview/",
  )
  await expect(breadcrumb.getByText("Connect content", { exact: true })).toBeVisible()
  await page.goBack()
  await expect(sections.getByRole("link", { name: "Overview" })).toHaveAttribute(
    "aria-current",
    "true",
  )
  await page.goBack()
  await expect(trigger).toBeVisible()
  await page.goForward()
  await expect(framework).toBeVisible()
  await page.reload()
  await expect(framework).toBeVisible()
})

test("a mobile drawer exposes the active product's sections and their groups", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: "dark" })
  await openSite(page, "/sdk/reader/")
  const menu = page.getByRole("button", { name: "Menu", exact: true })
  await menu.click()
  const drawer = page.locator(".nav-mobile")
  await expect(drawer.getByRole("link", { name: "Reader", exact: true })).toHaveAttribute(
    "aria-current",
    "true",
  )
  await expect(drawer.getByText("Storage adapters", { exact: true })).toBeVisible()
  await drawer.getByRole("link", { name: "Linker", exact: true }).click()
  await expect(page).toHaveURL(/\/sdk\/linker\/$/)
  await expect(menu).toHaveAttribute("aria-expanded", "false")
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

  await page.goto(origin + "/framework/components/disclosure/tabs/")
  await expect(
    page.locator("main details > summary").filter({ hasText: "controls.solid.tsx" }),
  ).toBeVisible()
  await menu.click()
  await expect(menu).toHaveAttribute("aria-expanded", "true")
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test("native brand and section links remain available with JavaScript disabled", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  try {
    const page = await context.newPage()
    await openSite(page, "/sdk/reader-storage/")
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    const brand = page.locator("[data-docs-products-fallback]")
    await brand.locator("summary").click()
    const sdk = brand.getByRole("link", { name: /^Docs SDK/ })
    await expect(sdk).toHaveAttribute("aria-current", "true")
    await brand.getByRole("link", { name: /^Docs Site/ }).click()
    await expect(page).toHaveURL(/\/get-started\/introduction\/$/)
    await page.getByRole("link", { name: "Authoring", exact: true }).click()
    await expect(page).toHaveURL(/\/site\/authoring\/$/)
  } finally {
    await context.close()
  }
})

test("search announces the current product and can search across products", async ({ page }) => {
  await openSite(page, "/framework/overview/")
  await page.getByRole("button", { name: "Search", exact: true }).click()
  const scope = page.getByRole("button", { name: "Docs Framework", exact: true })
  await expect(scope).toHaveAttribute("aria-pressed", "true")
  const query = page.getByRole("combobox", { name: "Search query" })
  await query.fill("documentation lock")
  const outside = page
    .getByRole("option")
    .filter({ hasText: "Resolve installed documentation with Linker" })
  await expect(outside).toHaveCount(0)
  await scope.click()
  await expect(scope).toHaveAttribute("aria-pressed", "false")
  await expect(outside.first()).toBeVisible()
})

test("a framework presentation preference keeps the document and reading anchor", async ({
  page,
}) => {
  await openSite(page, "/reference/syntax/#native-and-hybrid-tsx")
  await page.getByRole("tab", { name: "React", exact: true }).click()
  await expect(page).toHaveURL(/\/reference\/syntax\/\?ctx\.framework=react#native-and-hybrid-tsx$/)
  await expect(page.getByRole("tab", { name: "React", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  )
  await expect(page.getByRole("button", { name: "Docs Site product" })).toBeVisible()

  await page.goto(origin + "/framework/hosts/")
  await expect(page.getByRole("tab", { name: "React", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  )
})

test("a reading agent can discover the product menu and follow a published product link", async ({
  page,
}) => {
  await openSite(page, "/get-started/introduction/?agent=1")
  await expect(page.getByRole("button", { name: "Docs Site product" })).toBeVisible()
  const result = await page.evaluate(async () => {
    const bridge = (
      window as unknown as {
        docsAgent: {
          snapshot(): { component: string; label: string }[]
          navigation: {
            list(): { href: string; label: string }[]
            open(href: string): { ok: boolean }
          }
        }
      }
    ).docsAgent
    const label = "Docs Site product"
    const menu = bridge.snapshot().find((component) => component.label === label)
    const product = bridge.navigation.list().find(({ label }) => label === "Docs Framework")
    return { label: menu?.label, opened: !!product && bridge.navigation.open(product.href).ok }
  })
  expect(result).toEqual({ label: "Docs Site product", opened: true })
  await expect(page.getByRole("button", { name: "Docs Framework product" })).toBeVisible()
})

test("an explicit product choice updates the neutral homepage entry", async ({ page }) => {
  await openSite(page, "/get-started/introduction/")
  await page.getByRole("button", { name: "Docs Site product" }).click()
  await page.getByRole("menuitem", { name: /Docs Framework/ }).click()
  await expect(page).toHaveURL(/\/framework\/overview\/$/)
  await page.goto(origin + "/")
  await expect(page.locator("[data-docs-resume-product]")).toHaveAttribute(
    "href",
    "/framework/overview/",
  )
  await page.goto(origin + "/sdk/overview/")
  await expect(page.getByRole("button", { name: "Docs SDK product" })).toBeVisible()
  await page.goto(origin + "/")
  await expect(page.locator("[data-docs-resume-product]")).toHaveAttribute(
    "href",
    "/framework/overview/",
  )
})

test("package installation shares remembered choices without saving an incoming URL", async ({
  page,
}) => {
  const path = "/framework/components/code/package-install/"
  await openSite(page, path)
  const commands = page.locator("main").getByRole("tablist").first()
  const pnpm = commands.getByRole("tab", { name: "pnpm", exact: true })
  await pnpm.click()
  await expect(page).toHaveURL(/\?pm=pnpm$/)
  await page.goto(origin + path + "?pm=bun")
  await expect(commands.getByRole("tab", { name: "Bun", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  )
  await page.goto(origin + path)
  await expect(pnpm).toHaveAttribute("aria-selected", "true")
})
