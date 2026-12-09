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
  const copy = actions.locator("button")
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
  expect(await page.evaluate(() => Reflect.get(window, "pageActionsLoaded"))).toBe(true)
  await checkClipboard("next")
})

test("without scripts the assistant link stays and Copy page, which needs one, is hidden", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await open(page, "/guide/start/")
  await expect(page.locator("[data-docs-copy-page]:visible")).toHaveCount(0)
  await expect(page.getByRole("link", { name: "Open in Claude" })).toBeVisible()
  await context.close()
})
