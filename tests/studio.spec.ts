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
  mdx?: boolean
  second?: boolean
  basePath?: string
  ssr?: boolean
  custom?: boolean
  mixedBaseline?: boolean
  api?: { before: string; after: string }
  prepare?(root: string): Promise<void>
}

async function createProject(root: string, options: ProjectOptions) {
  const { permissions = false, markdown = source } = options
  const file = join(root, "content/pages/guide/start." + (options.mdx ? "mdx" : "md"))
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
  await writeFile(
    join(root, "api.ts"),
    options.api?.before ?? "export interface Query { from:string }",
  )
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
  await writeFile(
    join(root, "api.ts"),
    options.api?.after ?? "export interface Query { collection:string }",
  )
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
const resolutionChoice = (page: Page, name: "Use draft" | "Use disk" | "Edit manually") =>
  tools(page).getByRole("radio", { name, exact: true })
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

async function backups(page: Page) {
  return page.evaluate(() =>
    Object.keys(localStorage)
      .filter((key) => key.startsWith("docs-sdk:studio:draft:1:"))
      .map((key) => JSON.parse(localStorage.getItem(key)!).candidate as string),
  )
}

test("draft recovery replays literal prose on the real page with Undo and clears a saved copy", async ({
  page,
  startStudio,
}) => {
  const { url, file } = await startStudio()
  await page.goto(url)
  await savedPage(page, "Start")
  const paragraph = page.locator("#main p").first()
  await paragraph.click()
  await page.keyboard.press("End")
  await page.keyboard.insertText(" Restored.")
  await expect(button(page, "Save page")).toBeEnabled()
  // Flush even if the user reloads before the idle checkpoint.
  page.once("dialog", (dialog) => void dialog.accept())
  await page.reload()
  await expect(button(page, "Restore draft")).toBeInViewport()
  await expect(paragraph).toHaveText("Install the SDK.")
  await button(page, "Restore draft").click()
  await savedPage(page, "Start")
  await expect(paragraph).toHaveText("Install the SDK. Restored.")
  await expect(button(page, "Save page")).toBeEnabled()
  expect(await readFile(file, "utf8")).toBe(source)
  await page.keyboard.press("ControlOrMeta+z")
  await expect(paragraph).toHaveText("Install the SDK.")
  await expect.poll(() => backups(page)).toEqual([])
  await page.keyboard.press("ControlOrMeta+Shift+z")
  await expect(paragraph).toHaveText("Install the SDK. Restored.")
  await button(page, "Exit Edit mode").click()
  await button(page, "Keep draft").click()
  await expect(button(page, "Restore draft")).toBeVisible()
  await button(page, "Restore draft").click()
  await expect(paragraph).toHaveText("Install the SDK. Restored.")
  await Promise.all([
    page.waitForEvent("framenavigated", { predicate: (frame) => frame === page.mainFrame() }),
    button(page, "Save page").click(),
  ])
  await savedPage(page, "Start")
  expect(await readFile(file, "utf8")).toBe(source.replace("SDK.", "SDK. Restored."))
  expect(await backups(page)).toEqual([])
})

test("draft recovery keeps separate edits from disk, including a second conflict at save", async ({
  page,
  startStudio,
}) => {
  const { url, file } = await startStudio()
  await page.goto(url)
  await studio(page)
  await button(page, "View source").click()
  const mine = source.replace("Install the SDK.", "My work.")
  await sourceEditor(page).fill(mine)
  await expect.poll(() => backups(page)).toEqual([mine])
  await button(page, "Source actions").click()
  await page.getByRole("menuitem", { name: "Keep draft and return" }).click()
  await expect(button(page, "Restore")).toBeVisible()
  const external = source.replace("# Start", "# New title")
  await writeFile(file, external)
  await button(page, "Restore").click()
  const merged = mine.replace("# Start", "# New title")
  await expect(sourceEditor(page)).toHaveValue(merged)
  await expect.poll(() => backups(page)).toEqual([merged])
  await button(page, "Preview changes").click()
  const save = button(page, "Save reviewed changes")
  await expect(save).toBeEnabled()
  const newer = external.replace("Install the SDK.", "On disk.")
  await writeFile(file, newer)
  await save.click()
  const conflict = tools(page).getByRole("region", { name: "Merge changes" })
  await expect(conflict).toContainText("My work.")
  await expect(conflict).toContainText("On disk.")
  await button(page, "Show original").click()
  await expect(conflict).toContainText("Install the SDK.")
  await resolutionChoice(page, "Edit manually").click()
  const resolution = conflict.getByRole("textbox", { name: "Merged text" })
  await resolution.fill("Final version.")
  await button(page, "Use merged draft").click()
  const result = newer.replace("On disk.", "Final version.")
  await expect(sourceEditor(page)).toHaveValue(result)
  expect(await readFile(file, "utf8")).toBe(newer)
  await expect(save).toHaveCount(0)
  await button(page, "Preview changes").click()
  await save.click()
  await expect.poll(() => readFile(file, "utf8")).toBe(result)
  await expect.poll(() => backups(page)).toEqual([])
})

test("draft recovery hands a conflicting inline edit to review without replacing either version", async ({
  page,
  startStudio,
}) => {
  const { url, file } = await startStudio()
  await page.goto(url)
  await savedPage(page, "Start")
  const paragraph = page.locator("#main p").first()
  await paragraph.click()
  await page.keyboard.press("End")
  await page.keyboard.insertText(" Draft.")
  const disk = source.replace("Install the SDK.", "Changed externally.")
  await writeFile(file, disk)
  await button(page, "Save page").click()
  await button(page, "Merge changes").click()
  await expect(resolutionChoice(page, "Use draft")).toBeVisible()
  await button(page, "Cancel").click()
  await button(page, "Close Studio").click()
  await expect(paragraph).toHaveText("Install the SDK. Draft.")
  await expect(button(page, "Save page")).toBeEnabled()
  await button(page, "Merge changes").click()
  await resolutionChoice(page, "Use draft").click()
  await button(page, "Use merged draft").click()
  const candidate = source.replace("SDK.", "SDK. Draft.")
  await expect(sourceEditor(page)).toHaveValue(candidate)
  expect(await readFile(file, "utf8")).toBe(disk)
  await expect.poll(() => backups(page)).toEqual([candidate])
  await button(page, "Preview changes").click()
  await button(page, "Save reviewed changes").click()
  await expect.poll(() => readFile(file, "utf8")).toBe(candidate)
  await expect(tools(page).getByRole("status").filter({ hasText: "Saved content/" })).toBeVisible()
  await button(page, "Close Studio").click()
  await savedPage(page, "Start")
  await expect(paragraph).toHaveText("Install the SDK. Draft.")
  await expect.poll(() => backups(page)).toEqual([])
})

const inspector = (page: Page) => page.getByRole("complementary", { name: "Page settings" })
const settingsField = (page: Page, name: string) =>
  inspector(page).getByRole("textbox", { name, exact: true })
async function chooseSetting(page: Page, name: string, option: string) {
  await inspector(page).getByRole("combobox", { name }).click()
  await page.getByRole("option", { name: option, exact: true }).click()
}
test("page settings keep the live article and navigation, undo changes and write only after review", async ({
  page,
  startStudio,
}) => {
  const markdown =
    "# Start\n\nInstall the SDK.\n\n## Options\n\nYour choices.\n\n## Examples\n\nTry one.\n"
  const { url, file } = await startStudio({
    markdown,
    ssr: true,
    second: true,
    prepare: (root) =>
      writeFile(
        join(root, "docs.config.ts"),
        'export default {site:{title:"Orchard",theme:{navigationPreset:"sidebar"}}}',
      ),
  })
  await page.goto(new URL("/guide/start/?__docs_edit=1", url).href)
  await savedPage(page, "Start")
  const nav = page.locator('a[aria-current="page"]').first()
  const toc = page.locator(".outline [data-docs-toc]").getByRole("link", { name: "Examples" })
  await expect(toc).toBeVisible()
  const original = await nav.elementHandle({ timeout: 2000 })
  await button(page, "Page settings").click()
  const panel = inspector(page)
  await expect(panel).toBeVisible()
  const heading = page.locator("#main h1")
  await settingsField(page, "Title").fill("Workspace")
  await expect(heading).toHaveText("Workspace")
  await settingsField(page, "Description").fill("A page about workspace setup.")
  await expect(page.locator("#main .article-lead")).toHaveText("A page about workspace setup.")
  await button(page, "Undo setting").click()
  await expect(page.locator("#main .article-lead")).toHaveCount(0)
  await button(page, "Redo setting").click()
  await expect(page.locator("#main .article-lead")).toHaveCount(1)
  await settingsField(page, "Navigation order").fill("3")
  await chooseSetting(page, "Automatic navigation", "Hide")
  await expect(nav).toBeHidden()
  await panel.getByRole("radio", { name: "Layout" }).click()
  await chooseSetting(page, "Table of contents", "Hide")
  await button(page, "View page").click()
  await expect(panel).toHaveCount(0)
  await expect(page.locator("[data-docs-toc]:visible")).toHaveCount(0)
  await button(page, "Page settings").click()
  await button(page, "Close page settings").click()
  await button(page, "Discard changes").click()
  await savedPage(page, "Start")
  await expect(button(page, "Page settings")).toBeFocused()
  expect(await original!.evaluate((node) => node.isConnected)).toBe(true)
  await expect(heading).toHaveText("Start")
  await expect(page.locator("#main .article-lead")).toHaveCount(0)
  await expect.poll(() => backups(page)).toEqual([])
  expect(await readFile(file, "utf8")).toBe(markdown)

  await button(page, "Page settings").click()
  await settingsField(page, "Title").fill("Workspace")
  await settingsField(page, "Description").fill("A short description.")
  await settingsField(page, "Navigation order").fill("3")
  await panel.getByRole("radio", { name: "Layout" }).click()
  await chooseSetting(page, "Table of contents", "Hide")
  await button(page, "Preview changes").click()
  await expect(panel).toContainText("Checks passed")
  await expect(panel).toContainText("toc: false")
  expect(await readFile(file, "utf8")).toBe(markdown)
  await Promise.all([
    page.waitForEvent("framenavigated", { predicate: (frame) => frame === page.mainFrame() }),
    button(page, "Save changes").click(),
  ])
  await savedPage(page, "Workspace")
  await expect(toc).toHaveCount(0)
  expect(await readFile(file, "utf8")).toBe(
    '---\ndescription: "A short description."\norder: 3\npresentation: { toc: false }\n---\n\n' +
      markdown.replace("Start", "Workspace"),
  )
  expect(await backups(page)).toEqual([])
  await button(page, "Page settings").click()
  await panel.getByRole("radio", { name: "Layout" }).click()
  await chooseSetting(page, "Table of contents", "Inherit")
  await button(page, "Preview changes").click()
  await expect(panel).toContainText("Checks passed")
  await expect(panel).toContainText("toc: false")
  expect(await readFile(file, "utf8")).toContain("presentation: { toc: false }")
  await Promise.all([
    page.waitForEvent("framenavigated", { predicate: (frame) => frame === page.mainFrame() }),
    button(page, "Save changes").click(),
  ])
  await savedPage(page, "Workspace")
  expect(await readFile(file, "utf8")).toBe(
    '---\ndescription: "A short description."\norder: 3\n---\n\n' +
      markdown.replace("Start", "Workspace"),
  )
  await expect(toc).toBeVisible()
})

test("page settings select the exact MDX instance, restore after reload, and leave code samples alone", async ({
  page,
  startStudio,
}) => {
  const markdown =
    '# Start\n\n<Callout type="note" title="Example">\n\nFirst.\n\n</Callout>\n\n~~~mdx\n<Callout title="Example" />\n~~~\n\n<Callout type="note" title="Example">\n\nSecond.\n\n</Callout>\n'
  const { url, file } = await startStudio({ markdown, mdx: true })
  await page.goto(url)
  await savedPage(page, "Start")
  await button(page, "Page settings").click()
  const panel = inspector(page)
  await panel.getByRole("radio", { name: "Components" }).click()
  const callouts = page.locator("#main [data-docs-callout]")
  const second = callouts.nth(1)
  await expect(second).toHaveAttribute("data-docs-pick-block", "")
  const entries = panel.getByRole("button", { name: /Example Callout/ })
  await entries.first().hover()
  await expect(callouts.first()).toHaveAttribute("data-docs-pick-hint", "")
  await entries.first().press("ArrowDown")
  await expect(entries.last()).toBeFocused()
  await expect(second).toHaveAttribute("data-docs-pick-hint", "")
  await entries.last().press("Enter")
  await expect(second).toHaveAttribute("data-docs-picked", "")
  await page.keyboard.press("Escape")
  await expect(entries.last()).toBeFocused()
  await second.click()
  await expect(second).toHaveAttribute("data-docs-picked", "")
  await settingsField(page, "Title").fill('A & "B"')
  await expect(second).toContainText('A & "B"')
  await expect(callouts.first()).toContainText("Example")
  await chooseSetting(page, "Callout type", "Warning")
  await expect(second).toHaveAttribute("data-docs-callout-type", "warning")
  const expected = markdown.replace(
    'type="note" title="Example">\n\nSecond.',
    'type="warning" title="A &amp; &quot;B&quot;">\n\nSecond.',
  )
  await expect.poll(() => backups(page)).toEqual([expected])
  page.once("dialog", (dialog) => void dialog.accept())
  await page.reload()
  await button(page, "Restore draft").click()
  await expect(panel).toBeVisible()
  await expect(panel.getByRole("radio", { name: "Components" })).toBeChecked()
  await expect(settingsField(page, "Title")).toHaveValue('A & "B"')
  await expect(second).toContainText('A & "B"')
  await expect(second).toHaveAttribute("data-docs-callout-type", "warning")
  await button(page, "Preview changes").click()
  await expect(panel).toContainText("Checks passed")
  expect(await readFile(file, "utf8")).toBe(markdown)
  await button(page, "Save changes").click()
  await expect.poll(() => readFile(file, "utf8")).toBe(expected)
})

test("the layout panel opens the real chrome menu and edits a site link without moving it", async ({
  page,
  startStudio,
}) => {
  const { url, file, root } = await startStudio({
    second: true,
    prepare: (root) =>
      writeFile(
        join(root, "docs.config.ts"),
        'export default {site:{title:"Orchard", theme:{navigationPreset:"sidebar", chrome:{regions:{after:[{href:"/guide/next/",label:"Read next"},{href:"/guide/start/",label:"Home"}]}}}}}',
      ),
  })
  await page.goto(new URL("/guide/start/?__docs_edit=1", url).href)
  await savedPage(page, "Start")
  const sidebar = page.locator(".nav-desktop")
  const link = sidebar.getByRole("link", { name: "Read next", exact: true })
  await expect(link).toBeVisible()
  await button(page, "Page settings").click()
  const panel = inspector(page)
  await panel.getByRole("radio", { name: "Layout" }).click()
  await panel
    .getByRole("button", { name: "Actions for Read next", exact: true })
    .click({ timeout: 5000 })
  const edit = page.getByRole("menuitem", { name: "Edit link" })
  await expect(edit).toBeVisible()
  await edit.click()
  const form = page.getByRole("dialog", { name: "Edit link" })
  const label = form.getByRole("textbox", { name: "Link label" })
  await expect(label).toHaveValue("Read next")
  await expect(form.getByRole("button", { name: "Save changes" })).toBeDisabled()
  await label.fill("Continue")
  await expect(sidebar.getByRole("link", { name: "Continue", exact: true })).toHaveAttribute(
    "href",
    "/guide/next/",
  )
  await form.getByRole("button", { name: "Cancel" }).click()
  await expect(link).toBeVisible()
  await link.hover()
  await sidebar.getByRole("button", { name: "Actions for Read next" }).click()
  await edit.click()
  await label.fill("Next guide")
  await form.getByRole("textbox", { name: "Link address" }).fill("/guide/next/#next")
  await Promise.all([
    page.waitForEvent("framenavigated", { predicate: (frame) => frame === page.mainFrame() }),
    form.getByRole("button", { name: "Save changes" }).click(),
  ])
  await savedPage(page, "Start")
  await expect(sidebar.getByRole("link", { name: "Next guide" })).toHaveAttribute(
    "href",
    "/guide/next/#next",
  )
  expect(await readFile(join(root, "docs.config.ts"), "utf8")).toMatch(/Next guide[\s\S]*Home/)
  expect(await readFile(file, "utf8")).toBe(source)
})

test("a narrow page can open settings through Studio, keep a draft and return to the article", async ({
  page,
  startStudio,
}) => {
  const { url, file } = await startStudio()
  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
  await page.goto(url)
  await studio(page)
  await tools(page)
    .getByRole("button", { name: "Page settings", exact: true })
    .click({ timeout: 5000 })
  const panel = inspector(page)
  await expect(panel).toBeInViewport({ ratio: 1 })
  await expect(tools(page)).toHaveCount(0)
  await settingsField(page, "Title").fill("A local title")
  await expect(page.locator("#main h1")).toHaveText("A local title")
  await expect(panel.getByRole("button", { name: "Preview changes" })).toBeInViewport({ ratio: 1 })
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [860, 500],
    [1024, 768],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect
      .poll(() =>
        panel.evaluate((node) => {
          const box = node.getBoundingClientRect()
          return (
            node.clientWidth >= node.scrollWidth - 1 &&
            box.left >= 0 &&
            box.right <= innerWidth + 1 &&
            box.bottom <= innerHeight + 1 &&
            box.top >= 0
          )
        }),
      )
      .toBe(true)
  }
  await button(page, "Settings actions").click()
  await page.getByRole("menuitem", { name: "Keep draft and exit" }).click()
  await expect(panel).toHaveCount(0)
  await expect(page.locator("#main h1")).toHaveText("Start")
  await button(page, "Restore draft").click()
  await expect(settingsField(page, "Title")).toHaveValue("A local title")
  await button(page, "Close page settings").click()
  await button(page, "Discard changes").click()
  await expect.poll(() => backups(page)).toEqual([])
  expect(await readFile(file, "utf8")).toBe(source)
})

