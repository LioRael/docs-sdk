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
  prepare?(root: string): Promise<void>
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
  await options.prepare?.(root)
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
  await button(page, "Dismiss").press("Control+s")
  await expect(button(page, "Save page")).toBeEnabled()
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

test("Chinese Studio keeps the page list position and opens a readable config draft from a locked theme", async ({
  page,
  startStudio,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const { url } = await startStudio({
    async prepare(root) {
      await writeFile(
        join(root, "docs.config.ts"),
        `const theme = {density:"comfortable"}
        export default {
          site: { title: "Orchard", theme },
          editions: { defaultLocale: "en", locales: ["en", "zh-CN"] },
          urls: { editions: "values", omitDefaults: true },
        }`,
      )
      const directory = join(root, "content/pages/guide/@locale=zh-CN")
      await mkdir(directory)
      await writeFile(join(directory, "start.md"), "# 简介\n\n开始阅读。\n")
      await Promise.all(
        Array.from({ length: 34 }, (_, index) =>
          writeFile(join(directory, "page-" + index + ".md"), "# 第" + index + "页\n\n内容。\n"),
        ),
      )
    },
  })
  await page.goto(new URL("/zh-CN/guide/start/?__docs_edit=1", url).href)
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN")
  await expect(button(page, "退出编辑模式")).toBeVisible()
  await button(page, "Studio").click()
  const panel = tools(page)
  const results = panel.getByRole("region", { name: "页面列表" })
  const rows = results.locator(".docs-studio-page-row")
  await expect(rows).toHaveCount(30)
  await results.evaluate((node) => {
    node.scrollTop = 110
  })
  await expect.poll(() => results.evaluate((node) => node.scrollTop)).toBe(110)
  await tab(page, "历史").click()
  await tab(page, "页面").click()
  await expect.poll(() => results.evaluate((node) => node.scrollTop)).toBe(110)
  await button(page, "更多页面").click()
  await expect(rows.nth(30)).toBeFocused()
  const search = panel.getByRole("searchbox", { name: "查找页面" })
  await search.fill("简介")
  await expect(rows).toHaveCount(1)
  await search.press("Escape")
  await expect(search).toHaveValue("")
  await tab(page, "项目").click()
  await expect(panel.locator("details, summary")).toHaveCount(0)
  await expect(panel.getByText("预览版本", { exact: true })).toBeVisible()
  const id = await panel.locator(".docs-studio-build code").getAttribute("title")
  expect(id).toMatch(/^[a-f0-9]{64}$/)
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (value: string) => {
          document.documentElement.dataset.testCopy = value
        },
      },
    })
  })
  await button(page, "复制完整版本号").click()
  await expect(page.locator("html")).toHaveAttribute("data-test-copy", id!)
  const help = button(page, "启用说明")
  await help.press("Enter")
  const guide = page.getByRole("dialog", { name: "启用可选工具" })
  await expect(guide).toHaveCount(1)
  await expect(guide.locator("pre")).toHaveText([
    "docs studio --agent",
    "docs studio --allow-execute",
  ])
  await button(page, "复制 Agent 命令").press("Enter")
  await expect(page.locator("html")).toHaveAttribute("data-test-copy", "docs studio --agent")
  await button(page, "复制项目检查命令").click()
  await expect(page.locator("html")).toHaveAttribute(
    "data-test-copy",
    "docs studio --allow-execute",
  )
  await page.keyboard.press("Escape")
  await expect(help).toBeFocused()
  await button(page, "关闭 Studio").click()
  await button(page, "退出编辑模式").click()
  await button(page, "工具栏偏好设置").click()
  await expect(page.getByText("始终显示工具栏")).toBeVisible()
  await page.keyboard.press("Escape")
  await button(page, "主题").click()
  await button(page, "编辑配置源码").click()
  const draft = page.getByRole("textbox", { name: "docs.config.ts" })
  await expect(draft).toBeFocused()
  await expect(draft).toHaveValue(/const theme/)
  const editorHeight = () => draft.evaluate((field) => field.clientHeight)
  await expect.poll(editorHeight).toBeGreaterThan(200)
  await page.setViewportSize({ width: 668, height: 315 })
  await expect.poll(editorHeight).toBeLessThan(200)
  await expect.poll(editorHeight).toBeGreaterThan(90)
  await expect(draft).toBeInViewport({ ratio: 1 })
})

