import { expect, test, type Page } from "@playwright/test"
import { appendFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { serveDev, type DevServer } from "../packages/site/src/dev.ts"

const filler = Array.from(
  { length: 60 },
  (_, index) => `Paragraph ${index + 1} keeps this page long enough to scroll.`,
).join("\n\n")

let root: string
let dev: DevServer
let guide: string

test.beforeEach(async () => {
  await mkdir(".docs-sdk", { recursive: true })
  root = await mkdtemp(resolve(".docs-sdk/dev-hot-update-"))
  guide = resolve(root, "content/pages/guide")
  await mkdir(guide, { recursive: true })
  await writeFile(resolve(root, "package.json"), '{"type":"module"}')
  await writeFile(
    resolve(guide, "live.mdx"),
    `# Live page

${filler}

<Accordions>
<Accordion title="More options">
Hidden until opened. [Read the other page](/guide/other/)
</Accordion>
</Accordions>

${filler}
`,
  )
  await writeFile(resolve(guide, "other.md"), "# Other page\n\nThe other page.\n")
  dev = await serveDev(root, { port: 0, host: "127.0.0.1", log() {} })
})

test.afterEach(async ({ page }) => {
  await page.close()
  await dev?.close()
  await rm(root, { recursive: true, force: true })
})

const build = (page: Page) =>
  page.locator('meta[name="docs-build"]').getAttribute("content", { timeout: 1000 })
const marked = (page: Page) =>
  page.evaluate(() => (window as unknown as { docsMarker?: boolean }).docsMarker === true)

test("an edit updates the open page in place and keeps scroll, focus and open accordions", async ({
  page,
}) => {
  test.setTimeout(120_000)
  await page.goto(new URL("/guide/live/", dev.url).href)
  const trigger = page.getByRole("button", { name: "More options" })
  await trigger.click()
  await expect(trigger).toHaveAttribute("aria-expanded", "true")
  const link = page.getByRole("link", { name: "Read the other page" })
  await link.focus()
  const article = page.locator("main")
  await article.evaluate((element) => {
    ;(window as unknown as { docsMarker: boolean }).docsMarker = true
    element.scrollTo(0, 900)
  })
  const scroll = await article.evaluate((element) => [element.scrollLeft, element.scrollTop])
  expect(scroll[1]).toBe(900)
  const before = await build(page)

  const updated = dev.next()
  await appendFile(resolve(guide, "live.mdx"), "\nAppended live text.\n")
  expect((await updated).type).toBe("built")
  await expect(page.getByText("Appended live text.")).toHaveCount(1)
  await expect.poll(() => build(page)).not.toBe(before)
  expect(await marked(page), "the document was not reloaded").toBe(true)
  await expect(trigger).toHaveAttribute("aria-expanded", "true")
  await expect(link).toBeFocused()
  await expect
    .poll(() => article.evaluate((element) => [element.scrollLeft, element.scrollTop]))
    .toEqual(scroll)

  // The updated page keeps navigating in place.
  await link.click()
  await expect(page).toHaveURL(/\/guide\/other\/$/)
  await expect(page.getByRole("heading", { name: "Other page" })).toBeVisible()
  expect(await marked(page), "soft navigation still works after an update").toBe(true)

  // A build that leaves the displayed page's HTML unchanged neither fetches nor remounts it.
  await page.evaluate(() => {
    document.querySelector("main h1")!.setAttribute("data-kept", "")
  })
  const requests: string[] = []
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/guide/other/") requests.push(request.url())
  })
  const checked = page.waitForResponse((response) => response.url().includes("/__docs/changed"))
  const next = dev.next()
  await appendFile(resolve(guide, "live.mdx"), "\nAnother edit elsewhere.\n")
  expect((await next).type).toBe("built")
  expect(await (await checked).json()).toMatchObject({ changed: false })
  await dev.settled()
  await page.waitForTimeout(200)
  await expect(page.locator("main h1[data-kept]")).toHaveCount(1)
  expect(requests).toEqual([])
  expect(await marked(page)).toBe(true)
})

test("a stylesheet-only edit restyles the open page without reloading it", async ({ page }) => {
  test.setTimeout(120_000)
  // Serve the fixture again with a project stylesheet the Site bundles through its theme module.
  await dev.close()
  await mkdir(resolve(root, "site"))
  const stylesheet = resolve(root, "site/accent.css")
  await writeFile(stylesheet, "main h1 { color: rgb(13, 47, 83) }\n")
  await writeFile(resolve(root, "site/theme.tsx"), 'import "./accent.css"; export default {}')
  dev = await serveDev(root, { port: 0, host: "127.0.0.1", log() {} })
  await page.goto(new URL("/guide/live/", dev.url).href)
  const heading = page.getByRole("heading", { level: 1, name: "Live page" })
  await expect(heading).toHaveCSS("color", "rgb(13, 47, 83)")
  await page.evaluate(() => {
    ;(window as unknown as { docsMarker: boolean }).docsMarker = true
  })
  const sheets = () =>
    page.evaluate(() =>
      Array.from(document.querySelectorAll('link[rel="stylesheet"]'), (link) =>
        link.getAttribute("href"),
      ),
    )
  const before = { build: await build(page), sheets: await sheets() }

  await writeFile(stylesheet, "main h1 { color: rgb(120, 20, 40) }\n")
  // A stylesheet edit misses the Web build cache, so this build runs Vite again.
  await expect(heading).toHaveCSS("color", "rgb(120, 20, 40)", { timeout: 30_000 })
  await expect.poll(() => build(page)).not.toBe(before.build)
  expect(await marked(page), "the document was not reloaded").toBe(true)
  // The rebuilt stylesheet replaced the old one rather than stacking on top of it.
  const after = await sheets()
  expect(after).toHaveLength(before.sheets.length)
  expect(before.sheets.filter((href) => !after.includes(href))).toHaveLength(1)
})

test("a page the Site cannot update in place reloads after a build", async ({ page }) => {
  test.setTimeout(120_000)
  const response = await page.goto(new URL("/guide/missing/", dev.url).href)
  expect(response?.status()).toBe(404)
  await page.evaluate(() => {
    ;(window as unknown as { docsMarker: boolean }).docsMarker = true
  })
  const reloaded = page.waitForEvent("load")
  await appendFile(resolve(guide, "other.md"), "\nEdited.\n")
  await reloaded
  expect(await marked(page)).toBe(false)
})
