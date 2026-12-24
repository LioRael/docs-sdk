import { expect, type Page } from "@playwright/test"
import { authoringTest } from "./fixtures/authoring.ts"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { execFileSync } from "node:child_process"
import { serveStudio } from "../packages/cli/dist/studio.js"
import { createProject as createStarter } from "../packages/create/src/index.ts"
import { buildClient } from "../packages/site/src/workbench-compile.ts"

const source =
  "# Start\n\nInstall the SDK.\n\n```sh\nnpm install orchard@1.0.0\n```\n\nUse `Query.from` to choose a collection.\n"
const config = 'export default {site:{title:"Orchard"}}\n'

type ProjectOptions = {
  permissions?: boolean
  markdown?: string
  second?: boolean
  basePath?: string
  ssr?: boolean
  custom?: boolean
  mixedBaseline?: boolean
}

async function createProject(root: string, options: ProjectOptions) {
  const { permissions = false, markdown = source } = options
  const file = join(root, "content/pages/guide/start.md")
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Studio",
        "-c",
        "user.email=test@example.com",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { cwd: root },
    )
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(file, markdown)
  if (options.second || options.mixedBaseline)
    await writeFile(join(root, "content/pages/guide/next.md"), "# Next page\n\nSecond paragraph.\n")
  await writeFile(
    join(root, "docs.config.ts"),
    options.mixedBaseline
      ? `import { defineSource } from "@docs-sdk-dev/core/sources"
export default { collections: [{ id: "auto",
    from: defineSource({ load: () => ({ records: [{ id: "news", title: "Generated news", data: {} }] }) }), template: {
      id: "article", source: "docs.config.ts", sections: [{ id: "body", build: () => ({ markdown: "News item" }) }] } }] }`
      : options.custom
        ? 'const site = {title:"Orchard"}\nexport default {site: {...site, navigation:{views:{sidebar:[]}}}}'
        : options.basePath
          ? 'export default {site:{title:"Orchard", url:' +
            JSON.stringify("https://orchard.example" + options.basePath) +
            "}}"
          : config,
  )
  await writeFile(join(root, "package.json"), '{"name":"orchard","version":"1.0.0"}')
  await writeFile(join(root, "api.ts"), "export interface Query { from:string }")
  git("init", "-q")
  git("add", ".")
  git("commit", "-qm", "original")
  if (options.mixedBaseline) {
    execFileSync(process.execPath, [resolve("packages/cli/dist/cli.js"), "build", "--root", root], {
      stdio: "pipe",
    })
    await writeFile(
      join(root, "content/pages/guide/next.md"),
      "# Next page\n\nUpdated paragraph.\n",
    )
  }
  await writeFile(join(root, "package.json"), '{"name":"orchard","version":"1.1.0"}')
  await writeFile(join(root, "api.ts"), "export interface Query { collection:string }")
  if (permissions) {
    const command = [process.execPath, "-e", "process.exit(17)"]
    await writeFile(
      join(root, "docs.autopilot.json"),
      JSON.stringify({
        schemaVersion: 1,
        mode: "sdk",
        include: ["content"],
        agent: { command },
        checks: [command],
      }),
    )
  }
  const server = await serveStudio(root, {
    port: 0,
    ssr: options.ssr,
    agent: permissions,
    allowExecute: permissions,
    log() {},
  })
  return { root, file, server, url: new URL("/__docs/studio", server.url).href }
}

type Project = Awaited<ReturnType<typeof createProject>>
const test = authoringTest.extend<{ startStudio: (options?: ProjectOptions) => Promise<Project> }>({
  async startStudio({ root, page }, use) {
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    let project: Project | undefined
    try {
      await use(async (options = {}) => {
        project = await createProject(root, options)
        return project
      })
    } finally {
      await page.close()
      await project?.server.close()
      expect(errors).toEqual([])
    }
  },
})
test.describe.configure({ timeout: 120_000 })

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true })
const tools = (page: Page) => page.getByRole("dialog", { name: "Studio", exact: true })
const tab = (page: Page, name: string | RegExp) =>
  tools(page).getByRole("tab", { name, exact: true })
