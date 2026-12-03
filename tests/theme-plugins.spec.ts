import { test, expect, type Page } from "@playwright/test"
import { cp, mkdir, mkdtemp, readFile, rm } from "node:fs/promises"
import { execFileSync } from "node:child_process"
import { extname, resolve } from "node:path"

let root: string
test.beforeAll(async () => {
  test.setTimeout(120_000)
  await mkdir(".docs-sdk", { recursive: true })
  root = await mkdtemp(resolve(".docs-sdk/theme-plugins-"))
  await cp(resolve("tests/fixtures/theme-plugins-site"), root, { recursive: true })
  execFileSync(process.execPath, [resolve("packages/cli/dist/cli.js"), "build", "--root", root])
})
test.afterAll(() => rm(root, { recursive: true, force: true }))

async function open(page: Page, path: string) {
  await page.route("http://localhost/**", async (request) => {
    const url = new URL(request.request().url())
    const file = resolve(
      root,
      "dist/site",
      "." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""),
    )
    const contentType = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" }[
      extname(file)
    ]
    try {
      await request.fulfill({ body: await readFile(file), contentType })
    } catch {
      await request.fulfill({ status: 404 })
    }
  })
  await page.goto("http://localhost" + path)
}

test("composed plugins add a dismissible banner and page actions while keeping soft navigation", async ({
  page,
}) => {
  await open(page, "/guide/start/")
  const banner = page.getByRole("region", { name: "Announcement" })
  await expect(banner).toContainText("Version 2 is out.")
  await expect(banner.getByRole("link", { name: "Read what changed" })).toHaveAttribute(
    "href",
    "/guide/next/",
  )
  await expect(page.locator("[data-docs-page-actions] button")).toHaveAccessibleName("Copy page")
  expect(
    await page.evaluate(() => document.documentElement.hasAttribute("data-docs-soft-navigation")),
  ).toBe(true)

  await page.evaluate(() => ((window as unknown as { marker: number }).marker = 1))
  await page.getByRole("link", { name: "the next step" }).click()
  await expect(page).toHaveURL(/\/guide\/next\/$/)
  expect(
    await page.evaluate(() => (window as unknown as { marker?: number }).marker),
    "no full reload",
  ).toBe(1)
  await expect(banner).toBeVisible()

  await banner.getByRole("button", { name: "Dismiss announcement" }).click()
  await expect(banner).toBeHidden()
  await expect(page.locator("main")).toBeFocused()
  await page.reload()
  await expect(page.locator("[data-docs-banner]")).toBeHidden()
  expect(await page.evaluate(() => localStorage.getItem("docs-banner:v2-launch"))).toBe("dismissed")
})

test("without scripts the banner shows without its dismiss control", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await open(page, "/guide/start/")
  await expect(page.getByRole("region", { name: "Announcement" })).toContainText(
    "Version 2 is out.",
  )
  await expect(page.locator("[data-docs-banner-dismiss]")).toBeHidden()
  await context.close()
})