test("Studio keeps search, panel position and keyboard navigation stable across page tools", async ({
  page,
  startStudio,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const { url } = await startStudio({ second: true })
  await page.goto(url)
  const panel = await studio(page)
  const search = panel.getByRole("searchbox", { name: "Find a page" })
  const bounds = await panel.boundingBox()
  // The clear button occupies space inside the field while typing.
  const field = panel.locator(".docs-studio-search")
  const fieldBounds = await field.boundingBox()
  await search.fill("No such title")
  await expect(panel.getByText("No matching pages")).toBeVisible()
  await expect(search).toBeFocused()
  expect(await panel.boundingBox()).toEqual(bounds)
  expect(await field.boundingBox()).toEqual(fieldBounds)
  await search.press("Escape")
  await expect(search).toHaveValue("")
  const rows = panel.locator(".docs-studio-page-row")
  await search.press("ArrowDown")
  await expect(rows.first()).toBeFocused()
  await page.keyboard.press("ArrowDown")
  await expect(rows.last()).toBeFocused()
  await page.keyboard.press("Home")
  await expect(rows.first()).toBeFocused()
  await page.keyboard.press("End")
  await expect(rows.last()).toBeFocused()
  await page.keyboard.press("ArrowUp")
  await page.keyboard.press("ArrowUp")
  await expect(search).toBeFocused()
  await search.fill("next")
  // Commit the IME candidate in the page's own realm. Enter must not open the match.
  await search.evaluate((field: HTMLInputElement) => {
    field.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }))
    field.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        code: "Enter",
        bubbles: true,
        cancelable: true,
        isComposing: true,
      }),
    )
    field.dispatchEvent(
      new CompositionEvent("compositionend", { bubbles: true, data: field.value }),
    )
  })
  await expect(search).toBeFocused()
  await expect(panel).toBeVisible()
  await search.press("ArrowDown")
  await expect(panel.locator(".docs-studio-page-row")).toBeFocused()
  for (const name of ["History", "Project", "Page"]) {
    await tab(page, name).click()
    expect(await panel.boundingBox()).toEqual(bounds)
  }
  await expect(search).toHaveValue("next")
  await button(page, "View source").click()
  await expect(sourceEditor(page)).toBeVisible()
  await button(page, "Back to page").click()
  await expect(search).toHaveValue("next")
  await expect(button(page, "View source")).toBeFocused()
  const next = page.url().endsWith("/guide/start/")
  await search.fill(next ? "Next page" : "Start")
  await search.press("Enter")
  await savedPage(page, next ? "Next page" : "Start")
})

test("Studio keeps page tools available when history fails and retries only the failed read", async ({
  page,
  startStudio,
}) => {
  const { url } = await startStudio()
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  let history = 0
  let settings = 0
  await page.route("**/workbench/studio", async (route) => {
    const action: unknown = route.request().postDataJSON().action
    if (action === "settings") settings++
    if (action === "history") history++
    if (action === "history" && history === 1) {
      await pending
      await route.fulfill({ status: 503, json: { error: "History unavailable" } })
    } else await route.continue()
  })
  await page.goto(url)
  try {
    const panel = await studio(page)
    await expect(button(page, "View source")).toBeEnabled()
    await tab(page, "History").click()
    await expect(panel.getByRole("progressbar", { name: "Loading reviews…" })).toBeVisible()
    await expect(button(page, "Refresh runs")).toBeDisabled()
    await tab(page, "Page").click()
    await panel.getByRole("searchbox").fill("Start")
  } finally {
    release()
  }
  await tab(page, "Review").click()
  await expect(tools(page).getByRole("alert")).toHaveText("History unavailable")
  await expect(page.getByText("No reviews yet")).toHaveCount(0)
  await button(page, "Retry").click()
  await expect(tools(page).getByText("No reviews yet")).toBeVisible()
  expect(history).toBe(2)
  expect(settings).toBe(1)
  await tab(page, "Page").click()
  await expect(tools(page).getByRole("searchbox")).toHaveValue("Start")
  await page.route(
    "**/workbench/source",
    (route) => route.fulfill({ status: 503, json: { error: "Source unavailable" } }),
    { times: 1 },
  )
  await button(page, "View source").click()
  await expect(tools(page).getByRole("alert")).toHaveText("Source unavailable")
  // Moving to another control during a slow read must win over initial editor focus.
  const back = button(page, "Back to page")
  await page.route(
    "**/workbench/source",
    async (route) => {
      await back.focus()
      await route.continue()
    },
    { times: 1 },
  )
  await button(page, "Retry").click()
  await expect(sourceEditor(page)).toHaveValue(source)
  await expect(tools(page).getByRole("alert")).toHaveCount(0)
  await expect(back).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(button(page, "View source")).toBeFocused()
})