const sourceEditor = (page: Page) => tools(page).getByRole("textbox", { name: "Page source" })
const newRun = (page: Page) => page.getByRole("dialog", { name: "Run Autopilot" })
async function studio(page: Page) {
  await button(page, "Exit Edit mode").waitFor({ timeout: 20000 })
  await button(page, "Studio").click()
  await expect(tab(page, "Page")).toBeVisible()
  await expect(tools(page).getByText("Opening the project…")).toHaveCount(0)
  return tools(page)
}
async function review(page: Page, url: string) {
  await page.goto(url)
  await studio(page)
  await tab(page, /Review/).click()
  await button(page, "New run").click()
  return newRun(page)
}
async function pageAction(page: Page, name: string) {
  await tools(page).getByRole("button", { name: "Page actions", exact: true }).click()
  await page.getByRole("menuitem", { name, exact: true }).click()
}
async function savedPage(page: Page, title: string) {
  await expect(page.locator("#main h1")).toHaveText(title, { timeout: 15000 })
  await expect(button(page, "Exit Edit mode")).toBeVisible()
  await expect(tools(page)).toHaveCount(0)
  await expect(page.locator("#main[contenteditable=true]").first()).toBeVisible()
}

test("Studio enters the actual DevTools editor, protects a draft, and stays in Edit mode across saves and links", async ({
  page,
  startStudio,
}) => {
  const { url, file } = await startStudio({ second: true })
  const writes: string[] = []
  page.on("request", (req) => {
    if (req.url().endsWith("/workbench/studio")) writes.push(req.postDataJSON().action)
  })
  await page.goto(url)
  // The publication may order Next page before Start.
  await button(page, "Exit Edit mode").waitFor()
  if (!page.url().endsWith("/guide/start/"))
    await page.locator('a[href$="/guide/start/"]').first().click()
  await savedPage(page, "Start")
  expect(new URL(page.url()).search).toBe("")
  await expect(page).not.toHaveTitle(/Docs Studio/)
  await expect(page.locator("iframe, #studio, textarea[aria-label='Page source']")).toHaveCount(0)
  await expect(page.locator(".docs-dev-dock[data-editing]")).toHaveCount(1)
  expect(writes).toEqual([])
  const paragraph = page.locator("#main p").filter({ hasText: "Install the SDK." })
  await paragraph.click()
  await page.keyboard.press("End")
  await page.keyboard.type(" Read on.")
  await expect(button(page, "Save page")).toBeEnabled()
  await button(page, "Studio").click()
  await button(page, "View source").click()
  await expect(tools(page).getByRole("alert")).toContainText("Save or discard")
  await expect(sourceEditor(page)).toHaveCount(0)
  await button(page, "Close Studio").click()
  await expect(paragraph).toContainText("Read on.")
  expect(await readFile(file, "utf8")).toBe(source)
  await Promise.all([
    page.waitForEvent("framenavigated", { predicate: (frame) => frame === page.mainFrame() }),
    button(page, "Save page").click(),
  ])
  await savedPage(page, "Start")
  expect(await readFile(file, "utf8")).toBe(
    source.replace("Install the SDK.", "Install the SDK. Read on."),
  )
  await page.locator('a[href$="/guide/next/"]').first().click()
  await savedPage(page, "Next page")
  await expect(page.locator(".docs-dev-page-editor")).toHaveCount(1)
  await button(page, "Exit Edit mode").click()
  await expect(button(page, "Edit page")).toBeVisible()
  await expect(button(page, "Theme")).toBeVisible()
  await expect(page.locator("#main[contenteditable=true]")).toHaveCount(0)
  await page.reload()
  await expect(button(page, "Edit page")).toBeVisible()
  await expect(button(page, "Exit Edit mode")).toHaveCount(0)
})

