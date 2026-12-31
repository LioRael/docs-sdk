import { test, expect, type Page } from "@playwright/test"
import { cp, mkdir, mkdtemp, readFile, rm } from "node:fs/promises"
import { execFileSync } from "node:child_process"
import { extname, resolve } from "node:path"

let root: string
test.beforeAll(async () => {
  test.setTimeout(120_000)
  await mkdir(".docs-sdk", { recursive: true })
  root = await mkdtemp(resolve(".docs-sdk/page-actions-"))
  await cp(resolve("tests/fixtures/page-actions-site"), root, { recursive: true })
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

test("outline actions copy the current Markdown through soft navigation", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: "http://localhost",
  })
  await open(page, "/guide/start/")
  await expect(page.locator("[data-docs-toc] + .outline-actions:visible")).toBeVisible()
  const region = page.locator(".outline-actions:visible")
  const actions = region.locator("[data-docs-page-actions]")
  await expect(actions).toBeVisible()
  await expect(region.getByRole("link", { name: "Open as Markdown" })).toBeVisible()
  const copy = actions.locator("[data-docs-copy-page] button")
  await expect(copy).toHaveCSS("border-radius", "10px")
  await expect(copy).toHaveCSS("border-width", "0px")
  await copy.hover()
  await expect(copy).toHaveCSS("box-shadow", "none")
  // The measured rail can paint hover on a shared moving indicator instead of the button.
  await expect(copy).toHaveAttribute("data-hover-indicator-target", "")
  await expect(copy).toHaveCSS("outline-style", "none")
  await page.keyboard.press("Tab")
  await copy.focus()
  await expect(copy).toBeFocused()
  await expect(copy).toHaveCSS("outline-style", "none")
  expect(await copy.evaluate((button) => getComputedStyle(button, "::after").content)).toBe('""')
  await page.emulateMedia({ forcedColors: "active" })
  await expect(copy).toHaveCSS("outline-style", "solid")
  await page.emulateMedia({ forcedColors: "none" })
  const assistant = actions.getByRole("link", { name: "Open in Claude" })
  const row = (await assistant.boundingBox())!
  const icon = (await assistant.locator("svg").boundingBox())!
  expect(row.x + row.width - icon.x - icon.width).toBeLessThan(16)
  const checkClipboard = async (guide: string) => {
    await expect(copy).toHaveAccessibleName("Copy Markdown")
    await copy.click()
    await expect(copy).toHaveText("Copied")
    const markdown = await readFile(
      resolve(root, `dist/site/content/guide/${guide}/index.md`),
      "utf8",
    )
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(markdown)
  }
  await checkClipboard("start")
  await page.evaluate(() => Reflect.set(window, "pageActionsLoaded", true))
  await page.getByRole("link", { name: "the next step" }).click()
  await expect(page).toHaveURL(/\/guide\/next\/$/)
  expect(await page.evaluate(() => Reflect.get(window, "pageActionsLoaded") as unknown)).toBe(true)
  await checkClipboard("next")
})

test("Share copies the public route, recovers after failure and restores focus", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let denied = true
    Object.defineProperty(navigator, "clipboard", {
      value: {
        async writeText(value: string) {
          if (denied) {
            denied = false
            throw new Error("Denied")
          }
          document.body.dataset.copied = value
        },
      },
    })
  })
  await open(page, "/guide/start/?preview=secret#draft")
  const share = page.getByRole("button", { name: "Share", exact: true })
  await share.press("Enter")
  const dialog = page.getByRole("dialog", { name: "Share" })
  await expect(dialog).toContainText("https://docs.example.test/guide/start/")
  const copy = dialog.getByRole("button", { name: "Copy link" })
  await expect(copy).toBeFocused()
  await copy.press("Enter")
  const retry = dialog.getByRole("button", { name: "Copy failed" })
  await retry.click()
  await expect(dialog.getByRole("button", { name: "Copied" })).toBeVisible()
  await expect(page.locator("body")).toHaveAttribute(
    "data-copied",
    "https://docs.example.test/guide/start/",
  )
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await expect(share).toBeFocused()
  await page.getByRole("link", { name: "the next step" }).click()
  await expect(page).toHaveURL(/\/guide\/next\/$/)
  await share.click()
  await expect(dialog).toContainText("https://docs.example.test/guide/next/")
  await dialog.getByRole("button", { name: "Close" }).click()
  await expect(dialog).toBeHidden()
})
test("related link buttons do not inherit prose underlines", async ({ page }) => {
  await open(page, "/guide/start/")
  const button = page.getByRole("link", { name: "Project website" })
  await button.hover()
  await expect(button).toHaveCSS("text-decoration-line", "none")
  const proseLink = page.getByRole("link", { name: "the next step" })
  await proseLink.hover()
  await expect(proseLink).toHaveCSS("text-decoration-line", "underline")
})

test("without scripts the assistant link stays and Copy page, which needs one, is hidden", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await open(page, "/guide/start/")
  await expect(page.locator("[data-docs-share-page]:visible")).toHaveCount(0)
  await expect(page.locator("[data-docs-copy-page]:visible")).toHaveCount(0)
  await expect(page.getByRole("link", { name: "Open in Claude" })).toBeVisible()
  await context.close()
})

test("mobile places Markdown in the compact outline with or without headings", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, "/guide/start/")
  const outline = page.locator(".islands-compact-outline")
  const markdown = outline.getByRole("link", { name: "Open as Markdown" })
  await expect(markdown).toBeHidden()
  await outline.locator("summary").click()
  await expect(markdown).toHaveAttribute("href", "/content/guide/start/index.md")
  await expect(markdown).toBeVisible()

  await page.getByRole("link", { name: "the next step" }).click()
  await expect(page).toHaveURL(/\/guide\/next\/$/)
  await expect(outline.locator("summary")).toHaveText("On this page")
  await expect(outline.locator("[data-docs-toc]")).toHaveCount(0)
  await expect(outline.locator("[data-docs-open-markdown]")).toHaveAttribute(
    "href",
    "/content/guide/next/index.md",
  )
  await expect(markdown).toBeHidden()
  await outline.locator("summary").click()
  await expect(markdown).toBeVisible()
  await markdown.hover()
  await expect(markdown).toHaveCSS("text-decoration-line", "none")
  const row = (await markdown.boundingBox())!
  const icon = (await markdown.locator("svg").boundingBox())!
  expect(row.x + row.width - icon.x - icon.width).toBeLessThan(16)
  await outline.locator("summary").click()
  await expect(markdown).toBeHidden()
  await expect(page.locator("main [data-docs-open-markdown]")).toHaveCount(0)
})
