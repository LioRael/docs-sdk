import { test, expect, type Page } from "@playwright/test"
import { cp, mkdir, mkdtemp, readFile, rm } from "node:fs/promises"
import { execFileSync } from "node:child_process"
import { extname, resolve } from "node:path"
import { serveSite } from "@docs-sdk-dev/site/server"

let root: string
test.beforeAll(async () => {
  test.setTimeout(120_000)
  await mkdir(".docs-sdk", { recursive: true })
  root = await mkdtemp(resolve(".docs-sdk/theme-plugins-"))
  await cp(resolve("tests/fixtures/theme-plugins-site"), root, { recursive: true })
  execFileSync(process.execPath, [
    resolve("packages/cli/dist/cli.js"),
    "build",
    "--ssr",
    "--root",
    root,
  ])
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

test("a content image opens enlarged in a dialog and returns focus when closed; linked images keep their link", async ({
  page,
}) => {
  await open(page, "/guide/start/")
  const trigger = page.getByRole("button", { name: "Enlarge image: Request flow diagram" })
  await trigger.focus()
  await page.keyboard.press("Enter")
  const dialog = page.getByRole("dialog", { name: "Request flow diagram" })
  await expect(dialog).toBeVisible()
  await expect(dialog.locator("img")).toHaveAttribute("src", /\/diagram\.svg$/)
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
  await trigger.click()
  await dialog.getByRole("button", { name: "Close image" }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole("button", { name: /Linked logo/ })).toHaveCount(0)
  await expect(page.getByRole("link", { name: "Linked logo" })).toHaveAttribute(
    "href",
    "/guide/next/",
  )
})

test("Ask AI sends the question with the reading context and shows the answer with its sources", async ({
  page,
}) => {
  await open(page, "/guide/start/")
  const requests: unknown[] = []
  let answer: () => void = () => {}
  const answered = new Promise<void>((done) => (answer = done))
  await page.route("http://localhost/api/ask", async (request) => {
    requests.push(request.request().postDataJSON())
    await answered
    await request.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        answer: "Read the next page.\n\n<b>Not markup</b>",
        sources: [{ title: "Next", route: "/guide/next/" }],
      }),
    })
  })
  const button = page.getByRole("button", { name: "Ask AI" })
  await button.click()
  const dialog = page.getByRole("dialog", { name: "Ask the documentation" })
  await expect(dialog).toBeVisible()
  const question = dialog.getByRole("textbox", { name: "Your question" })
  await expect(question).toBeFocused()
  await question.fill("Where next?")
  await page.keyboard.press("Enter")
  await expect(dialog.getByText("Reading the documentation…")).toBeVisible()
  await expect(dialog.getByRole("button", { name: "Ask", exact: true })).toBeDisabled()
  answer()
  await expect(dialog.getByText("Read the next page.")).toBeVisible()
  await expect(dialog.getByText("<b>Not markup</b>")).toBeVisible()
  expect(requests).toEqual([{ question: "Where next?", context: expect.any(Object) }])
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await expect(button).toBeFocused()

  await button.click()
  await page.evaluate(() => ((window as unknown as { marker: number }).marker = 1))
  await dialog.getByRole("link", { name: "Next" }).click()
  await expect(page).toHaveURL(/\/guide\/next\/$/)
  await expect(dialog).toBeHidden()
  expect(
    await page.evaluate(() => (window as unknown as { marker?: number }).marker),
    "a source link keeps soft navigation",
  ).toBe(1)
  await expect(page.getByRole("button", { name: "Ask AI" })).toBeVisible()
})

test("Ask AI reports a failed answer", async ({ page }) => {
  await open(page, "/guide/start/")
  await page.route("http://localhost/api/ask", (request) => request.fulfill({ status: 502 }))
  await page.getByRole("button", { name: "Ask AI" }).click()
  const dialog = page.getByRole("dialog", { name: "Ask the documentation" })
  await dialog.getByRole("textbox", { name: "Your question" }).fill("Anything?")
  await dialog.getByRole("button", { name: "Ask", exact: true }).click()
  await expect(dialog.getByRole("alert")).toHaveText("No answer this time. Try again in a moment.")
  await expect(dialog.getByRole("button", { name: "Ask", exact: true })).toBeEnabled()
})