test("Studio keeps the Starter sidebar and its edit actions through page and history changes", async ({
  page,
  root,
}) => {
  await createStarter(root)
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  const server = await serveStudio(root, { port: 0, log() {} })
  try {
    await page.goto(new URL("/__docs/studio", server.url).href)
    const sidebar = page.locator('[data-docs-nav="sidebar"]')
    const mobile = page.locator('[data-docs-nav="mobile-sidebar"]')
    const shell = await sidebar.elementHandle()
    const check = async (title: string) => {
      await savedPage(page, title)
      await expect(sidebar.getByRole("button", { name: "Actions for " + title })).toBeAttached()
      await expect(mobile.locator(".docs-mobile-switchers")).toHaveCount(1)
      await expect(mobile.locator(".docs-dev-sidebar-organize-mount")).toHaveCount(1)
      await expect(page.locator(".docs-dev-page-editor")).toHaveCount(1)
      expect(await shell.evaluate((node) => node.isConnected)).toBe(true)
      expect(errors).toEqual([])
    }
    await check("Introduction")
    await sidebar.getByRole("link", { name: "Writing pages" }).click()
    await check("Writing pages")
    await page.goBack()
    await check("Introduction")
    await page.goForward()
    await check("Writing pages")
    await button(page, "Exit Edit mode").click()
    await expect(mobile.locator(".docs-dev-sidebar-organize-mount")).toHaveCount(0)
    await expect(mobile.locator(".docs-mobile-switchers")).toHaveCount(1)
    expect(errors).toEqual([])
  } finally {
    await server.close()
  }
})