test("two tabs keep independent browser drafts, including explicit deletion and undo", async ({
  page,
  startStudio,
}) => {
  const { url, file } = await startStudio()
  const other = await page.context().newPage()
  try {
    for (const tab of [page, other]) {
      await tab.goto(url)
      await studio(tab)
      await button(tab, "View source").click()
      await sourceEditor(tab).fill(source + (tab === page ? "One\n" : "Two\n"))
    }
    await expect
      .poll(async () => (await backups(page)).sort())
      .toEqual([source + "One\n", source + "Two\n"])
    await button(other, "Discard edits").click()
    await expect.poll(() => backups(page)).toEqual([source + "One\n"])
    await button(other, "Undo discard").click()
    await expect.poll(() => backups(page)).toHaveLength(2)
    await button(page, "Source actions").click()
    await page.getByRole("menuitem", { name: "Keep draft and return" }).click()
    const one = tools(page)
      .locator(".docs-studio-copy")
      .filter({ has: page.getByRole("button", { name: "Restore" }) })
    await expect(one).toHaveCount(2)
    await button(other, "Discard edits").click()
    await expect(one).toHaveCount(1)
    await button(page, "Draft actions").click()
    await page.getByRole("menuitem", { name: "Delete draft…" }).click()
    await expect(page.getByRole("alertdialog")).toBeVisible()
    await button(page, "Cancel").click()
    expect(await backups(page)).toEqual([source + "One\n"])
    await button(page, "Draft actions").click()
    await page.getByRole("menuitem", { name: "Delete draft…" }).click()
    await button(page, "Delete draft").click()
    await expect(one).toHaveCount(0)
    expect(await backups(page)).toEqual([])
    expect(await readFile(file, "utf8")).toBe(source)
  } finally {
    await other.close()
  }
})

async function fillStorage(page: Page) {
  await page.evaluate(() => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("docs-sdk:studio:draft:"))
        throw new DOMException("Full", "QuotaExceededError")
      write.call(this, key, value)
    }
  })
}

test("a full browser store never closes an unsaved source or discards the previous copy", async ({
  page,
  startStudio,
}) => {
  const { url, file } = await startStudio()
  await page.goto(url)
  await studio(page)
  await button(page, "View source").click()
  const original = source + "Local\n"
  await sourceEditor(page).fill(original)
  await expect.poll(() => backups(page)).toEqual([original])
  await fillStorage(page)
  await sourceEditor(page).fill(original + "More\n")
  await expect(tools(page).getByRole("alert")).toContainText("storage is unavailable")
  await button(page, "Source actions").click()
  await page.getByRole("menuitem", { name: "Keep draft and return" }).click()
  await expect(sourceEditor(page)).toHaveValue(original + "More\n")
  expect(await backups(page)).toEqual([original])
  await button(page, "Discard edits").click()
  await expect.poll(() => backups(page)).toEqual([])
  expect(await readFile(file, "utf8")).toBe(source)
})