test("Studio previews the draft immediately and never saves cancelled, unverified or failed checks", async ({
  page,
  startStudio,
}) => {
  const { url, file } = await startStudio()
  await page.goto(url)
  const panel = await studio(page)
  await button(page, "View source").click()
  const editor = sourceEditor(page)
  const revised = source.replace("Install the SDK.", "Install the package.")
  await editor.fill(revised)
  await button(page, "Discard edits").click()
  await expect(editor).toHaveValue(source)
  await button(page, "Undo discard").click()
  await expect(editor).toHaveValue(revised)
  let release!: () => void
  const barrier = new Promise<void>((resolve) => {
    release = resolve
  })
  const endpoint = "**/workbench/preview"
  await page.route(
    endpoint,
    async (route) => {
      await barrier
      await route.abort()
    },
    { times: 1 },
  )
  const checking = page.waitForRequest((req) => req.url().endsWith("/workbench/preview"))
  try {
    await editor.press("Control+s")
    await checking
    await expect(panel.locator(".diff mark")).toHaveText([
      "Install the SDK.",
      "Install the package.",
    ])
    await expect(panel.getByRole("region", { name: "Source review" })).toBeFocused()
    const pending = panel.getByRole("progressbar", { name: "Checking pages and links…" })
    await expect(pending).toBeVisible()
    await expect(pending).not.toHaveAttribute("aria-valuenow")
    const complete = button(page, "Full source")
    const comparison = page.getByRole("dialog", { name: "Full source" })
    await expect(page.locator(".docs-studio-comparison pre")).toHaveCount(0)
    await complete.press("Enter")
    await expect(comparison.locator("pre")).toHaveText([source, revised])
    await page.keyboard.press("Escape")
    await expect(complete).toBeFocused()
    await expect(pending).toBeVisible()
    await expect(button(page, "Save reviewed changes")).toHaveCount(0)
    await button(page, "Edit draft").click()
    await expect(editor).toBeFocused()
    await expect(pending).toHaveCount(0)
    await expect(editor).toHaveValue(revised)
  } finally {
    release()
  }
  await page.route(
    endpoint,
    (route) => route.fulfill({ status: 400, json: { error: "Conflicting change" } }),
    { times: 1 },
  )
  await editor.press("Meta+s")
  await expect(panel.getByRole("alert")).toHaveText("Conflicting change")
  await expect(editor).toHaveValue(revised)
  await expect(button(page, "Save reviewed changes")).toHaveCount(0)
  await button(page, "Preview changes").click()
  await expect(button(page, "Save reviewed changes")).toBeEnabled()
  await button(page, "Edit draft").click()
  await expect(editor).toHaveValue(revised)
  expect(await readFile(file, "utf8")).toBe(source)
})