test("Studio keeps a converted heading and its neighbors intact through undo, redo and save", async ({
  page,
  startStudio,
}) => {
  const { url, file } = await startStudio()
  await page.goto(url)
  await savedPage(page, "Start")
  const prose = page.locator("#main .prose").first()
  const paragraph = prose.locator(":scope > p").first()
  const heading = prose.locator(":scope > h2")
  const blocks = prose.locator(":scope > *")
  const count = await blocks.count()
  await paragraph.click()
  await paragraph.evaluate((node) => getSelection()!.collapse(node.firstChild, 0))
  await page.keyboard.type("# ")
  await expect(heading).toHaveText("Install the SDK.")
  await expect(blocks).toHaveCount(count)
  await page.keyboard.press("ControlOrMeta+z")
  // WebKit includes the typed prefix in the same native undo step.
  await expect(paragraph).toHaveText(/^#?Install the SDK\.$/)
  await page.keyboard.press("ControlOrMeta+Shift+z")
  await expect(heading).toHaveText("Install the SDK.")
  await expect(blocks).toHaveCount(count)
  // Redo must return the caret to the beginning, where Backspace removes the heading.
  await page.keyboard.press("Backspace")
  await expect(paragraph).toHaveText("Install the SDK.")
  await page.keyboard.type("# ")
  await expect(heading).toHaveText("Install the SDK.")
  await expect(blocks).toHaveCount(count)
  await Promise.all([
    page.waitForEvent("framenavigated", { predicate: (frame) => frame === page.mainFrame() }),
    page.keyboard.press("ControlOrMeta+s"),
  ])
  await savedPage(page, "Start")
  expect(await readFile(file, "utf8")).toBe(
    source.replace("Install the SDK.", "## Install the SDK."),
  )
})

test("Studio closes on its trigger and returns typing to the paragraph on an outside press", async ({
  page,
  startStudio,
}) => {
  const { url, file } = await startStudio()
  await page.goto(url)
  await studio(page)
  await button(page, "Studio").click()
  await expect(tools(page)).toHaveCount(0)
  await expect(button(page, "Studio")).toHaveAttribute("aria-expanded", "false")
  await studio(page)
  const paragraph = page.locator("#main p").filter({ hasText: "Install the SDK." })
  await paragraph.click()
  await expect(tools(page)).toHaveCount(0)
  await page.keyboard.press("End")
  await page.keyboard.type(" More.")
  await expect(paragraph).toHaveText("Install the SDK. More.")
  expect(await readFile(file, "utf8")).toBe(source)
})

test("Studio follows the latest page even when the previous source request is pending", async ({
  page,
  startStudio,
}) => {
  const { url } = await startStudio({ second: true })
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  try {
    await page.goto(url)
    const start = page.url().endsWith("/start/")
    const title = start ? "Start" : "Next page"
    await savedPage(page, title)
    const endpoint = "**/__docs/workbench/inline-source"
    await page.route(
      endpoint,
      async (route) => {
        await pending
        await route.continue()
      },
      { times: 1 },
    )
    const requested = page.waitForRequest(endpoint)
    const link = (slug: string) => page.locator('a[href$="/guide/' + slug + '/"]').first()
    await link(start ? "next" : "start").click()
    const first = await requested
    await link(start ? "start" : "next").click()
    await savedPage(page, title)
    const completed = page.waitForResponse((response) => response.request() === first)
    release()
    await completed
    await expect(page.locator(".docs-dev-page-editor")).toHaveCount(1)
    const paragraph = page.locator("#main p").first()
    await paragraph.click()
    await page.keyboard.press("End")
    await page.keyboard.type(" Back.")
    await expect(paragraph).toContainText("Back.")
    await expect(button(page, "Save page")).toBeEnabled()
  } finally {
    release()
  }
})

test("Studio asks for agent and command permissions again after dismissing a review", async ({
  page,
  startStudio,
}) => {
  const { url } = await startStudio({ permissions: true })
  const dialog = await review(page, url)
  const open = button(page, "New run")
  const boxes = dialog.getByRole("checkbox")
  await expect(boxes).toHaveCount(3)
  for (const box of await boxes.all()) {
    await expect(box).not.toBeChecked()
    await box.click()
    await expect(box).toBeChecked()
    await expect(box.locator('[data-slot="checkbox-indicator"]')).toBeVisible()
  }
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await open.click()
  await expect(boxes).toHaveCount(3)
  for (const box of await boxes.all()) await expect(box).not.toBeChecked()
  const request = page.waitForRequest(
    (req) => req.url().endsWith("/__docs/workbench/studio") && req.postDataJSON().action === "run",
  )
  await dialog.getByRole("button", { name: "Start review" }).click()
  expect((await request).postDataJSON()).toEqual({ action: "run", params: {} })
  await expect(page.getByRole("alert")).toContainText("A check failed")
  await tools(page)
    .getByText(/^Checks · /)
    .click()
  await expect(page.getByText("Project checks", { exact: true })).toBeVisible()
  await expect(page.getByText("skipped", { exact: true })).toBeVisible()
})

test("Studio reviews tracked code, applies and undoes a checked draft, and keeps local capabilities behind the host", async ({
  page,
  startStudio,
}) => {
  const { server, url, file } = await startStudio()
  const origin = new URL(server.url).origin
  const api = origin + "/__docs/workbench/studio"
  const post = (action: string, params: unknown, from = origin) =>
    page.request.post(api, { headers: { origin: from }, data: { action, params } })
  expect((await post("run", {}, "https://untrusted.example")).status()).toBe(403)
  for (const input of [
    { agent: true },
    { allowExecute: true },
    { proposal: {} },
    { code: ["../other"] },
  ]) {
    expect((await post("run", input)).status()).toBe(400)
  }
  expect((await post("docs.build", {})).status()).toBe(400)
  const entry = await page.request.get(url, { maxRedirects: 0 })
  expect(entry.status()).toBe(302)
  expect(entry.headers()["content-security-policy"]).toContain("frame-ancestors 'none'")
  const dialog = await review(page, url)
  await dialog.getByRole("textbox", { name: "Request" }).fill("Review the release")
  await dialog.getByRole("textbox", { name: "Git baseline" }).fill("HEAD")
  await dialog.getByRole("button", { name: "Start review" }).click()
  await expect(button(page, "View findings")).toBeVisible({ timeout: 20_000 })
  await expect(page.locator(".docs-studio .diff mark")).toHaveText([
    "npm install orchard@1.0.0",
    "npm install orchard@1.1.0",
  ])
  expect(await readFile(file, "utf8")).toBe(source)
  await page.getByRole("button", { name: "View findings" }).click()
  await expect(page.getByText(/No mention of Query.collection/)).toBeVisible()
  await expect(page.getByText(/Review Query.from/)).toBeVisible()
  await page.getByText(/Query.from · .*api.ts/).click()
  await expect(page.locator(".docs-studio-evidence pre").first()).toContainText("from: string")
  await expect(tab(page, "Review · 1")).toBeVisible()
  await page.getByRole("combobox", { name: "Severity" }).click()
  await page.getByRole("option", { name: "Warnings (1)" }).click()
  await expect(page.getByText(/No mention of Query.collection/)).toHaveCount(0)
  await button(page, "View source").click()
  const editor = sourceEditor(page)
  await expect(editor).toBeFocused()
  await expect
    .poll(() =>
      editor.evaluate((node: HTMLTextAreaElement) =>
        node.value.slice(node.selectionStart, node.selectionEnd),
      ),
    )
    .toBe("Use `Query.from` to choose a collection.")
  await expect(editor).toHaveValue(source)
  await tab(page, /Review/).click()
  await page.getByRole("button", { name: "Review changes" }).click()
  await page.getByRole("button", { name: "Apply changes" }).click()
  const confirm = page.getByRole("alertdialog", { name: "Write these changes?" })
  await expect(confirm).toBeInViewport({ ratio: 1 })
  await confirm.getByRole("button", { name: "Cancel" }).click()
  expect(await readFile(file, "utf8")).toBe(source)
  await page.getByRole("button", { name: "Apply changes" }).click()
  await page.getByRole("button", { name: "Write files" }).click()
  await expect(tools(page).getByRole("status")).toContainText("Saved reviewed files")
  expect(await readFile(file, "utf8")).toBe(source.replace("1.0.0", "1.1.0"))
  await page.getByRole("button", { name: "Revert changes" }).click()
  await page.getByRole("button", { name: "Restore originals" }).click()
  await expect(tools(page).getByRole("status")).toContainText("Restored original files")
  expect(await readFile(file, "utf8")).toBe(source)
  await tab(page, "History").click()
  await expect(page.getByText("reverted", { exact: true })).toBeVisible()
  await button(page, "Close Studio").click()
  await savedPage(page, "Start")
  await expect(page.locator("#main")).toContainText("orchard@1.0.0")
  await studio(page)
  await tab(page, "History").click()
  await expect(page.getByText("Review the release")).toBeVisible()
  await page.setViewportSize({ width: 375, height: 780 })
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
  await expect(tab(page, "History")).toBeVisible()
  expect(await tools(page).evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test("Studio opens the affected document and never links a coverage gap to a generated page", async ({
  page,
  startStudio,
}) => {
  const { url } = await startStudio({ mixedBaseline: true })
  await page.goto(url)
  await studio(page)
  await tools(page).getByRole("combobox", { name: "Source type" }).click()
  await page.getByRole("option", { name: "Generated", exact: true }).click()
  await expect(tools(page).getByRole("button", { name: /Generated news/ })).toBeVisible()
  await tab(page, /Review/).click()
  await button(page, "New run").click()
  const dialog = newRun(page)
  await dialog.getByRole("textbox", { name: "Git baseline" }).fill("HEAD")
  await button(page, "Start review").click()
  await expect(button(page, "View findings")).toBeVisible({ timeout: 20_000 })
  await button(page, "View findings").click()
  const rows = tools(page).locator(".docs-studio-finding")
  const gap = rows.filter({ hasText: "No mention of Query.collection" })
  await expect(gap).toBeVisible()
  await expect(gap.getByRole("button", { name: "Open page" })).toHaveCount(0)
  const impact = rows
    .filter({ hasText: "document:guide/next" })
    .filter({ hasText: "review-document" })
  await expect(impact).toHaveCount(1)
  await impact.getByRole("button", { name: "Open page" }).click()
  await savedPage(page, "Next page")
  await expect(page.locator("#main")).toContainText("Updated paragraph.")
  // A generated page has no writable article. The same dock still leads
  // back to editable pages without taking the user to a separate editor.
  const find = async (title: string) => {
    await studio(page)
    await tab(page, "Page").click()
    await tools(page).getByRole("searchbox", { name: "Find a page" }).fill(title)
    await tools(page).locator(".docs-studio-page-row").filter({ hasText: title }).click()
  }
  await find("Generated news")
  await expect(page.locator("#main h1")).toHaveText("Generated news")
  const dock = page.locator(".docs-dev-page-editor")
  await expect(dock.getByRole("status")).toContainText("read-only")
  await expect(page.locator("#main[contenteditable=true]")).toHaveCount(0)
  await expect(button(page, "Save page")).toBeDisabled()
  await expect(page.locator('a[href="/__docs/workbench"]')).toHaveCount(0)
  await find("Start")
  await savedPage(page, "Start")
})

test("opening a finding reveals its wrapped source line in a long page", async ({
  page,
  startStudio,
}) => {
  const paragraph = "这是需要换行的段落。".repeat(20) + "\r\n\r\n"
  const target = "Use `Query.from` to choose a collection."
  const markdown =
    "# Start\r\n\r\n" + paragraph.repeat(18) + target + "\r\n\r\n" + paragraph.repeat(18)
  const { url, file } = await startStudio({ markdown })
  const dialog = await review(page, url)
  await dialog.getByRole("textbox", { name: "Git baseline" }).fill("HEAD")
  await dialog.getByRole("button", { name: "Start review" }).click()
  await expect(button(page, "Open page")).toBeVisible({ timeout: 20000 })
  await expect(page.getByRole("button", { name: "Review changes" })).toHaveCount(0)
  await page.getByRole("button", { name: "Open page", exact: true }).click()
  await expect(tools(page)).toHaveCount(0)
  await expect
    .poll(() => page.evaluate(() => getSelection()?.toString()))
    .toBe("Use Query.from to choose a collection.")
  await expect(page.locator("#main p").filter({ hasText: "Use Query.from" })).toBeInViewport()
  await button(page, "Studio").click()
  await button(page, "View source").click()
  const editor = sourceEditor(page)
  await expect(editor).toBeFocused()
  const result = await editor.evaluate((node: HTMLTextAreaElement) => ({
    selected: node.value.slice(node.selectionStart, node.selectionEnd),
    center: node.scrollTop + node.clientHeight / 2,
    height: node.scrollHeight,
    viewport: node.clientHeight,
  }))
  expect(result.selected).toBe(target)
  expect(result.height).toBeGreaterThan(3 * result.viewport)
  expect(Math.abs(result.center - result.height / 2)).toBeLessThan(result.viewport / 3)
  expect(await readFile(file, "utf8")).toBe(markdown)
})

test("Studio saves reviewed source, creates and moves a page, then builds native files without Studio assets", async ({
  page,
  startStudio,
}) => {
  const { url, root, file } = await startStudio()
  await page.goto(url)
  await studio(page)
  await button(page, "View source").click()
  const editor = sourceEditor(page)
  await expect(editor).toHaveValue(source)
  const changed = source.replace("Install", "Set up")
  await editor.fill(changed)
  await tab(page, "History").click()
  await expect(page.getByRole("alert")).toContainText("Save or discard")
  await page.getByRole("button", { name: "Dismiss" }).click()
  await page.getByRole("button", { name: "Preview changes" }).click()
  await expect(page.getByText("Preview ready.")).toBeVisible()
  await page.getByRole("button", { name: "Save reviewed changes" }).click()
  await expect(page.getByText("Saved content/pages/guide/start.md")).toBeVisible()
  expect(await readFile(file, "utf8")).toBe(changed)
  await button(page, "Back to page").click()
  await page.getByRole("button", { name: "New page" }).click()
  await page.getByRole("textbox", { name: "Page path" }).fill("guide/next")
  await page.getByRole("textbox", { name: "Page title" }).fill("Next steps")
  await page.getByRole("button", { name: "Review files" }).click()
  await page.getByRole("button", { name: "Create page" }).click()
  await savedPage(page, "Next steps")
  await studio(page)
  const next = join(root, "content/pages/guide/next.md")
  await pageAction(page, "Archive page")
  await expect(page.getByText("/guide/next/", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Archive reviewed page" }).click()
  await page.getByRole("button", { name: "Remove source" }).click()
  await savedPage(page, "Start")
  await expect(page.locator("#main")).toContainText("Set up the SDK.")
  await expect(readFile(next, "utf8")).rejects.toThrow(/ENOENT/)
  await page.reload()
  await expect(page.locator("#main")).toContainText("Set up the SDK.")
  await button(page, "Edit page").click()
  await studio(page)
  await pageAction(page, "Archived pages")
  await page.getByRole("button", { name: "Restore page" }).click()
  await page.getByRole("button", { name: "Restore file" }).click()
  await savedPage(page, "Next steps")
  await studio(page)
  expect(await readFile(next, "utf8")).toBe("# Next steps\n")
  await pageAction(page, "Move page")
  await page.getByRole("textbox", { name: "Page path" }).fill("guide/advanced")
  await page.getByRole("button", { name: "Review files" }).click()
  await page.getByRole("button", { name: "Apply move" }).click({ timeout: 8000 })
  await expect(page).toHaveURL(/\/guide\/advanced\/$/, { timeout: 15000 })
  await savedPage(page, "Next steps")
  await studio(page)
  await tab(page, "Project").click()
  const moved = join(root, "content/pages/guide/advanced.md")
  await expect.poll(() => readFile(moved, "utf8").catch(() => "")).toContain("Next steps")
  await page.getByRole("button", { name: "Build site" }).click()
  await page.getByRole("button", { name: "Build locally" }).click()
  await expect(page.getByText(/Built 2 documents/)).toBeVisible({ timeout: 20_000 })
  const html = await readFile(join(root, "dist/site/guide/start/index.html"), "utf8")
  expect(html).toContain("Set up the SDK.")
  expect(html).not.toContain("/__docs/studio")
  expect(html).not.toContain("/__docs/workbench")
})

test("Studio drives the existing live theme and layout tools on three viewport widths", async ({
  page,
  startStudio,
}) => {
  const { root, url, server } = await startStudio()
  await page.goto(url)
  await studio(page)
  await button(page, "Preview sizes").click()
  const preview = page.frameLocator("iframe")
  await expect(preview.getByRole("heading", { name: "Start", exact: true })).toBeVisible()
  for (const [name, width] of [
    ["Desktop", 1280],
    ["Tablet", 820],
    ["Phone", 390],
  ] as const) {
    await page.getByRole("radio", { name }).click()
    await expect(page.locator("iframe")).toHaveCSS("width", width + "px")
    expect(await preview.locator("html").evaluate((element) => element.clientWidth)).toBe(width)
  }
  const indicator = page.locator('[data-slot="segmented-control-indicator"]')
  await expect(indicator).toBeVisible()
  await expect(indicator).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
  await page.getByRole("radio", { name: "Fit" }).click()
  await expect(preview.locator("#docs-dev-toolbar > *")).toHaveCount(0)
  await expect(button(page, "Done")).toBeInViewport({ ratio: 1 })
  await button(page, "Done").click()
  await button(page, "Close Studio").click()
  await button(page, "Exit Edit mode").click()
  await page.getByRole("button", { name: "Theme", exact: true }).click()
  const panel = page.getByRole("dialog", { name: "Theme" })
  const font = panel.getByRole("textbox", { name: "Body font" })
  await font.fill("Georgia,serif")
  await expect(panel.getByRole("button", { name: "Save" })).toBeEnabled()
  const path = join(root, "docs.config.ts")
  expect(await readFile(path, "utf8")).toBe(config)
  await expect(page.locator("iframe")).toHaveCount(0)
  const built = server.next()
  await panel.getByRole("button", { name: "Save" }).click()
  expect((await built).type).toBe("built")
  expect(await readFile(path, "utf8")).toContain("Georgia,serif")
  await button(page, "Config").click()
  await expect(page.getByRole("dialog", { name: "Config", exact: true })).toBeVisible()
  await page.getByRole("tab", { name: "Source" }).click()
  await expect(page.getByRole("textbox", { name: "docs.config.ts" })).toHaveValue(/Georgia,serif/)
})

test("the UI SDK agent can find Studio controls and needs approval for a build", async ({
  page,
  startStudio,
}) => {
  const { url, root } = await startStudio()
  const entry = join(root, ".docs-sdk/entry.ts")
  await writeFile(
    entry,
    'import {createAgent} from "@ui-sdk/solid/agent"; import ' +
      JSON.stringify(resolve("packages/site/assets/studio.tsx")) +
      "; window.studioAgent=createAgent()",
  )
  const body = await buildClient(entry, root)
  await page.route("**/workbench/studio.js", (route) =>
    route.fulfill({ body, contentType: "text/javascript" }),
  )
  await page.goto(url)
  await studio(page)
  await tab(page, /Review/).click()
  await expect(page.getByRole("button", { name: "Check now" })).toBeEnabled()
  const agent = () =>
    page.evaluate(() => {
      const instance = (
        window as unknown as {
          studioAgent: { snapshot(): { component: string; label: string; offPage?: boolean }[] }
        }
      ).studioAgent
      return instance
        .snapshot()
        .filter((entry) => !entry.offPage && entry.component !== "more")
        .map((item) => item.label)
    })
  const labels = await agent()
  expect(labels).toEqual(expect.arrayContaining(["Check now", "New run"]))
  await tab(page, "Project").click()
  expect(await agent()).toContain("Build site")
  const result = await page.evaluate(async () => {
    const instance = (
      window as unknown as { studioAgent: { act(input: unknown): Promise<{ ok: boolean }> } }
    ).studioAgent
    return await instance.act({
      steps: [
        { ref: "Build site", action: "press" },
        { ref: "Build locally", action: "press" },
      ],
    })
  })
  expect(result.ok).toBe(false)
  await expect(page.getByText(/Built .* documents/)).toHaveCount(0)
})

test("Studio opens a mounted SSR page, keeps the native dock and uses real page links", async ({
  page,
  startStudio,
}) => {
  const { url } = await startStudio({
    second: true,
    basePath: "/handbook",
    ssr: true,
  })
  const entry = await page.goto(url)
  expect(entry?.status()).toBe(200)
  await expect(page).toHaveURL(/\/handbook\/guide\/(start|next)\/$/)
  await studio(page)
  const next = page.url().endsWith("/start/") ? "next" : "start"
  await tools(page)
    .getByRole("searchbox", { name: "Find a page" })
    .fill("guide/" + next)
  const hit = tools(page).locator(".docs-studio-page-row")
  await expect(hit).toHaveCount(1)
  await hit.click()
  await savedPage(page, next === "next" ? "Next page" : "Start")
  expect(new URL(page.url()).pathname).toBe("/handbook/guide/" + next + "/")
  await expect(page.locator(".docs-dev-dock")).toHaveCount(1)
  await expect(page.locator("iframe, #studio")).toHaveCount(0)
})

test("Studio keeps a narrow custom layout intact and protects source drafts on escape", async ({
  page,
  startStudio,
}) => {
  await page.setViewportSize({ width: 375, height: 780 })
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
  const { url, file } = await startStudio({ custom: true })
  const failures: string[] = []
  page.on("response", (response) => {
    if (response.status() >= 400 && response.url().includes("/__docs/workbench/"))
      failures.push(response.url())
  })
  await page.goto(url)
  await savedPage(page, "Start")
  await studio(page)
  await page.setViewportSize({ width: 280, height: 720 })
  await expect(tab(page, "Project")).toBeInViewport({ ratio: 1 })
  expect(
    await tools(page)
      .getByRole("tablist")
      .evaluate((node) => node.scrollWidth <= node.clientWidth),
  ).toBe(true)
  await page.setViewportSize({ width: 375, height: 780 })
  await button(page, "Preview sizes").click()
  const sizes = page.getByRole("dialog", { name: "Saved page" })
  await expect(sizes.getByRole("radio", { name: "Phone" })).toBeInViewport({ ratio: 1 })
  expect(await sizes.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
  await button(page, "Done").click()
  await button(page, "View source").click()
  const editor = sourceEditor(page)
  await editor.fill(source + "\nMore text.\n")
  await page.keyboard.press("Escape")
  await expect(tools(page).getByRole("alert")).toContainText("Save or discard")
  await expect(editor).toHaveValue(/More text/)
  expect(await tools(page).evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
  await button(page, "Dismiss").click()
  await button(page, "Discard edits").click()
  await button(page, "Close Studio").click()
  await expect(page.getByRole("textbox", { name: "Edit document" })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(await readFile(file, "utf8")).toBe(source)
  expect(failures).toEqual([])
})
