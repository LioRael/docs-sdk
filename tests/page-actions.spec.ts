import { test, expect, type Page } from "@playwright/test"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { execFileSync } from "node:child_process"
import { extname, resolve } from "node:path"

const placements = ["article-header", "outline"] as const
type Placement = (typeof placements)[number]
const roots = new Map<Placement, string>()
test.beforeAll(async () => {
  test.setTimeout(120_000)
  await mkdir(".docs-sdk", { recursive: true })
  for (const placement of placements) {
    const root = await mkdtemp(resolve(".docs-sdk/page-actions-"))
    roots.set(placement, root)
    await cp(resolve("tests/fixtures/page-actions-site"), root, { recursive: true })
    if (placement === "outline") {
      await writeFile(
        resolve(root, "site/theme.tsx"),
        `import { pageActionsTheme } from "@docs-sdk-dev/solid/page-actions"
import "@docs-sdk-dev/solid/page-actions.css"
export default pageActionsTheme({
  placement: "outline",
  url: "https://docs.example.test",
  labels: { en: { copyPage: "Copy Markdown" } },
})
`,
      )
    }
    execFileSync(process.execPath, [resolve("packages/cli/dist/cli.js"), "build", "--root", root])
  }
})
test.afterAll(() =>
  Promise.all([...roots.values()].map((root) => rm(root, { recursive: true, force: true }))),
)

async function open(page: Page, path: string, placement: Placement = "article-header") {
  const root = roots.get(placement)!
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

for (const placement of placements) {
  test(`${placement} actions copy the page's Markdown and keep soft navigation`, async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: "http://localhost",
    })
    await open(page, "/guide/start/", placement)
    const actions = page.locator("[data-docs-page-actions]")
    const inOutline = placement === "outline"
    const region = inOutline ? ".outline-actions" : "main"
    await expect(page.locator(region).locator(actions)).toBeVisible()
    if (inOutline) {
      await expect(
        page.locator("[data-docs-toc] + .outline-actions").locator(actions),
      ).toBeVisible()
      const existing = page.getByRole("link", { name: "Open as Markdown" })
      await expect(page.locator(".outline-actions").locator(existing)).toBeVisible()
      expect(await existing.evaluate((link) => getComputedStyle(link).borderTopWidth)).toBe("0px")
    }
    const prompt =
      "Read https://docs.example.test/content/guide/start/index.md so I can ask questions about it."
    await expect(actions.getByRole("link", { name: "Open in Claude" })).toHaveAttribute(
      "href",
      "https://claude.ai/new?q=" + encodeURIComponent(prompt),
    )
    for (const name of ["Open in ChatGPT", "Open in Claude"]) {
      const link = actions.getByRole("link", { name })
      const geometry = await link.evaluate((element) => {
        const center = (rect: DOMRect) => rect.y + rect.height / 2
        return {
          offset: Math.abs(
            center(element.querySelector("svg")!.getBoundingClientRect()) -
              center(element.querySelector("span")!.getBoundingClientRect()),
          ),
          border: getComputedStyle(element).borderTopWidth,
        }
      })
      expect(geometry.offset).toBeLessThanOrEqual(0.5)
      expect(geometry.border).toBe(inOutline ? "0px" : "1px")
    }
    // The button's name changes from "Copy page" to "Copied", so hold it by its place, not its name.
    const copy = actions.locator("button")
    await expect(copy).toHaveAccessibleName(inOutline ? "Copy Markdown" : "Copy page")
    await copy.click()
    await expect(copy).toHaveText("Copied")
    const markdown = await readFile(
      resolve(roots.get(placement)!, "dist/site/content/guide/start/index.md"),
      "utf8",
    )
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
}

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