test("a narrow conflict view keeps both MDX choices readable and keyboard accessible", async ({
  page,
  startStudio,
  browserName,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
  const card = (title: string, description: string) =>
    '  <Card title="' + title + '" description="' + description + '" href="/guide/start/" />'
  const original = card("Read the guide", "Start here")
  const mine = card("Publish your guide", "Check changes before publishing")
  const disk = card("Read the latest guide", "View the published guide")
  const markdown = "# Start\n\n<Cards>\n" + original + "\n</Cards>\n"
  const { url, file, root } = await startStudio({ markdown, mdx: true })
  const agent = await observeStudio(page, root)
  await page.goto(url)
  const panel = await studio(page)
  await button(page, "View source").click()
  await sourceEditor(page).fill(markdown.replace(original, mine))
  const external = markdown.replace(original, disk)
  await writeFile(file, external)
  await button(page, "Preview changes").click()
  const region = panel.getByRole("region", { name: "Conflicting text" })
  const group = region.getByRole("radiogroup", { name: "Choose the text to keep" })
  await expect(group.getByRole("radio")).toHaveCount(3)
  await expect(panel.getByText("start.mdx", { exact: true })).toBeVisible()
  await expect(region.getByText(/Start here/)).toHaveCount(0)
  await expect(group.locator("mark")).toHaveText([
    "Publish your",
    "Check changes before publishing",
    "Read the latest",
    "View the published guide",
  ])
  await expect(group.locator("code")).toHaveText([mine, disk])
  expect(await region.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  const accept = button(page, "Use merged draft")
  await expect(accept).toBeDisabled()
  await expect(accept).toBeInViewport({ ratio: 0.99 })
  await button(page, "Show original").click()
  await expect(region.getByText(/Start here/)).toBeInViewport()
  await expect(button(page, "Hide original")).toHaveAttribute("aria-expanded", "true")
  await button(page, "Hide original").click()
  expect(await agent()).toContain("Choose the text to keep")
  const draft = resolutionChoice(page, "Use draft")
  await group.getByText("Publish your", { exact: true }).click()
  await expect(draft).toBeChecked()
  await expect(accept).toBeEnabled()
  const phrase = await group.getByText("Read the latest", { exact: true }).boundingBox()
  if (!phrase) throw new Error("Missing disk text")
  await page.mouse.move(phrase.x + 1, phrase.y + 5)
  await page.mouse.down()
  await page.mouse.move(phrase.x + phrase.width - 1, phrase.y + 5, { steps: 8 })
  await page.mouse.up()
  expect(await page.evaluate(() => window.getSelection()?.toString())).toContain("latest")
  await expect(draft).toBeChecked()
  await draft.press("ArrowDown")
  const current = resolutionChoice(page, "Use disk")
  await expect(current).toBeChecked()
  await expect(current).toBeFocused()
  if (browserName === "chromium") {
    await page.emulateMedia({ forcedColors: "active" })
    await expect(current.locator("svg")).toBeVisible()
    await expect(group.locator("mark").first()).toHaveCSS("text-decoration-line", "underline")
  }
  await page.keyboard.press("ArrowDown")
  await expect(resolutionChoice(page, "Edit manually")).toBeFocused()
  await page.keyboard.press("Tab")
  const input = region.getByRole("textbox", { name: "Merged text" })
  await expect(input).toBeFocused()
  await expect(input).toHaveValue(disk)
  const combined = card("Publish your guide", "View the published guide")
  await input.fill(combined)
  await expect(accept).toBeInViewport({ ratio: 0.99 })
  await accept.click()
  await expect(sourceEditor(page)).toHaveValue(markdown.replace(original, combined))
  expect(await readFile(file, "utf8")).toBe(external)
})

test("a restored draft resolves multiple conflicts and rechecks a moving target", async ({
  page,
  startStudio,
  browserName,
}) => {
  const { url, file } = await startStudio()
  await page.goto(url)
  await studio(page)
  await button(page, "View source").click()
  const mine = source
    .replace("Install the SDK.", "Local instructions.")
    .replace("choose a collection", "choose a local source")
  await sourceEditor(page).fill(mine)
  await expect.poll(() => backups(page)).toEqual([mine])
  const external = source
    .replace("Install the SDK.", "External instructions.")
    .replace("choose a collection", "choose an external source")
  await writeFile(file, external)
  page.once("dialog", (dialog) => void dialog.accept())
  await page.reload()
  await button(page, "Restore draft").click()
  const panel = tools(page)
  await expect(panel.getByRole("heading", { name: "Resolve conflict 1 / 2" })).toBeVisible()
  const next = button(page, "Next conflict")
  const position = () => next.evaluate((el) => el.getBoundingClientRect().top)
  await next.click({ trial: true })
  const arrowTop = await position()
  await resolutionChoice(page, "Use draft").click()
  await button(page, "Next unresolved").click()
  await resolutionChoice(page, "Edit manually").click()
  const manual = panel.getByRole("textbox", { name: "Merged text" })
  await expect(manual).toBeFocused()
  expect(Math.abs((await position()) - arrowTop)).toBeLessThan(1)
  await expect(button(page, "Use merged draft")).toBeInViewport({ ratio: 0.99 })
  if (browserName === "chromium") {
    await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" })
    await expect(manual).toHaveCSS("border-top-style", "solid")
  }
  await manual.fill("My partial merge.")
  await page.reload()
  await button(page, "Restore draft").click()
  await expect(panel.getByRole("heading", { name: "Resolve conflict 2 / 2" })).toBeVisible()
  await expect(manual).toHaveValue("My partial merge.")
  await expect.poll(() => backups(page)).toEqual([mine])
  await resolutionChoice(page, "Use disk").click()
  await resolutionChoice(page, "Edit manually").click()
  await expect(manual).toHaveValue("My partial merge.")
  await resolutionChoice(page, "Use disk").click()
  await button(page, "Previous conflict").click()
  await expect(resolutionChoice(page, "Use draft")).toBeChecked()
  await button(page, "Use merged draft").click()
  const merged = external.replace("External instructions.", "Local instructions.")
  await expect(sourceEditor(page)).toHaveValue(merged)
  const latest = external + "Another disk change.\n"
  await writeFile(file, latest)
  await button(page, "Preview changes").click()
  await expect(sourceEditor(page)).toHaveValue(merged + "Another disk change.\n")
  await expect(panel).toContainText("Changes merged")
  expect(await readFile(file, "utf8")).toBe(latest)
  await expect(button(page, "Save reviewed changes")).toHaveCount(0)
})

test("page settings stay attached to the visible article during a background rebuild", async ({
  page,
  startStudio,
}) => {
  const { url, file } = await startStudio()
  await page.addInitScript(() => {
    const pending = () => {
      document.documentElement.dataset.pendingUpdate = "true"
    }
    window.addEventListener("docs:dev-update", pending, true)
    window.addEventListener("docs:before-dev-update-commit", pending, true)
  })
  await page.goto(url)
  await studio(page)
  await tools(page).getByRole("button", { name: "Page settings", exact: true }).click()
  await settingsField(page, "Title").fill("My title")
  const heading = page.locator("#main h1")
  await expect(heading).toHaveText("My title")
  const original = await heading.elementHandle()
  const external = source.replace("# Start", "# Another title")
  await writeFile(file, external)
  await expect(page.locator("html")).toHaveAttribute("data-pending-update", "true", {
    timeout: 15000,
  })
  await settingsField(page, "Title").fill("My next title")
  await expect(heading).toHaveText("My next title")
  expect(await original.evaluate((node) => node.isConnected)).toBe(true)
  await button(page, "Preview changes").click()
  await expect(button(page, "Merge changes")).toBeVisible()
  await button(page, "Close page settings").click()
  await button(page, "Keep editing").click()
  await expect(settingsField(page, "Title")).toHaveValue("My next title")
  await button(page, "Close page settings").click()
  await button(page, "Keep draft").click()
  await expect(heading).toHaveText("Another title")
  await expect(button(page, "Restore draft")).toBeVisible()
  await button(page, "Restore draft").click()
  const conflict = tools(page).getByRole("region", { name: "Merge changes" })
  await expect(conflict).toContainText("My next title")
  await expect(conflict).toContainText("Another title")
  await resolutionChoice(page, "Use draft").click({ timeout: 4000 })
  await button(page, "Use merged draft").click()
  await expect(sourceEditor(page)).toHaveValue(source.replace("# Start", "# My next title"))
  expect(await readFile(file, "utf8")).toBe(external)
})

test("page settings return keyboard focus to Studio and reveal invalid fields across sections", async ({
  page,
  startStudio,
  browserName,
}) => {
  const { url, file } = await startStudio()
  await page.goto(url)
  const toolsPanel = await studio(page)
  if (browserName === "chromium") {
    await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" })
    await expect(toolsPanel).toHaveCSS("outline-style", "solid")
    await expect(page.locator(".docs-dev-dock")).toHaveCSS("outline-style", "solid")
  }
  await toolsPanel.getByRole("button", { name: "Page settings" }).press("Enter")
  const panel = inspector(page)
  const order = settingsField(page, "Navigation order")
  if (browserName === "chromium") {
    await expect(order).toHaveCSS("border-top-style", "solid")
    await expect(settingsField(page, "Description")).toHaveCSS("border-top-style", "solid")
    await expect(button(page, "Preview changes")).toHaveCSS("border-top-style", "dashed")
  }
  await order.fill("later")
  await expect(order).toHaveAttribute("aria-invalid", "true")
  await panel.getByRole("radio", { name: "Layout" }).click()
  if (browserName === "chromium") {
    await page.keyboard.press("Tab")
    const sidebar = panel.getByRole("combobox", { name: "Sidebar" })
    await expect(sidebar).toBeFocused()
    await expect(sidebar).toHaveCSS("border-top-style", "solid")
    await expect(sidebar).toHaveCSS("outline-style", "solid")
  }
  await page.keyboard.press("Control+s")
  await expect(order).toBeFocused()
  await expect(order).toHaveValue("later")
  await button(page, "View page").focus()
  await page.keyboard.press("Control+z")
  await expect(order).toHaveValue("")
  await page.keyboard.press("Control+Shift+z")
  await expect(order).toHaveValue("later")
  await page.keyboard.press("Escape")
  await button(page, "Discard changes").press("Enter")
  await expect(button(page, "Studio")).toBeFocused()
  await expect.poll(() => backups(page)).toEqual([])
  expect(await readFile(file, "utf8")).toBe(source)
})

test("the layout editor changes existing dimension and navigation view controls in place", async ({
  page,
  startStudio,
}) => {
  const { url, file, root } = await startStudio({
    second: true,
    prepare: (root) =>
      writeFile(
        join(root, "docs.config.ts"),
        `import { nav } from "@docs-sdk-dev/core"
const brand = { palette: "green" }
export default {
  dimensions: {platform: {kind: "preference", values: ["Desktop", "Tablet"], default: "Desktop", persistence: "local"}},
  site: {
    title: "Orchard",
    navigation: {views: {shortcuts: [nav.document("guide/start"), nav.document("guide/next")]}},
    theme: {...brand, navigationPreset:"sidebar", chrome: {regions: {
      before: [{dimension:"platform",label:"Device",presentation:"segmented"}],
      after: [{view:"shortcuts", label:"Guide", presentation:"picker", /* Top level */ depth:1}]
    }}}
  }
}`,
      ),
  })
  await page.goto(new URL("/guide/start/?__docs_edit=1", url).href)
  for (const [name, action, next, presentation] of [
    ["Device", "Edit dimension selector", "Platform", "Picker"],
    ["Guide", "Edit navigation view", "Chapters", "List"],
  ] as const) {
    await savedPage(page, "Start")
    await button(page, "Page settings").click()
    const panel = inspector(page)
    await panel.getByRole("radio", { name: "Layout" }).click()
    await panel
      .getByRole("button", { name: "Actions for " + name, exact: true })
      .click({ timeout: 5000 })
    await page.getByRole("menuitem", { name: action }).click()
    const form = page.getByRole("dialog", { name: action })
    const label = form.getByRole("textbox", { name: "Label" })
    await expect(label).toHaveValue(name)
    const save = form.getByRole("button", { name: "Save changes" })
    await expect(save).toBeDisabled()
    await label.fill(next)
    await form.getByRole("combobox", { name: "Presentation" }).click()
    await page.getByRole("option", { name: presentation, exact: true }).click()
    await Promise.all([
      page.waitForEvent("framenavigated", { predicate: (frame) => frame === page.mainFrame() }),
      save.click(),
    ])
  }
  await savedPage(page, "Start")
  const config = await readFile(join(root, "docs.config.ts"), "utf8")
  expect(config).toMatch(/Platform[\s\S]*picker[\s\S]*Chapters[\s\S]*list/)
  expect(config).toContain("...brand, navigationPreset:")
  expect(config).toContain('presentation:"list", /* Top level */ depth:1')
  expect(await readFile(file, "utf8")).toBe(source)
  await button(page, "Page settings").click()
  const panel = inspector(page)
  await panel.getByRole("radio", { name: "Layout" }).click()
  for (const item of ["Platform", "Chapters"])
    await expect(
      panel.getByRole("button", { name: "Actions for " + item, exact: true }),
    ).toBeVisible()
})

test("a full browser store preserves the last inline backup when accepting a manual merge", async ({
  page,
  startStudio,
}) => {
  const { url, file } = await startStudio()
  await page.goto(url)
  await savedPage(page, "Start")
  await page.locator("#main p").first().click()
  await page.keyboard.press("End")
  await page.keyboard.insertText(" More.")
  const mine = source.replace("SDK.", "SDK. More.")
  await expect.poll(() => backups(page)).toEqual([mine])
  const disk = source.replace("Install the SDK.", "Check the SDK.")
  await writeFile(file, disk)
  await button(page, "Save page").click()
  await button(page, "Merge changes").click()
  await resolutionChoice(page, "Edit manually").click()
  const manual = tools(page).getByRole("textbox", { name: "Merged text" })
  await manual.fill("Install and check the SDK.")
  await fillStorage(page)
  await button(page, "Use merged draft").click()
  await expect(sourceEditor(page)).toHaveValue(source.replace("Install", "Install and check"))
  await expect(tools(page).getByRole("alert")).toContainText("storage is unavailable")
  expect(await backups(page)).toEqual([mine])
  expect(await readFile(file, "utf8")).toBe(disk)
  await button(page, "Discard edits").click()
  await expect.poll(() => backups(page)).toEqual([])
})

test("draft recovery does not reuse stale conflict choices after another disk change", async ({
  page,
  startStudio,
}) => {
  const { url, file } = await startStudio()
  await page.goto(url)
  await studio(page)
  await button(page, "View source").click()
  const mine = source.replace("Install", "Download")
  await sourceEditor(page).fill(mine)
  await writeFile(file, source.replace("Install", "Check"))
  await button(page, "Preview changes").click()
  await resolutionChoice(page, "Use disk").click()
  await expect(resolutionChoice(page, "Use disk")).toBeChecked()
  const latest = source.replace("Install", "Update")
  await writeFile(file, latest)
  page.once("dialog", (dialog) => void dialog.accept())
  await page.reload()
  await button(page, "Restore draft").click()
  await expect(tools(page)).toContainText("The file changed again")
  await expect(resolutionChoice(page, "Use disk")).not.toBeChecked()
  await expect(resolutionChoice(page, "Use draft")).not.toBeChecked()
  await expect(tools(page)).toContainText("Update the SDK.")
  expect(await readFile(file, "utf8")).toBe(latest)
  expect(await backups(page)).toEqual([mine])
})

test("keeping a draft recreates a missing browser copy without losing later edits", async ({
  page,
  startStudio,
}) => {
  const { url } = await startStudio()
  await page.goto(url)
  await studio(page)
  await button(page, "View source").click()
  const mine = source + "New paragraph.\n"
  await sourceEditor(page).fill(mine)
  await expect.poll(() => backups(page)).toEqual([mine])
  const other = await page.context().newPage()
  try {
    await other.goto(url)
    await other.evaluate(() => localStorage.clear())
    await expect.poll(() => backups(other)).toEqual([mine])
    const latest = mine + "Afterwards.\n"
    await sourceEditor(page).fill(latest)
    await expect.poll(() => backups(page)).toEqual([latest])
    await page.evaluate(() => localStorage.clear())
    await button(page, "Source actions").click()
    await page.getByRole("menuitem", { name: "Keep draft and return" }).click()
    await expect(tools(page).getByRole("button", { name: "Restore", exact: true })).toBeVisible()
    expect(await backups(page)).toEqual([latest])
  } finally {
    await other.close()
  }
})

test("Studio keeps a single add button and edits product tabs in the real header", async ({
  page,
  startStudio,
}) => {
  const initial = `import { nav } from "@docs-sdk-dev/core"
const brand = { palette: "green" }
export default {
  site: {
    title: "Orchard",
    navigation: {views: {products: [
      nav.group("Guide", [
        nav.group("Learn", [nav.document("guide/start")], { id: "learn", role: "section" }),
        nav.group("Write", [nav.document("guide/next")], { id: "write", role: "section" }),
      ], { id: "guide", role: "product" })
    ]}},
    theme: {
      ...brand,
      chrome: {
        tree: { view: "products", depth: 2 },
        regions: {
          brand: [{ view: "products", presentation: "brand" }],
          primary: [{ view: "products", /* sections */ depth: 1, presentation: 'tabs' }],
        },
      },
    },
  },
}`
  const { url, file, root } = await startStudio({
    second: true,
    prepare: (root) => writeFile(join(root, "docs.config.ts"), initial),
  })
  await page.goto(new URL("/guide/start/?__docs_edit=1", url).href)
  await savedPage(page, "Start")
  const nav = page.locator(".bar .docs-product-sections")
  await expect(nav.getByRole("link", { name: "Learn" })).toBeVisible()
  const plus = page.locator(".docs-dev-layout-add:visible")
  await expect(plus).toHaveCount(1)
  await expect(plus).toHaveAccessibleName("Add item")
  await nav.dispatchEvent("dragstart", {
    dataTransfer: await page.evaluateHandle(() => new DataTransfer()),
  })
  await expect(page.locator('[data-layout-region="article"][data-dragging]')).toBeVisible()
  await nav.dispatchEvent("dragend")
  await expect(plus).toHaveCount(1)
  await button(page, "Page settings").click()
  const panel = inspector(page)
  await panel.getByRole("radio", { name: "Layout" }).click()
  await panel.getByRole("button", { name: "Add item", exact: true }).click()
  const popover = page
    .getByRole("dialog")
    .filter({ has: page.getByRole("combobox", { name: "Placement" }) })
  const link = popover.getByRole("textbox", { name: "Link label" })
  await link.fill("Start here")
  await popover.getByRole("textbox", { name: "Link address" }).fill("/guide/start/")
  await popover.getByRole("combobox", { name: "Placement" }).click()
  await page.getByRole("option", { name: "Article header" }).click()
  await expect(link).toHaveValue("Start here")
  await expect(popover.getByRole("textbox", { name: "Link address" })).toHaveValue("/guide/start/")
  await popover.getByRole("button", { name: "Cancel" }).click()
  await expect(plus).toBeFocused()
  await nav.hover()
  await nav.getByRole("button", { name: "Actions for products" }).click()
  await page.getByRole("menuitem", { name: "Edit navigation view" }).click()
  const form = page.getByRole("dialog", { name: "Edit navigation view" })
  await form.getByRole("combobox", { name: "Presentation" }).click()
  await page.getByRole("option", { name: "Links", exact: true }).click()
  await Promise.all([
    page.waitForEvent("framenavigated", { predicate: (frame) => frame === page.mainFrame() }),
    form.getByRole("button", { name: "Save changes" }).click(),
  ])
  await savedPage(page, "Start")
  await expect(page.locator('.bar .docs-composition[data-region="primary"]')).toBeVisible()
  expect(await readFile(join(root, "docs.config.ts"), "utf8")).toBe(
    initial.replace("'tabs'", "'links'"),
  )
  expect(await readFile(file, "utf8")).toBe(source)
})

test.describe("Studio on touch screens", () => {
  test.use({ hasTouch: true })
  test("a long conflict keeps actions in reach and cancels safely after rotation", async ({
    page,
    startStudio,
  }) => {
    const { url, file } = await startStudio()
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto(url)
    const panel = await studio(page)
    await button(page, "View source").tap()
    const insert = (line: string) => source.replace("Install the SDK.", "Install the SDK.\n" + line)
    const mine = insert("Check your project. ".repeat(40))
    const line = "Keep the installed package in sync."
    const disk = insert(line)
    await sourceEditor(page).fill(mine)
    await writeFile(file, disk)
    await button(page, "Preview changes").tap()
    const comparison = panel.getByRole("region", { name: "Conflicting text" })
    const accept = button(page, "Use merged draft")
    await expect(accept).toBeInViewport({ ratio: 0.99 })
    await button(page, "Show original").tap()
    await expect(comparison.getByText("No text")).toBeInViewport()
    await comparison.getByText("Use disk", { exact: true }).tap()
    await expect(resolutionChoice(page, "Use disk")).toBeChecked()
    await comparison.getByText("Edit manually", { exact: true }).tap()
    const editor = comparison.getByRole("textbox", { name: "Merged text" })
    await expect(editor).toHaveValue(line)
    await expect(editor).toBeInViewport({ ratio: 0.99 })
    await expect(accept).toBeInViewport({ ratio: 0.99 })
    await page.setViewportSize({ width: 568, height: 320 })
    await panel.getByRole("button", { name: "Cancel", exact: true }).tap()
    await expect(sourceEditor(page)).toHaveValue(mine)
    expect(await readFile(file, "utf8")).toBe(disk)
  })

  test("adding a control shows the full placement and keeps its selection through rotation", async ({
    page,
    startStudio,
  }) => {
    const initial = `export default {
      dimensions: {platform: {kind: "preference", values: ["Desktop", "Tablet"], default: "Desktop", persistence: "local"}},
      site: {title: "Orchard"}
    }`
    const { url, root } = await startStudio({
      prepare: (root) => writeFile(join(root, "docs.config.ts"), initial),
    })
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto(new URL("/guide/start/?__docs_edit=1", url).href)
    await savedPage(page, "Start")
    const add = button(page, "Add item")
    await expect(add).toBeVisible()
    await add.tap()
    const form = page.getByRole("dialog", { name: "Add item", exact: true })
    const placement = form.getByRole("combobox", { name: "Placement" })
    await placement.tap()
    await page.getByRole("option", { name: "Above sidebar navigation" }).tap()
    const value = placement.locator('[data-slot="select-value"]')
    await expect(value).toHaveText("Above sidebar navigation")
    await expect.poll(() => value.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await form.getByRole("combobox", { name: "Item type" }).tap()
    await page.getByRole("option", { name: "Dimension selector" }).tap()
    const dimension = form.getByRole("combobox", { name: "Dimension", exact: true })
    await expect(dimension).toHaveText("Choose…")
    const apply = form.getByRole("button", { name: "Add item", exact: true })
    await expect(apply).toBeDisabled()
    await dimension.tap()
    await page.getByRole("option", { name: "platform", exact: true }).tap()
    await expect(dimension).toHaveText("platform")
    await page.setViewportSize({ width: 568, height: 320 })
    await expect(apply).toBeEnabled()
    await expect(form).toBeInViewport({ ratio: 0.99 })
    await expect(dimension).toHaveText("platform")
    await form.getByRole("button", { name: "Cancel" }).tap()
    await expect(form).toHaveCount(0)
    expect(await readFile(join(root, "docs.config.ts"), "utf8")).toBe(initial)
  })

  for (const dock of [4, 1])
    test(
      "the selected card stays visible with dock " + dock + " through rotation",
      async ({ page, startStudio }) => {
        const markdown =
          "# Start\n\n" +
          "A longer introduction.\n\n".repeat(15) +
          '<Cards>\n  <Card title="Read later" description="An example" href="/guide/start/" />\n</Cards>\n'
        const { url, file } = await startStudio({ markdown, mdx: true })
        await page.setViewportSize({ width: 375, height: 706 })
        await page.addInitScript(
          (dock) => localStorage.setItem("docs-sdk:dev-toolbar", JSON.stringify({ dock })),
          dock,
        )
        await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
        await page.goto(url)
        await studio(page)
        await tools(page).getByRole("button", { name: "Page settings", exact: true }).tap()
        const panel = inspector(page)
        await panel.getByRole("radio", { name: "Components" }).tap()
        await panel.getByRole("button", { name: /Read later/ }).tap()
        await settingsField(page, "Title").fill("Read the guide")
        const selected = page.locator("#main [data-docs-picked]")
        await expect(selected).toContainText("Read the guide")
        for (const [width, height] of [
          [375, 706],
          [844, 390],
          [568, 320],
          [320, 568],
          [768, 1024],
          [390, 844],
        ] as const) {
          await page.setViewportSize({ width, height })
          await expect
            .poll(
              () =>
                selected.evaluate((card) => {
                  const rect = card.getBoundingClientRect()
                  const main = card.closest("main")!.getBoundingClientRect()
                  const panel = document.querySelector(".docs-arrange")!
                  const dock = document.querySelector(".docs-arrange-dock")!
                  const tray = panel.getBoundingClientRect()
                  const tools = dock.getBoundingClientRect()
                  return {
                    visible:
                      rect.top >= Math.max(0, main.top) - 1 &&
                      rect.bottom <= Math.min(innerHeight, main.bottom) + 1,
                    unobstructed: rect.bottom <= tray.top || rect.right <= tray.left,
                    fit:
                      tray.left >= 0 &&
                      tray.top >= 0 &&
                      tray.right <= innerWidth + 1 &&
                      (tray.bottom <= tools.top || tools.bottom <= tray.top) &&
                      tools.bottom <= innerHeight + 1,
                    overflow:
                      panel.scrollWidth > panel.clientWidth + 1 ||
                      dock.scrollWidth > dock.clientWidth + 1,
                  }
                }),
              { message: width + "x" + height },
            )
            .toEqual({ visible: true, unobstructed: true, fit: true, overflow: false })
        }
        await button(page, "View page").tap()
        await expect(panel).toHaveCount(0)
        await expect(
          page.locator("#main").getByText("Read the guide", { exact: true }),
        ).toBeVisible()
        await button(page, "Page settings").tap()
        await expect(settingsField(page, "Title")).toHaveValue("Read the guide")
        await button(page, "Close page settings").tap()
        await button(page, "Discard changes").tap()
        await expect(page.locator("#main").getByText("Read later", { exact: true })).toBeVisible()
        expect(await readFile(file, "utf8")).toBe(markdown)
      },
    )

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

// Hold a real composition open past the preview debounce. Only committed
// characters belong in a draft request, even if conversion takes longer.
async function composeInPreview(page: Page) {
  const ime = await page.context().newCDPSession(page)
  try {
    await ime.send("Input.imeSetComposition", {
      text: "caogao",
      selectionStart: 6,
      selectionEnd: 6,
    })
    await expect(
      page.waitForRequest("**/__docs/workbench/draft-preview", { timeout: 420 }),
    ).rejects.toThrow(/Timeout/)
    await ime.send("Input.insertText", { text: "草稿" })
    await expect(page.frameLocator("iframe").locator("#main")).toContainText("草稿")
  } finally {
    await ime.detach()
  }
}

test("Studio edits a template on a narrow page and keeps the form and JSON in sync", async ({
  page,
  startStudio,
  browserName,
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
  await button(page, "Preview sizes").click()
  const live = page.frameLocator("iframe").locator("#main")
  await expect(live).toContainText("Updated text", { timeout: 15000 })
  await expect(live.locator(":scope > section[id]")).toHaveCount(3)
  await expect(live.locator(":scope > section[id]").nth(1)).toHaveId("footer")
  if (browserName === "chromium") {
    await page.setViewportSize({ width: 1280, height: 800 })
    await button(page, "Preview beside editor").click()
    await field.focus()
    await field.press("End")
    await composeInPreview(page)
    await field.fill("Updated text")
    await page.setViewportSize({ width: 320, height: 656 })
  }
  await button(page, "Done").click()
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

const referencePage = [
  "# Start",
  "",
  "Call `selectFruit` to choose fruit.",
  "",
  "```ts",
  'import { selectFruit } from "fruit"',
  "selectFruit(basket, [])",
  "```",
  "",
].join("\n")

async function inPageReview(
  page: Page,
  start: (options?: ProjectOptions) => Promise<Project>,
  { markdown = referencePage, sidebar = false }: { markdown?: string; sidebar?: boolean } = {},
) {
  const project = await start({
    markdown,
    second: sidebar,
    api: {
      before: "export function selectFruit(basket: string) {}",
      after: "export function selectFruit(basket: string, filters: string[] = []) {}",
    },
    async prepare(root) {
      await writeFile(
        join(root, "docs.config.ts"),
        `export default {
        site: {title: "Orchard", ${sidebar ? 'theme: {navigationPreset:"sidebar"}' : ""}},
        editions: {defaultLocale:"en", locales:["en","zh-CN"]},
        urls: {editions:"values",omitDefaults:true},
      }`,
      )
      const directory = join(root, "content/pages/guide/@locale=zh-CN")
      await mkdir(directory)
      await writeFile(
        join(directory, "start.md"),
        markdown
          .replace("Start", "简介")
          .replace("Call", "调用")
          .replace(" to choose fruit.", " 选择水果。"),
      )
    },
  })
  const dialog = await review(page, new URL("/guide/start/?__docs_edit=1", project.url).href)
  await dialog.getByRole("textbox", { name: "Git baseline" }).fill("HEAD")
  await dialog.getByRole("button", { name: "Start review" }).click()
  await expect(button(page, "Review in page")).toBeVisible({ timeout: 20_000 })
  await expect(tab(page, "Review · 1")).toBeVisible()
  await expect(tools(page).locator(".docs-studio-finding")).toHaveCount(1)
  await button(page, "Review in page").click()
  await expect(tools(page)).toHaveCount(0)
  return project
}

test("in-page review tracks exact calls, previews an optional parameter and keeps native undo and save", async ({
  page,
  startStudio,
}) => {
  await page.emulateMedia({ colorScheme: "light" })
  const { file } = await inPageReview(page, startStudio)
  const rail = page.getByRole("region", { name: "In-page review" })
  const target = page.locator("#main p").filter({ hasText: "selectFruit" })
  await expect(rail).toContainText("0/2 checked")
  const example = rail.getByRole("button", { name: /Example call/ })
  await expect(example).toContainText("L7")
  await example.click()
  await expect(example).toHaveAttribute("aria-current", "location")
  await expect
    .poll(() =>
      page.evaluate(() => {
        const range = Array.from(CSS.highlights.get("docs-studio-reference") ?? [])[0]
        if (!range) return
        return [
          String(range),
          range.startContainer.parentElement?.closest("pre")?.textContent?.includes("import"),
          getSelection()?.toString(),
        ]
      }),
    )
    .toEqual(["selectFruit", true, ""])
  const related = await page.evaluate(() => {
    const range = Array.from(CSS.highlights.get("docs-studio-related") ?? [])[0] as Range
    const box = range.getBoundingClientRect()
    return { text: String(range), x: box.x + box.width / 2, y: box.y + box.height / 2 }
  })
  expect(related.text).toBe("selectFruit")
  await page.mouse.click(related.x, related.y)
  await expect(rail.getByRole("button", { name: /Explanation/ })).toHaveAttribute(
    "aria-current",
    "location",
  )
  await expect(page.locator("#main")).toBeFocused()
  await button(page, "Preview note").click()
  await expect(target).toHaveAttribute("data-docs-review-addition", /filters parameter is optional/)
  await expect(button(page, "Dismiss")).toBeFocused()
  await expect(button(page, "Save page")).toBeDisabled()
  await page.keyboard.press("Escape")
  await expect(target).not.toHaveAttribute("data-docs-review-addition")
  await expect(button(page, "Preview note")).toBeFocused()
  await button(page, "Preview note").click()
  await button(page, "Add to draft").click()
  await expect(target).toContainText("filters parameter is optional")
  await expect(button(page, "Save page")).toBeEnabled()
  await expect(rail.getByRole("radio", { name: "简中" })).toBeDisabled()
  expect(await readFile(file, "utf8")).toBe(referencePage)
  await button(page, "Live preview").click()
  const frame = page.frameLocator("iframe")
  await expect(frame.locator("#main p")).toContainText("filters parameter is optional")
  const inheritsTheme = () =>
    target.evaluate((node) =>
      [...node.querySelectorAll(":scope > span[style]")].every(
        (span) => getComputedStyle(span).color === getComputedStyle(node).color,
      ),
    )
  const light = await target.evaluate((node) => getComputedStyle(node).color)
  await page.emulateMedia({ colorScheme: "dark" })
  await expect(target).not.toHaveCSS("color", light)
  await expect.poll(inheritsTheme).toBe(true)
  await button(page, "Show saved page").click()
  await expect(frame.locator("#main")).not.toContainText("filters")
  await button(page, "Done").click()
  await expect(rail).toBeVisible()
  await target.click()
  await page.keyboard.press("ControlOrMeta+z")
  await expect(target).not.toContainText("filters")
  await expect(button(page, "Save page")).toBeDisabled()
  await button(page, "Preview note").click()
  await button(page, "Add to draft").click()
  await page.keyboard.press("ControlOrMeta+z")
  await expect(button(page, "Save page")).toBeDisabled()
  await page.keyboard.press("ControlOrMeta+Shift+z")
  await expect(target).toContainText("filters parameter is optional")
  await expect(button(page, "Save page")).toBeEnabled()
  await expect.poll(inheritsTheme).toBe(true)
  await expect(target.locator("code[style]")).toHaveCount(0)
  await button(page, "Save page").click()
  await expect
    .poll(() => readFile(file, "utf8"), { timeout: 15000 })
    .toBe(
      referencePage.replace(
        "fruit.",
        "fruit. The `filters` parameter is optional and defaults to `[]`.",
      ),
    )
})

test("in-page review makes room for editing on a short phone and expands again on undo", async ({
  page,
  startStudio,
  browserName,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const { file } = await inPageReview(page, startStudio)
  const rail = page.getByRole("region", { name: "In-page review" })
  await expect(rail.getByRole("heading", { name: "selectFruit" })).toBeInViewport({ ratio: 1 })
  await expect(rail.getByRole("button", { name: /Example call/ })).toBeInViewport({ ratio: 1 })
  if (browserName === "chromium") {
    await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" })
    await button(page, "Preview note").focus()
    await expect(button(page, "Preview note")).toHaveCSS("border-top-style", "solid")
    const current = rail.locator('[aria-current="location"]')
    await expect(current).toHaveCSS("border-inline-start-style", "solid")
    await expect(current).toHaveCSS("outline-style", "none")
    await expect(rail).toHaveCSS("animation-name", "none")
  }
  await expect
    .poll(async () => (await page.locator(".docs-dev-dock").boundingBox())!.height)
    .toBeLessThan(55)
  await rail.getByRole("button", { name: /api\.ts/ }).click()
  await expect(page.getByRole("dialog", { name: "Code evidence" })).toContainText("selectFruit")
  await page.keyboard.press("Escape")
  await page.setViewportSize({ width: 390, height: 480 })
  await button(page, "Preview note").click()
  await button(page, "Add to draft").click()
  await expect(button(page, "Expand review")).toBeVisible()
  await expect(rail).toContainText("Added to draft")
  expect((await rail.boundingBox())!.height).toBeLessThan(60)
  await expect(page.locator("#main")).toBeFocused()
  await page.keyboard.press("ControlOrMeta+z")
  await expect(button(page, "Preview note")).toBeVisible()
  await expect(button(page, "Save page")).toBeDisabled()
  expect(await readFile(file, "utf8")).toBe(referencePage)
})

test("in-page review keeps tablet navigation and reading width when the outline disappears", async ({
  page,
  startStudio,
}) => {
  await page.setViewportSize({ width: 768, height: 1024 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await inPageReview(page, startStudio, { sidebar: true })
  const panel = page.getByRole("region", { name: "In-page review" })
  const article = page.locator("#main")
  const sidebar = page.locator(".layout > .ui-sidebar-rail")
  await expect(sidebar).toBeVisible()
  await expect(panel).toBeVisible()
  await expect.poll(async () => (await article.boundingBox())!.width).toBeGreaterThan(500)
  const bounds = (await panel.boundingBox())!
  const nav = (await sidebar.boundingBox())!
  expect(bounds.x).toBeGreaterThan(nav.x + nav.width)
  expect(bounds.y).toBeGreaterThan(600)
  const change = (await panel.getByRole("heading", { name: "selectFruit" }).boundingBox())!
  const prose = panel.getByRole("button", { name: /Explanation/ })
  expect((await prose.boundingBox())!.x).toBeGreaterThan(change.x + change.width)
  await prose.press("ArrowDown")
  await expect(panel.getByRole("button", { name: /Example call/ })).toBeFocused()
  await page.setViewportSize({ width: 1024, height: 768 })
  await expect.poll(async () => (await panel.boundingBox())!.x).toBeGreaterThan(650)
  const body = (await article.boundingBox())!
  expect(body.x + body.width).toBeLessThan((await panel.boundingBox())!.x)
  await page.setViewportSize({ width: 768, height: 1024 })
  await page.keyboard.press("ArrowUp")
  await expect(prose).toBeFocused()
  await button(page, "Preview note").click()
  await button(page, "Add to draft").click()
  await expect(button(page, "Expand review")).toBeVisible()
  await expect(article).toBeFocused()
  await page.keyboard.press("ControlOrMeta+z")
  await expect(button(page, "Preview note")).toBeVisible()
  await expect(button(page, "Save page")).toBeDisabled()
})

test("in-page review opens the exact example line for manual editing without copying a suggestion", async ({
  page,
  startStudio,
}) => {
  const { file } = await inPageReview(page, startStudio)
  const rail = page.getByRole("region", { name: "In-page review" })
  await rail.getByRole("button", { name: /Example call/ }).click()
  await expect(rail).toContainText("Includes the new argument")
  await expect(button(page, "Preview note")).toHaveCount(0)
  await button(page, "Edit source").click()
  const editor = sourceEditor(page)
  await expect(editor).toHaveValue(referencePage)
  await expect(editor).toBeFocused()
  expect(
    await editor.evaluate((node: HTMLTextAreaElement) =>
      node.value.slice(node.selectionStart, node.selectionEnd),
    ),
  ).toBe("selectFruit(basket, [])")
  await expect(rail).toHaveCount(0)
  await expect(page.locator("[data-docs-review-covered]")).toHaveCount(0)
  expect(await readFile(file, "utf8")).toBe(referencePage)
})

test("in-page review keeps a linked API and a long example clear of the tray after switching languages and rotating", async ({
  page,
  startStudio,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  const middle = "Choose a piece of fruit. ".repeat(9) + "\n\n"
  const markdown =
    referencePage
      .replace("Call", middle.repeat(12) + "Call")
      .replace(
        "selectFruit(basket",
        "const fruit = " + "store.".repeat(12) + "selectFruit(basket",
      ) + "\n[Detailed options](https://example.test/api/selectFruit/)\n"
  await inPageReview(page, startStudio, { markdown })
  const rail = page.locator(".docs-review-tray")
  async function visible(text: string) {
    await expect
      .poll(() =>
        page.evaluate(() => {
          const range = Array.from(CSS.highlights.get("docs-studio-reference") ?? [])[0]
          if (!(range instanceof Range)) return
          const box = range.getBoundingClientRect()
          const main = document.getElementById("main")!.getBoundingClientRect()
          const tray = document.querySelector(".docs-review-tray")!.getBoundingClientRect()
          const element = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
          if (
            box.top >= main.top &&
            box.left >= main.left &&
            box.right <= main.right &&
            (box.bottom <= tray.top || box.right <= tray.left) &&
            element?.closest("#main")
          )
            return String(range)
        }),
      )
      .toBe(text)
  }
  await visible("selectFruit")
  await rail.getByRole("button", { name: /Explanation/ }).press("End")
  await expect(rail.getByRole("button", { name: /API reference/ })).toBeFocused()
  await visible("Detailed options")
  await page.keyboard.press("ArrowUp")
  await visible("selectFruit")
  await rail.getByRole("radio", { name: "简中" }).click()
  await expect(rail.getByRole("button", { name: /调用示例/ })).toHaveAttribute(
    "aria-current",
    "location",
  )
  expect(new URL(page.url()).search).toBe("")
  await visible("selectFruit")
  await page.setViewportSize({ width: 844, height: 390 })
  await visible("selectFruit")
  await rail.getByRole("button", { name: /API 引用/ }).click()
  await visible("Detailed options")
  await page.setViewportSize({ width: 320, height: 680 })
  await visible("Detailed options")
  await button(page, "关闭审阅").click()
  await expect(page.locator("#main")).not.toHaveCSS("--docs-review-clearance", /px/)
  expect(await page.evaluate(() => CSS.highlights.has("docs-studio-related"))).toBe(false)
})

test("in-page review groups editions, confirms independently, reopens and restores the outline", async ({
  page,
  startStudio,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  const { file } = await inPageReview(page, startStudio)
  const tray = page.locator(".docs-review-tray")
  await expect(tray).toHaveAttribute("data-compact", "")
  await button(page, "Minimize review").click()
  await expect(button(page, "No change needed")).toBeHidden()
  await button(page, "Expand review").click()
  await expect(tray).toBeInViewport({ ratio: 1 })
  await button(page, "No change needed").click()
  await expect(tray).toContainText("已核对 1/2", { timeout: 15000 })
  expect(new URL(page.url()).pathname).toBe("/zh-CN/guide/start/")
  expect(new URL(page.url()).search).toBe("")
  await button(page, "无需修改").click()
  await expect(tray).toContainText("已核对 2/2")
  await button(page, "返回审阅").click()
  await expect(tab(page, "审阅")).toBeVisible()
  await expect(tools(page).getByText(/查看已核对的项目/)).toBeVisible()
  await tools(page)
    .getByText(/查看已核对的项目/)
    .click()
  await button(page, "原位审阅").click()
  await button(page, "撤销确认").click()
  await expect(tray).toContainText("已核对 1/2")
  await page.setViewportSize({ width: 1440, height: 900 })
  await button(page, "关闭审阅").click()
  await expect(tray).toHaveCount(0)
  await expect(page.locator("[data-docs-review-covered]")).toHaveCount(0)
  expect(await page.evaluate(() => CSS.highlights.has("docs-studio-reference"))).toBe(false)
  expect(await readFile(file, "utf8")).toBe(referencePage)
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

test("draft preview requires the right origin, publication route, source file and revision and never issues a write token", async ({
  page,
  startStudio,
}) => {
  const { file, server } = await startStudio({ basePath: "/docs", second: true })
  const origin = new URL(server.url).origin
  const api = origin + "/__docs/workbench/"
  const path = "content/pages/guide/start.md"
  const saved = await page.request.post(api + "source", {
    headers: { origin },
    data: { file: path },
  })
  expect(saved.status()).toBe(200)
  const { revision } = (await saved.json()) as { revision: string }
  const request = {
    file: path,
    route: "/docs/guide/start/",
    expected: revision,
    candidate: source.replace("Install the SDK.", "**Unsaved preview**."),
  }
  const preview = (changes: Partial<typeof request>, from = origin) =>
    page.request.post(api + "draft-preview", {
      headers: { origin: from },
      data: { ...request, ...changes },
    })
  expect((await preview({}, "https://untrusted.example")).status()).toBe(403)
  for (const invalid of [
    { route: "/guide/start/" },
    { route: "/docs/guide/next/" },
    { file: "docs.config.ts" },
    { file: "../content/pages/guide/start.md" },
    { expected: "stale" },
  ])
    expect((await preview(invalid)).status()).toBe(400)
  const response = await preview({})
  expect(response.status()).toBe(200)
  const rendered = (await response.json()) as { sections: { html: string }[] }
  expect(rendered).not.toHaveProperty("review")
  expect(rendered.sections[0]?.html).toContain("<strong>Unsaved preview</strong>")
  const published = await page.request.get(origin + request.route)
  expect(published.status()).toBe(200)
  expect(await published.text()).not.toContain("Unsaved preview")
  expect(await readFile(file, "utf8")).toBe(source)
})

test("live preview follows inline edits and history across three widths without applying or publishing", async ({
  page,
  startStudio,
}) => {
  await page.setViewportSize({ width: 1366, height: 860 })
  const { url, file } = await startStudio({ basePath: "/docs", ssr: true })
  await page.goto(url)
  await savedPage(page, "Start")
  const errors: string[] = []
  page.on("console", (message) => {
    if (message.type() === "error" && /sandboxed|base-uri/.test(message.text()))
      errors.push(message.text())
  })
  const calls: string[] = []
  page.on("request", (request) => {
    if (request.method() === "POST") calls.push(new URL(request.url()).pathname.split("/").at(-1)!)
  })
  await button(page, "Live preview").click()
  const frame = page.frameLocator("iframe")
  const preview = page.locator(".docs-studio-preview")
  await expect(preview).toHaveAttribute("data-split", "page")
  await expect(frame.locator("#main h1")).toHaveText("Start")
  const paragraph = page.locator("#main p").filter({ hasText: "Install the SDK." })
  await paragraph.click()
  await page.keyboard.press("End")
  await page.keyboard.type(" Read on.")
  await expect(page.locator("#main")).toBeFocused()
  await expect(frame.locator("#main")).toContainText("Install the SDK. Read on.")
  await expect(frame.locator("[contenteditable=true], #docs-dev-toolbar, script")).toHaveCount(0)
  await expect(frame.locator("a[href], area[href], form")).toHaveCount(0)
  await expect(page.getByRole("dialog", { name: "Draft preview" })).toBeVisible()
  await button(page, "Show saved page").click()
  await expect(frame.locator("#main")).not.toContainText("Read on.")
  await button(page, "Show draft").click()
  await expect(frame.locator("#main")).toContainText("Read on.")
  await paragraph.click()
  await page.keyboard.press("Escape")
  await expect(preview).toBeHidden()
  await expect(page.locator("#main")).toBeFocused()
  await button(page, "Live preview").click()
  await expect(frame.locator("#main")).toContainText("Read on.")
  for (const [label, width] of [
    ["Desktop", 1280],
    ["Tablet", 820],
    ["Phone", 390],
  ] as const) {
    await preview.getByRole("radio", { name: label }).click()
    await expect
      .poll(() =>
        frame.locator("body").evaluate((node) => node.ownerDocument.defaultView!.innerWidth),
      )
      .toBe(width)
    await expect(frame.locator("#main")).toContainText("Read on.")
  }
  await button(page, "Expand preview").click()
  await expect(preview).not.toHaveAttribute("data-split")
  await button(page, "Preview beside editor").click()
  await expect(preview).toHaveAttribute("data-split", "page")
  for (const width of [1121, 1120, 1024, 1366]) {
    await page.setViewportSize({ width, height: 748 })
    await expect
      .poll(async () => {
        const boxes = await Promise.all(
          [page.locator("#main"), page.locator(".docs-dev-dock"), preview].map((node) =>
            node.boundingBox(),
          ),
        )
        const [main, toolbar, panel] = boxes
        return !!(
          main &&
          toolbar &&
          panel &&
          main.width >= 390 &&
          main.x + main.width <= panel.x &&
          toolbar.x + toolbar.width <= panel.x
        )
      })
      .toBe(true)
  }
  await paragraph.click()
  await expect(page.locator("#main")).toBeFocused()
  await page.keyboard.press("ControlOrMeta+z")
  await expect(paragraph).not.toContainText("Read on.")
  await expect(frame.locator("#main")).not.toContainText("Read on.")
  await expect(button(page, "Save page")).toBeDisabled()
  await button(page, "Done").click()
  await expect(page.locator("iframe")).toBeHidden()
  await expect(frame.locator("#main")).toHaveCount(0)
  expect(errors).toEqual([])
  expect(calls).toContain("draft-preview")
  expect(calls).not.toContain("preview")
  expect(calls).not.toContain("apply")
  expect(await readFile(file, "utf8")).toBe(source)
})

test("live preview keeps a long document on the same passage while pinning and resizing", async ({
  page,
  startStudio,
}) => {
  await page.setViewportSize({ width: 1440, height: 860 })
  const paragraphs = Array.from(
    { length: 32 },
    (_, i) =>
      "Part " +
      i +
      ". " +
      "Use the current edition to select a guide that supports your project. ".repeat(7),
  )
  const { url } = await startStudio({ markdown: "# Start\n\n" + paragraphs.join("\n\n") + "\n" })
  await page.goto(url)
  await savedPage(page, "Start")
  const passage = page.locator("#main p").filter({ hasText: "Part 20." })
  await passage.evaluate((p) => p.scrollIntoView({ block: "center", behavior: "instant" }))
  await button(page, "Live preview").click()
  const frame = page.frameLocator("iframe")
  await expect(frame.locator("#main")).toBeVisible()
  expect(
    await frame.locator("html").evaluate((el) => el.ownerDocument.styleSheets.length),
  ).toBeGreaterThan(0)
  const centered = () =>
    expect
      .poll(() =>
        passage.evaluate((node) => {
          const box = node.getBoundingClientRect()
          const host = document.getElementById("main")!.getBoundingClientRect()
          return Math.abs((box.top + box.bottom - host.top - host.bottom) / 2)
        }),
      )
      .toBeLessThan(80)
  await centered()
  await page.setViewportSize({ width: 1024, height: 680 })
  await centered()
  await button(page, "Done").click()
  await centered()
})

test("live preview retries a missing layout, keeps native history and ignores a superseded draft", async ({
  page,
  startStudio,
}) => {
  await page.setViewportSize({ width: 1320, height: 820 })
  const { url, file } = await startStudio()
  await page.goto(url)
  await savedPage(page, "Start")
  const paragraph = page.locator("#main p").first()
  await paragraph.click()
  await page.keyboard.press("End")
  await page.keyboard.type(" Local.")
  await studio(page)
  await page.route("**/guide/start/", (route) => route.fulfill({ status: 503, body: "Offline" }), {
    times: 1,
  })
  // Hold the first render until the layout is back. Retrying that layout
  // must not cancel or submit the same draft a second time.
  const endpoint = "**/__docs/workbench/draft-preview"
  const layout = page.waitForResponse(
    (response) => response.url().endsWith("/guide/start/") && response.ok(),
  )
  const original = page.waitForRequest(endpoint)
  let renders = 0
  await page.route(endpoint, async (route) => {
    if (++renders === 1) await layout
    await route.continue()
  })
  await button(page, "Preview sizes").click()
  const preview = page.locator(".docs-studio-preview")
  await expect(tools(page)).toHaveCount(0)
  await expect(preview).toHaveAttribute("data-split", "page")
  await expect(preview.getByRole("alert")).toContainText("Unable to load the page layout")
  await original
  await button(page, "Retry").click()
  const content = page.frameLocator("iframe").locator("#main")
  await expect(content).toBeVisible()
  await expect(content).toContainText("Local.")
  expect(renders).toBe(1)

  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  let settled!: () => void
  const completed = new Promise<void>((resolve) => {
    settled = resolve
  })
  try {
    await page.route(
      endpoint,
      async (route) => {
        try {
          const response = await route.fetch()
          await pending
          await route.fulfill({ response })
        } finally {
          settled()
        }
      },
      { times: 1 },
    )
    const first = page.waitForRequest(endpoint)
    await paragraph.click()
    await page.keyboard.press("End")
    await page.keyboard.insertText(" Pending.")
    expect((await first).postData()).toContain(" Pending.")
    await expect(preview.getByRole("status")).toHaveText("Updating preview…")
    await expect(content).toContainText("Local.")
    await expect(content).not.toContainText("Pending.")
    await page.keyboard.insertText(" Latest.")
    await expect(content).toContainText("Pending. Latest.")
    release()
    await completed
    await expect(content).toContainText("Pending. Latest.")
    await expect(preview.getByRole("status")).toHaveCount(0)
    await expect(page.locator("#main")).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(preview).toBeHidden()
    await page.keyboard.press("ControlOrMeta+z")
    await expect(paragraph).not.toContainText("Latest.")
    expect(await readFile(file, "utf8")).toBe(source)
  } finally {
    release()
  }
})

test("source draft preview recovers from incomplete input and never runs draft markup", async ({
  page,
  startStudio,
  browserName,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const { url, file } = await startStudio()
  await page.goto(url)
  await studio(page)
  await button(page, "View source").click()
  const editor = sourceEditor(page)
  const candidate = source.replace("Install the SDK.", "**First draft**.")
  await editor.fill(candidate)
  await page.route(
    "**/__docs/workbench/draft-preview",
    (route) => route.fulfill({ status: 503, json: { error: "Renderer offline" } }),
    { times: 1 },
  )
  await button(page, "Preview sizes").click()
  const frame = page.frameLocator("iframe")
  const preview = page.locator(".docs-studio-preview")
  await expect(preview.getByRole("alert")).toContainText("Renderer offline")
  await expect(frame.locator("#main")).toContainText("Install the SDK.")
  await button(page, "Retry").click()
  await expect(frame.locator("#main strong")).toHaveText("First draft")
  await expect(preview.getByRole("alert")).toHaveCount(0)
  await button(page, "Preview beside editor").click()
  await expect(preview).toHaveAttribute("data-split", "source")
  await expect
    .poll(async () => {
      const left = (await editor.boundingBox())!
      return left.x + left.width < (await preview.boundingBox())!.x
    })
    .toBe(true)
  if (browserName === "chromium") {
    await editor.focus()
    await editor.evaluate((node: HTMLTextAreaElement) => {
      const start = node.value.indexOf("First draft")
      node.setSelectionRange(start, start + "First draft".length)
    })
    await composeInPreview(page)
    await editor.fill(candidate)
    await expect(frame.locator("#main strong")).toHaveText("First draft")
  }
  await editor.click()
  await editor.fill("---\ntitle: [")
  await expect(preview.getByRole("alert")).toContainText("Showing the last valid draft")
  await expect(frame.locator("#main strong")).toHaveText("First draft")
  await button(page, "Done").click()
  await button(page, "Preview sizes").click()
  await expect(preview.getByRole("alert")).toContainText("Showing the saved page")
  await expect(frame.locator("#main")).toBeVisible()
  await expect(frame.locator("#main")).toContainText("Install the SDK.")
  await button(page, "Preview beside editor").click()
  const current =
    candidate.replace("First", "Second") + "\n<script>document.title='should not run'</script>\n"
  await editor.fill(current)
  await expect(frame.locator("#main strong")).toHaveText("Second draft")
  await expect(preview.getByRole("alert")).toHaveCount(0)
  await expect(frame.locator("script")).toHaveCount(0)
  await expect(editor).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(preview).toBeHidden()
  await expect(editor).toBeFocused()
  await expect(page.getByRole("alertdialog")).toHaveCount(0)
  const code =
    current.replace("```sh\nnpm install orchard@1.0.0", "```ts\nconst orchard = 1") +
    "\n## More\n\n| Fruit | Stock |\n| --- | --- |\n| Apple | 4 |\n"
  await editor.fill(code)
  await button(page, "Preview sizes").click()
  await button(page, "Preview beside editor").click()
  await expect(frame.locator("#main strong")).toHaveText("Second draft")
  const token = frame.locator("[data-docs-code-frame] code span").first()
  await expect(token).toBeVisible()
  await expect(frame.locator(".table-scroll table")).toContainText("Apple")
  const heading = frame.locator("#main h2").filter({ hasText: "More" })
  await expect(heading).toBeVisible()
  expect(
    await heading.evaluate(
      (node) => getComputedStyle(node.querySelector("a") ?? node).textDecorationLine,
    ),
  ).toBe("none")
  const original = await token.elementHandle()
  await editor.fill(code.replace("Apple", "Pear"))
  await expect(frame.locator(".table-scroll table")).toContainText("Pear")
  expect(await original.evaluate((node) => node.isConnected)).toBe(true)
  await page.setViewportSize({ width: 360, height: 690 })
  await expect(preview).not.toHaveAttribute("data-split")
  await expect(preview.getByRole("radio", { name: "Phone" })).toBeInViewport({ ratio: 1 })
  await button(page, "Done").click()
  await expect(editor).toHaveValue(code.replace("Apple", "Pear"))
  expect(await readFile(file, "utf8")).toBe(source)
})

test("draft preview keeps the desktop and compact outlines in sync with inserted and removed headings", async ({
  page,
  startStudio,
}) => {
  const markdown = source + "\n## Plant\n\nFirst.\n\n## Water\n\nSecond.\n"
  const { url, file } = await startStudio({ markdown })
  await page.goto(url)
  await studio(page)
  await button(page, "View source").click()
  const editor = sourceEditor(page)
  const edited = markdown.replace("## Plant", "## Sow\n\n### Nested\n\n## Grow")
  await editor.fill(edited)
  await button(page, "Preview sizes").click()
  await button(page, "Preview beside editor").click()
  const frame = page.frameLocator("iframe")
  const desktop = frame.locator(".outline nav[data-docs-toc] > a")
  const compact = frame.locator("[data-docs-compact-outline] [data-docs-toc] > a")
  for (const links of [desktop, compact]) await expect(links).toHaveText(["Sow", "Grow", "Water"])
  await editor.fill(edited.replace("## Water", "Water"))
  for (const links of [desktop, compact]) await expect(links).toHaveText(["Sow", "Grow"])
  await button(page, "Show saved page").click()
  for (const links of [desktop, compact]) await expect(links).toHaveText(["Plant", "Water"])
  await button(page, "Show draft").click()
  await expect(desktop).toHaveText(["Sow", "Grow"])
  await expect(frame.locator("a[href]")).toHaveCount(0)
  expect(await readFile(file, "utf8")).toBe(markdown)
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

async function observeStudio(page: Page, root: string) {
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
  return () =>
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
}

test("the UI SDK agent can find Studio controls and needs approval for a build", async ({
  page,
  startStudio,
}) => {
  const { url, root } = await startStudio()
  const agent = await observeStudio(page, root)
  await page.goto(url)
  await studio(page)
  await tab(page, /Review/).click()
  await expect(page.getByRole("button", { name: "Check now" })).toBeEnabled()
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

test("page settings pick hydrated widgets and restore their live text and behavior on cancel", async ({
  page,
  startStudio,
}) => {
  const markdown = [
    "# Start",
    '<Tabs>\n<Tab value="npm">\n\nFirst command.\n\n</Tab>\n<Tab value="bun" title="Bun">\n\nOther command.\n\n</Tab>\n</Tabs>',
    '<Tabs items={["Install","Run"]}>\n<Tab>\n\nOne\n\n</Tab>\n<Tab>\n\nTwo\n\n</Tab>\n</Tabs>',
    '<Accordions type="single">\n<Accordion id="options" title="How to use it?">\n\nOptions.\n\n</Accordion>\n</Accordions>',
    '<Files>\n  <Folder name="app" defaultOpen>\n    <File name="docs.ts" />\n  </Folder>\n  <Folder name="empty" />\n</Files>',
    '<Cards>\n  <Card title="Setup" description="Start here" />\n  <Card title="More" />\n</Cards>',
    '<Changelog>\n<Release version="v1.0" date="2026-01-02">\n\n- Added a feature.\n\n</Release>\n</Changelog>\n',
  ].join("\n\n")
  const { url, file } = await startStudio({ markdown, mdx: true, ssr: true })
  await page.goto(url)
  await savedPage(page, "Start")
  const main = page.locator("#main")
  const tab = main.getByRole("tab", { name: "Bun" })
  const accordion = main.getByRole("button", { name: "How to use it?" })
  await expect(tab).toBeVisible()
  await expect(accordion).toBeVisible()
  await button(page, "Page settings").click()
  const panel = inspector(page)
  await panel.getByRole("radio", { name: "Components" }).click()
  await panel.locator(".docs-arrange-block").filter({ hasText: "Install" }).click({ timeout: 4500 })
  const inheritedTitle = settingsField(page, "Title")
  await expect(inheritedTitle).toHaveAttribute("placeholder", "Install")
  await expect(inheritedTitle).not.toHaveAttribute("aria-invalid", "true")
  await inheritedTitle.fill("Setup")
  await expect(main.getByRole("tab", { name: "Setup" })).toBeVisible()
  await inheritedTitle.fill("")
  await expect(main.getByRole("tab", { name: "Install" })).toBeVisible()
  for (const [text, field, value] of [
    ["Bun", "Title", "Run Bun"],
    ["How to use it?", "Title", "How does it work?"],
    ["app/", "Name", "src"],
    ["docs.ts", "Name", "site.ts"],
    ["empty/", "Name", "drafts"],
    ["v1.0", "Version", "v1.1"],
  ] as const) {
    const block = main.getByText(text, { exact: true })
    await expect
      .poll(() => block.evaluate((node) => !!node.closest("[data-docs-pick-block]")))
      .toBe(true)
    await block.click()
    await expect(settingsField(page, field)).toHaveValue(text.replace(/\/$/, ""))
    await settingsField(page, field).fill(value)
    await expect(
      main.getByText(text.endsWith("/") ? value + "/" : value, { exact: true }),
    ).toBeVisible()
  }
  const cards = main.locator("[data-docs-cards] li")
  await cards.first().click()
  await settingsField(page, "Description").fill("Updated")
  await expect(cards.first().locator("[data-docs-card-description]")).toHaveText("Updated")
  await cards.last().click()
  await settingsField(page, "Description").fill("Details")
  await expect(cards.last().locator("[data-docs-card-description]")).toHaveText("Details")
  await main.locator("time").click()
  const date = settingsField(page, "Date")
  await date.fill("2026-02-29")
  await expect(date).toHaveAttribute("aria-invalid", "true")
  await button(page, "Check fields").click()
  await expect(date).toBeFocused()
  await date.fill("2026-02-28")
  await expect(main.locator("time")).toHaveAttribute("datetime", "2026-02-28")
  await button(page, "Preview changes").click()
  await expect(panel).toContainText("Checks passed")
  await button(page, "Back").click()
  await button(page, "Close page settings").click()
  await button(page, "Discard changes").click()
  await expect(main.locator("[data-docs-pick-block]")).toHaveCount(0)
  await expect(main.locator("time")).toHaveAttribute("datetime", "2026-01-02")
  await expect(cards.locator("[data-docs-card-description]")).toHaveText(["Start here"])
  await expect(main.getByText("docs.ts", { exact: true })).toBeVisible()
  await main.locator("[data-docs-file-list] summary").click()
  await expect(main.getByText("docs.ts", { exact: true })).toBeHidden()
  await expect(tab).toHaveAttribute("aria-selected", "false")
  await tab.click()
  await expect(main.getByText("Other command.")).toBeVisible()
  await accordion.click()
  await expect(accordion).toHaveAttribute("aria-expanded", "true")
  await expect.poll(() => backups(page)).toEqual([])
  expect(await readFile(file, "utf8")).toBe(markdown)
})

test("draft recovery restores several fields with native undo and sends structural edits to source", async ({
  page,
  startStudio,
}) => {
  const markdown =
    '---\ndescription: "Original description"\n---\n\n# Start\n\nFirst paragraph.\n\nSecond paragraph.\n'
  const { url, file } = await startStudio({ markdown })
  await page.goto(url)
  await savedPage(page, "Start")
  const main = page.locator("#main")
  const heading = main.locator("h1")
  const first = main.locator("p").filter({ hasText: "First paragraph." })
  const second = main.locator("p").filter({ hasText: "Second paragraph." })
  const lead = main.locator(".article-lead")
  async function append(block: typeof heading, text: string) {
    await block.click()
    await block.evaluate((node) => {
      const selection = getSelection()!
      selection.selectAllChildren(node)
      selection.collapseToEnd()
    })
    await page.keyboard.insertText(text)
  }
  await append(heading, " here")
  await append(lead, ' Read "now".')
  await append(first, " 汉字")
  await append(second, " Use [brackets].")
  await expect.poll(async () => (await backups(page)).length).toBe(1)
  await expect(second).toContainText("[brackets]")
  await button(page, "Exit Edit mode").click()
  await button(page, "Keep draft").click()
  await button(page, "Restore draft").click()
  await expect(tools(page)).toHaveCount(0)
  await expect(heading).toHaveText("Start here")
  await expect(lead).toHaveText('Original description Read "now".')
  await expect(first).toHaveText("First paragraph. 汉字")
  await expect(second).toHaveText("Second paragraph. Use [brackets].")
  for (let step = 0; step < 4; step++) await page.keyboard.press("ControlOrMeta+z")
  await expect(heading).toHaveText("Start")
  await expect(lead).toHaveText("Original description")
  await expect(first).toHaveText("First paragraph.")
  await expect(second).toHaveText("Second paragraph.")
  await expect.poll(() => backups(page)).toEqual([])
  await append(first, " New")
  await page.keyboard.press("Enter")
  await page.keyboard.insertText("Third paragraph.")
  await expect.poll(async () => (await backups(page))[0]).toContain("Third paragraph.")
  const [stored] = await backups(page)
  await button(page, "Exit Edit mode").click()
  await button(page, "Keep draft").click()
  await button(page, "Restore draft").click()
  await expect(sourceEditor(page)).toHaveValue(stored!)
  await expect(first).toHaveText("First paragraph.")
  expect(await readFile(file, "utf8")).toBe(markdown)
})