test("Twoslash shows types in code blocks without changing the code readers copy", async ({
  page,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: "http://localhost",
  })
  await open(page, "/guide/types/")
  const block = page.locator("pre[data-docs-twoslash]").first()
  await expect(block).toContainText("^ const greeting: string")
  await expect(block).not.toContainText("interface User")

  const tooltip = page.getByRole("tooltip")
  const user = block.locator('[data-docs-type="const user: User"]').first()
  await user.hover()
  await expect(tooltip).toHaveText("const user: User")
  await expect(user).toHaveAttribute("aria-describedby", "docs-code-tooltip")
  await page.keyboard.press("Escape")
  await expect(tooltip).toBeHidden()
  await block.locator('[data-docs-type="(property) User.name: string"]').first().hover()
  await expect(tooltip).toContainText("The name readers see.")
  await page.mouse.move(0, 0)
  await expect(tooltip).toBeHidden()

  // Keyboard readers reach the types through one Tab stop per block and move between identifiers with arrow keys.
  const identifiers = block.locator("[data-docs-type]")
  await block.focus()
  await page.keyboard.press("Tab")
  await expect(identifiers.first()).toBeFocused()
  await expect(block.locator('[data-docs-type][tabindex="0"]')).toHaveCount(1)
  await expect(tooltip).toHaveText((await identifiers.first().getAttribute("data-docs-type"))!)
  await page.keyboard.press("ArrowRight")
  await expect(identifiers.nth(1)).toBeFocused()
  await expect(identifiers.nth(1)).toHaveAttribute("aria-describedby", "docs-code-tooltip")
  await expect(tooltip).toContainText((await identifiers.nth(1).getAttribute("data-docs-type"))!)
  await page.keyboard.press("End")
  await expect(identifiers.last()).toBeFocused()
  await page.keyboard.press("Home")
  await expect(identifiers.first()).toBeFocused()
  await expect(identifiers.first()).toHaveAttribute("tabindex", "0")
  await page.keyboard.press("Escape")
  await expect(tooltip).toBeHidden()
  await expect(identifiers.first()).toBeFocused()
  await page.keyboard.press("Shift+Tab")
  await expect(block).toBeFocused()

  const trigger = block.locator('[data-docs-type=""]').filter({ hasText: "Ada" })
  await trigger.focus()
  await expect(tooltip).toContainText("A quoted name.")
  await expect(tooltip).toContainText("Example reader <Ada>.")
  await expect(tooltip.locator("code")).toHaveCount(0)
  await page.keyboard.press("Escape")
  await expect(trigger).toBeFocused()
  await expect(tooltip).toBeHidden()
  await page.keyboard.press("Enter")
  await expect(tooltip).toBeVisible()
  await page.keyboard.press("ArrowRight")
  await expect(tooltip).not.toContainText("Example reader")
  await page.keyboard.press("Escape")

  const failing = page.locator("pre[data-docs-twoslash]").nth(1)
  await expect(failing.locator("[data-docs-code-error]")).toHaveText("count")
  await expect(failing.locator('[data-docs-code-note="error"]')).toContainText(
    "Type 'string' is not assignable to type 'number'. (2322)",
  )
  await expect(page.locator("pre:not([data-docs-twoslash]) [data-docs-type]")).toHaveCount(0)

  await page.locator("figure", { has: block }).getByRole("button", { name: "Copy" }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'const user: User = { name: "Ada" }\nconst greeting = `Hello, ${user.name}`\n',
  )
})

test("a reader can tap a range and dismiss it on a narrow screen", async ({ browser }) => {
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 320, height: 640 } })
  try {
    await open(page, "/guide/types/")
    const trigger = page
      .locator('[data-docs-code-types] [data-docs-type=""]')
      .filter({ hasText: "Ada" })
    await trigger.tap()
    const tooltip = page.getByRole("tooltip")
    await expect(tooltip).toContainText("Example reader <Ada>.")
    const box = (await tooltip.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(320)
    await page.locator("h1").first().tap()
    await expect(tooltip).toBeHidden()
  } finally {
    await page.close()
  }
})

test("request-time Twoslash keeps its published annotations and pointer intent while the enhancer downloads", async ({
  page,
}) => {
  const server = await serveSite(root, { host: "127.0.0.1", port: 0 })
  let release!: () => void
  const download = new Promise<void>((resolve) => {
    release = resolve
  })
  const enhancer = /\/assets\/twoslash-[^/]+\.js$/
  await page.route(enhancer, async (route) => {
    await download
    await route.continue()
  })
  try {
    const request = page.waitForRequest(enhancer)
    const response = await page.goto(new URL("/guide/types/", server.url).href, {
      waitUntil: "domcontentloaded",
    })
    await request
    expect(response?.status()).toBe(200)
    const block = page.locator("pre[data-docs-twoslash]").first()
    await expect(block).toContainText("^ const greeting: string")
    await block.locator('[data-docs-type="const user: User"]').first().hover()
    release()
    await expect(page.getByRole("tooltip")).toHaveText("const user: User")
    await expect(block).toHaveAttribute("data-docs-code-types", "")
  } finally {
    release()
    await server.close()
  }
})

test("without scripts the banner shows without its dismiss control", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await open(page, "/guide/start/")
  await expect(page.getByRole("region", { name: "Announcement" })).toContainText(
    "Version 2 is out.",
  )
  await expect(page.locator("[data-docs-banner-dismiss]")).toBeHidden()
  await expect(page.getByRole("img", { name: "Request flow diagram" })).toBeVisible()
  await expect(page.getByRole("button", { name: /Enlarge image/ })).toHaveCount(0)
  await expect(page.locator("[data-docs-ask-ai-open]")).toBeHidden()
  await context.close()
})

test("a conventional client entry loads only when its plugin marker is present", async ({
  page,
}) => {
  await open(page, "/guide/next/")
  const marker = page.locator('[data-docs-plugin="reading-marker"]')
  await expect(marker).toHaveCount(0)
  await page.goto("http://localhost/guide/start/")
  await expect(marker).toHaveAttribute("data-mounted", "true")
})

test("the default theme keeps RTL reading within a narrow dark viewport", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.emulateMedia({ colorScheme: "dark" })
  await open(page, "/guide/locale/ar/arabic/")
  await expect(page.locator("html")).toHaveAttribute("lang", "ar")
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl")
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(20, 20, 20)")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("دليل التشغيل")
  const overflows = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  )
  expect(overflows).toBe(false)
})
