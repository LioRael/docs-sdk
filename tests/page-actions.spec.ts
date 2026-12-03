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

test("a theme composing pageActionsTheme copies the page's Markdown and keeps soft navigation", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: "http://localhost",
  })
  await open(page, "/guide/start/")
  const actions = page.locator("[data-docs-page-actions]")
  const prompt =
    "Read https://docs.example.test/content/guide/start/index.md so I can ask questions about it."
  await expect(actions.getByRole("link", { name: "Open in Claude" })).toHaveAttribute(
    "href",
    "https://claude.ai/new?q=" + encodeURIComponent(prompt),
  )
  await expect(actions.getByRole("link", { name: "Open in ChatGPT" })).toHaveCount(0)
  // The button's name changes from "Copy page" to "Copied", so hold it by its place, not its name.
  const copy = actions.locator("button")
  await expect(copy).toHaveAccessibleName("Copy page")
  await copy.click()
  await expect(copy).toHaveText("Copied")
  const markdown = await readFile(resolve(root, "dist/site/content/guide/start/index.md"), "utf8")
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(markdown)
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
  await expect(page.locator("[data-docs-page-actions]")).toHaveAttribute(
    "data-docs-markdown",
    "/content/guide/next/index.md",
  )
  await expect(page.locator("[data-docs-page-actions] button")).toBeVisible()
})

test("without scripts the assistant link stays and Copy page, which needs one, is hidden", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await open(page, "/guide/start/")
  await expect(page.locator("[data-docs-copy-page]")).toBeHidden()
  await expect(page.getByRole("link", { name: "Open in Claude" })).toBeVisible()
  await context.close()
})

test("the default theme offers no page actions", async () => {
  const html = await readFile(
    resolve(".docs-sdk/playground-tests/dist/site/guide/getting-started/index.html"),
    "utf8",
  )
  expect(html).not.toContain("data-docs-page-actions")
})