test("Studio keeps local drafts through failed reloads and lets you download before replacing them", async ({
  page,
  startStudio,
}) => {
  const { url, file } = await startStudio()
  await page.goto(url)
  const panel = await studio(page)
  await button(page, "View source").click()
  const editor = sourceEditor(page)
  const revised = source + "\nUnpublished.\n"
  await editor.fill(revised)
  async function select(name: string) {
    await button(page, "Source actions").click()
    await page.getByRole("menuitem", { name }).click()
  }
  await select("Reload source")
  const dialog = page.getByRole("alertdialog", { name: "Reload the saved source?" })
  await expect(dialog).toBeVisible()
  await dialog.getByRole("button", { name: "Cancel" }).click()
  await expect(editor).toHaveValue(revised)
  await page.route(
    "**/workbench/source",
    (route) => route.fulfill({ status: 400, json: { error: "File unavailable" } }),
    { times: 1 },
  )
  await select("Reload source")
  await button(page, "Discard and reload").click()
  await expect(panel.getByRole("alert")).toHaveText("File unavailable")
  await expect(editor).toHaveValue(revised)
  const [download] = await Promise.all([page.waitForEvent("download"), select("Download source")])
  expect(download.suggestedFilename()).toBe("start.md")
  expect(await readFile(await download.path(), "utf8")).toBe(revised)
  await select("Reload source")
  await button(page, "Discard and reload").click()
  await expect(editor).toHaveValue(source)
  expect(await readFile(file, "utf8")).toBe(source)
})

test.describe("Studio on touch screens", () => {
  test.use({ hasTouch: true })
  test("the edit switch protects unsaved work without moving Save to another row", async ({
    page,
    startStudio,
  }) => {
    await page.setViewportSize({ width: 320, height: 740 })
    await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" })
    const { url, file } = await startStudio()
    await page.goto(url)
    await savedPage(page, "Start")
    const dock = page.locator(".docs-dev-dock")
    const save = button(page, "Save page")
    const mode = button(page, "Exit Edit mode")
    const stable = await save.boundingBox()
    const paragraph = page.locator("#main p").first()
    await paragraph.tap()
    await page.keyboard.insertText("Draft ")
    await expect(save).toBeEnabled()
    expect(await save.boundingBox()).toEqual(stable)
    async function singleRow() {
      await expect
        .poll(() =>
          dock.evaluate((element) => {
            const panel = element.getBoundingClientRect()
            return [...element.querySelectorAll("button")].every((button) => {
              const box = button.getBoundingClientRect()
              if (!box.width || button.closest("[inert]")) return true
              return (
                box.width >= 24 &&
                box.height >= 24 &&
                Math.abs(box.top + box.height / 2 - panel.top - panel.height / 2) <= 1 &&
                box.left >= panel.left - 1 &&
                box.right <= panel.right + 1
              )
            })
          }),
        )
        .toBe(true)
    }
    for (const width of [320, 390, 280]) {
      await page.setViewportSize({ width, height: 740 })
      await singleRow()
    }
    await mode.tap()
    const confirm = page.getByRole("alertdialog")
    await expect(confirm).toBeInViewport({ ratio: 1 })
    await expect(button(page, "Keep editing")).toBeFocused()
    await page.keyboard.press("Control+s")
    await page.keyboard.press("Escape")
    await expect(confirm).toHaveCount(0)
    await expect(paragraph).toContainText("Draft")
    await expect(save).toBeEnabled()
    await mode.tap()
    await button(page, "Discard changes").tap()
    await expect(button(page, "Edit page")).toBeVisible()
    await singleRow()
    await expect(paragraph).toHaveText("Install the SDK.")
    expect(await readFile(file, "utf8")).toBe(source)
  })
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
    .getByRole("button", { name: /^Checks \(/ })
    .click()
  await expect(page.getByText("Project checks", { exact: true })).toBeVisible()
  await expect(page.getByText("skipped", { exact: true })).toBeVisible()
  const checks = page.getByRole("dialog", { name: "Review checks" })
  await expect(checks.locator("summary,details")).toHaveCount(0)
  await page.keyboard.press("Escape")
  await expect(tools(page).getByRole("button", { name: /^Checks \(/ })).toBeFocused()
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
  await expect(page.locator(".docs-studio .diff mark > span")).toHaveText(["0", "1"])
  expect(await readFile(file, "utf8")).toBe(source)
  await page.getByRole("button", { name: "View findings" }).click()
  await expect(page.getByText(/No mention of Query.collection/)).toBeVisible()
  await expect(page.getByText(/Review Query.from/)).toBeVisible()
  const evidence = page.getByRole("button", { name: /Query.from · .*api.ts/ })
  await evidence.click()
  const detail = page.getByRole("dialog", { name: "Code evidence" })
  await expect(detail.locator("pre").first()).toContainText("from: string")
  await button(page, "Close details").click()
  await expect(detail).toHaveCount(0)
  await expect(evidence).toBeFocused()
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
  await button(page, "Back to review").click()
  await expect(button(page, "View source")).toBeFocused()
  await expect(page.getByRole("combobox", { name: "Severity" })).toContainText("Warnings (1)")
  await expect(page.getByText(/No mention of Query.collection/)).toHaveCount(0)
  await expect(evidence).toBeVisible()
  await expect(detail).toHaveCount(0)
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
  await expect(
    tools(page).getByRole("tabpanel", { name: "History" }).getByText("Reverted", { exact: true }),
  ).toBeVisible()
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

test("Studio surfaces warnings in a long review and searches all findings before loading more", async ({
  page,
  startStudio,
}) => {
  const { url, root } = await startStudio()
  const additions = Array.from({ length: 60 }, (_, i) => `export type Edition${i} = string`)
  await writeFile(
    join(root, "api.ts"),
    ["export interface Query { collection:string }", ...additions].join("\n"),
  )
  const dialog = await review(page, url)
  await dialog.getByRole("textbox", { name: "Git baseline" }).fill("HEAD")
  await dialog.getByRole("button", { name: "Start review" }).click()
  await button(page, "View findings").click({ timeout: 20_000 })
  const panel = tools(page)
  const rows = panel.locator(".docs-studio-finding")
  const more = panel.getByRole("button", { name: /Show informational findings \(\d+\)/ })
  await expect(more).toBeVisible()
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText("Query.from")
  const search = panel.getByRole("searchbox")
  await search.fill("Edition59")
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText("Edition59")
  await search.fill("No such SDK symbol")
  await expect(panel.getByText("No matching findings")).toBeVisible()
  await button(page, "Clear filters").click()
  await expect(search).toHaveValue("")
  await more.click()
  await expect(rows).toHaveCount(51)
  await expect(rows.nth(1)).toBeFocused()
  await panel.getByRole("button", { name: /Show more/ }).press("Enter")
  await expect(rows.nth(51)).toBeFocused()
  await expect(panel.getByRole("button", { name: /Show more/ })).toHaveCount(0)
  expect(await rows.count()).toBeGreaterThan(60)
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
  await studio(page)
  await button(page, "Create source").click()
  const format = tools(page).getByRole("combobox", { name: "Source format" })
  await expect(format).toBeFocused()
  await expect(tools(page)).toContainText("Keep the generated page")
  await format.click()
  await page.getByRole("option", { name: "Markdown page" }).click()
  await expect(tools(page)).toContainText("at the same URL")
  await button(page, "Preview changes").click()
  await expect(tools(page).getByText("content/pages/auto/news.md")).toBeVisible()
  await button(page, "Edit draft").click()
  await expect(format).toBeFocused()
  await button(page, "Close Studio").click()
  await find("Start")
  await savedPage(page, "Start")
})

test("Studio edits a template on a narrow page and keeps the form and JSON in sync", async ({
  page,
  startStudio,
}) => {
  await page.setViewportSize({ width: 320, height: 656 })
  const { root, url } = await startStudio({
    async prepare(directory) {
      await mkdir(join(directory, "content/templates"))
      await writeFile(
        join(directory, "content/templates/topic.template.json"),
        JSON.stringify({
          id: "topic",
          sections: [
            { id: "lead", field: "summary", required: true },
            { id: "a-section-with-a-long-identifier", markdown: "More" },
            { id: "footer", markdown: "Footer" },
          ],
        }),
      )
      await writeFile(
        join(directory, "content/pages/guide/topic.doc.json"),
        JSON.stringify(
          {
            kind: "template",
            template: "topic",
            title: "Authored topic",
            data: { summary: "Original" },
          },
          null,
          2,
        ),
      )
    },
  })
  await page.goto(url)
  const panel = await studio(page)
  await panel.locator(".docs-studio-page-row").filter({ hasText: "Authored topic" }).click()
  await expect(page.locator("#main h1")).toHaveText("Authored topic")
  await expect(page.getByRole("status").filter({ hasText: "read-only" })).toBeVisible()
  const dock = page.locator(".docs-dev-dock")
  await expect.poll(async () => (await dock.boundingBox())?.height).toBeLessThanOrEqual(46)
  await studio(page)
  await button(page, "View source").click()
  await expect(panel.getByRole("combobox", { name: "Template" })).toBeFocused()
  await expect(panel.locator("details, summary")).toHaveCount(0)
  const earlier = panel.getByRole("button", { name: /earlier$/ })
  await expect(earlier).toHaveCount(3)
  const first = await earlier.first().boundingBox()
  expect(first).not.toBeNull()
  for (const button of await earlier.all()) {
    const rect = await button.boundingBox()
    expect(rect?.x).toBeCloseTo(first!.x, 0)
  }
  const field = panel.getByLabel("summary", { exact: true })
  await field.fill("Updated text")
  await button(page, "Move footer earlier").click()
  const draft = await sourceEditor(page).inputValue()
  expect(JSON.parse(draft)).toMatchObject({
    data: { summary: "Updated text" },
    sectionOrder: ["lead", "footer", "a-section-with-a-long-identifier"],
  })
  await button(page, "Preview changes").click()
  await expect(button(page, "Save reviewed changes")).toBeEnabled()
  await button(page, "Edit draft").click()
  await expect(field).toBeFocused()
  await expect(field).toHaveValue("Updated text")
  await sourceEditor(page).fill(draft.replace("Updated text", "Edited JSON"))
  await expect(field).toHaveValue("Edited JSON")
  await button(page, "Discard edits").click()
  await expect(field).toHaveValue("Original")
  expect(await readFile(join(root, "content/pages/guide/topic.doc.json"), "utf8")).toContain(
    "Original",
  )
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
  await tab(page, "History").click()
  await expect(tools(page).getByRole("alert")).toContainText("Finish or cancel")
  await page.getByRole("textbox", { name: "Page title" }).press("Enter")
  await expect(tools(page).getByRole("alert")).toHaveCount(0)
  await expect(page.getByRole("region", { name: "File changes" })).toBeFocused()
  await button(page, "Edit details").click()
  await expect(page.getByRole("textbox", { name: "Page path" })).toHaveValue("guide/next")
  await expect(page.getByRole("textbox", { name: "Page title" })).toHaveValue("Next steps")
  await button(page, "Review files").click()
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
  await sizes.getByRole("radio", { name: "Desktop" }).click()
  await expect(sizes.locator("iframe")).toHaveCSS("height", "800px")
  await button(page, "Full size").click()
  await expect(sizes.locator("iframe")).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)")
  await expect
    .poll(() => sizes.locator(".docs-studio-stage").evaluate((n) => n.scrollWidth))
    .toBe(1280)
  await button(page, "Scale to fit").click()
  await expect
    .poll(() => sizes.locator(".docs-studio-stage").evaluate((n) => n.scrollWidth - n.clientWidth))
    .toBeLessThanOrEqual(1)
  expect(await sizes.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
  await button(page, "Done").click()
  await button(page, "View source").click()
  const editor = sourceEditor(page)
  await editor.fill(source + "\nMore text.\n")
  await page.keyboard.press("Escape")
  await expect(tools(page).getByRole("alert")).toContainText("Save or discard")
  await expect(editor).toHaveValue(/More text/)
  expect(await tools(page).evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
  await button(page, "Discard edits").click()
  await expect(tools(page).getByRole("alert")).toHaveCount(0)
  await editor.fill(source + "\nDifferent text.\n")
  await expect(tools(page).getByRole("alert")).toHaveCount(0)
  await button(page, "Discard edits").click()
  await button(page, "Close Studio").click()
  await expect(page.getByRole("textbox", { name: "Edit document" })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(await readFile(file, "utf8")).toBe(source)
  expect(failures).toEqual([])
})
