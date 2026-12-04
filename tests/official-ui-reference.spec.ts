import { expect, test, type Page } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { parse, type DefaultTreeAdapterTypes } from "parse5"

const base = "http://localhost"
const output = process.env.DOCS_OFFICIAL_TEST_OUTPUT ?? "apps/web/dist/site"
const components = "/framework/components/"
const codeBlock = components + "code/code-block/"

async function serveSite(page: Page) {
  await page.route(base + "/**", async (route) => {
    const { pathname } = new URL(route.request().url())
    const file = resolve(output, "." + pathname + (pathname.endsWith("/") ? "index.html" : ""))
    try {
      await route.fulfill({ path: file })
    } catch {
      await route.fulfill({ status: 404 })
    }
  })
}

test.beforeEach(async ({ page }) => {
  await serveSite(page)
})

test("published native examples have a first frame in every official framework projection", async () => {
  const index = JSON.parse(await readFile(resolve(output, "dimensions.json"), "utf8")) as {
    documents: { route: string }[]
    contextPages: Record<string, { file: string }[]>
  }
  const coverage = new Set<string>()
  const missing: string[] = []
  function checkFrames(node: DefaultTreeAdapterTypes.Node, file: string) {
    if ("tagName" in node && node.attrs.some(({ name }) => name === "data-docs-example-frame")) {
      const parts = node.childNodes.flatMap((child) => ("tagName" in child ? child.attrs : []))
      const name = parts.find((attribute) => attribute.name === "data-docs-example-name")?.value
      if (name?.startsWith("framework-")) {
        coverage.add(name)
        const expected =
          name === "framework-resource-preview"
            ? "data-docs-example-fallback"
            : "data-docs-example-prerender"
        if (!parts.some((part) => part.name === expected)) missing.push(`${file} ${name}`)
      }
    }
    if ("childNodes" in node) node.childNodes.forEach((child) => checkFrames(child, file))
  }
  for (const { route } of index.documents) {
    for (const file of [
      route.slice(1) + "index.html",
      ...(index.contextPages[route] ?? []).map(({ file }) => file),
    ]) {
      const html = await readFile(resolve(output, file), "utf8")
      if (html.includes('data-docs-example-name="framework-')) checkFrames(parse(html), file)
    }
  }
  expect(coverage).toContain("framework-tabs")
  expect(coverage).toContain("framework-variant-playground")
  expect(coverage).toContain("framework-resource-preview")
  expect(missing).toEqual([])
})

test("the published framework component recipes use the right public entries in each edition", async () => {
  const index = JSON.parse(await readFile(resolve(output, "dimensions.json"), "utf8")) as {
    contextPages: Record<string, { context: { framework?: string }; file: string }[]>
  }
  const recipes = [
    ["document/document", "document", "document/client"],
    ["document/document-content", "document", "document/client"],
    ["document/search", "search-ui", "search"],
    ["navigation/dimension-picker", "dimension-picker", "dimension-picker"],
    ["navigation/document-navigation", "navigation", "navigation"],
    ["navigation/outline", "outline", "outline"],
    ["reading/feedback", "feedback", "feedback"],
    ["reading/reading-mode", "reading", "reading"],
    ["reading/reading-preferences", "reading", "reading"],
    ["reading/reading-progress", "reading", "reading"],
  ] as const

  function codeText(node: DefaultTreeAdapterTypes.Node, insideCode = false): string {
    if ("value" in node && node.nodeName === "#text") return insideCode ? node.value : ""
    if (!("childNodes" in node)) return ""
    const include =
      insideCode ||
      ("tagName" in node &&
        node.tagName === "code" &&
        node.attrs.some(({ name, value }) => name === "class" && value.includes("language-tsx")))
    return node.childNodes.map((child) => codeText(child, include)).join("")
  }

  for (const locale of ["", "/zh-CN"]) {
    for (const [path, solid, react] of recipes) {
      const route = locale + components + path + "/"
      for (const framework of ["solid", "react", "next"]) {
        const variant =
          framework === "solid"
            ? route.slice(1) + "index.html"
            : index.contextPages[route]?.find(({ context }) => context.framework === framework)
                ?.file
        expect(variant, `${route} (${framework})`).toBeDefined()
        const source = codeText(parse(await readFile(resolve(output, variant!), "utf8")))
        const expected = framework === "solid" ? "solid/" + solid : "react/" + react
        const other = framework === "solid" ? "react/" + react : "solid/" + solid
        expect(source, `${route} (${framework})`).toContain('"@docs-sdk-dev/' + expected + '"')
        expect(source, `${route} (${framework})`).not.toContain('"@docs-sdk-dev/' + other + '"')
      }
    }
  }
})

for (const width of [390, 1280]) {
  test(`cold official pages keep their search and example frames stable at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    let releaseClient!: () => void
    let releaseChrome!: () => void
    let releaseExample!: () => void
    const examplePaused = new Promise<void>((done) => {
      releaseExample = done
    })
    const clientPaused = new Promise<void>((done) => {
      releaseClient = done
    })
    const chromePaused = new Promise<void>((done) => {
      releaseChrome = done
    })
    await page.route(/\/assets\/client-[^/]+\.js$/, async (route) => {
      await clientPaused
      await route.fallback()
    })
    await page.route(/\/assets\/(?:header-menu|outline)-[^/]+\.js$/, async (route) => {
      await chromePaused
      await route.fallback()
    })
    const sourceChunk = /\/assets\/steps\.solid-[^/]+\.js$/
    await page.route(sourceChunk, async (route) => {
      await examplePaused
      await route.fallback()
    })
    try {
      await page.goto(base + "/zh-CN" + components + "content/steps/", { waitUntil: "commit" })
      const search = page.locator("[data-docs-search]").getByRole("button", { name: "搜索" })
      await expect(search).toBeVisible()
      await expect(search).toBeDisabled()
      const firstPaint = await search.boundingBox()
      const frame = page.locator("[data-docs-example-frame]")
      const snapshot = frame.locator("[data-docs-example-prerender]")
      await expect(snapshot).toBeVisible()
      await expect(snapshot).toContainText("Capture")
      const frameBounds = await frame.boundingBox()
      const nextHeading = page.locator("#usage-and-source-code")
      const headingBounds = await nextHeading.boundingBox()
      const sourceRequested = page.waitForRequest(sourceChunk)
      releaseClient()
      await expect(search).toBeEnabled()
      expect(await search.boundingBox()).toEqual(firstPaint)
      await sourceRequested
      await expect(snapshot).toBeVisible()
      await expect(snapshot).toContainText("Capture")
      expect(await frame.boundingBox()).toEqual(frameBounds)
      releaseExample()
      await expect(
        frame
          .locator("[data-docs-example] .framework-demo")
          .getByRole("list")
          .getByText("Capture", { exact: true }),
      ).toBeVisible()
      await expect(snapshot).toBeHidden()
      expect(await frame.boundingBox()).toEqual(frameBounds)
      expect(await nextHeading.boundingBox()).toEqual(headingBounds)
    } finally {
      releaseClient()
      releaseChrome()
      releaseExample()
    }
  })
}

test("the official Navigation Tree has a dedicated, visible example at phone width", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base + "/zh-CN" + components + "navigation/navigation-tree/")
  const frame = page.locator("[data-docs-example-frame]")
  const tree = frame
    .locator("[data-docs-example]")
    .getByRole("tree", { name: "Component reference example" })
  await expect(tree).toBeVisible()
  await expect(frame).toHaveCSS("border-top-style", "solid")
  await expect(frame.locator("[data-docs-example-fallback]")).toBeHidden()
  await expect(page.getByRole("button", { name: /运行示例|Run example/ })).toHaveCount(0)
  const branch = tree.getByRole("treeitem", { name: "Framework", exact: true })
  await branch.press("ArrowLeft")
  await expect(branch).toHaveAttribute("aria-expanded", "false")
  await branch.press("ArrowRight")
  await expect(branch).toHaveAttribute("aria-expanded", "true")
})

test("the official Table opens the preview and offers source without props", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base + "/zh-CN" + components + "content/table/#interactive-preview")
  const frame = page.locator("[data-docs-example-frame]")
  const preview = frame.getByRole("tab", { name: "预览", exact: true })
  const table = frame.getByRole("table", { name: "Publication files" })
  await expect(preview).toHaveAttribute("aria-selected", "true")
  await expect(table).toBeVisible()
  await expect(frame.getByRole("button", { name: "属性", exact: true })).toHaveCount(0)

  await frame.getByRole("tab", { name: "源码", exact: true }).click()
  const source = frame.getByRole("tabpanel", { name: "源码", exact: true })
  const code = source.locator("figure").filter({ hasText: "table.solid.tsx" }).locator("code")
  await expect(code).toContainText("export function TableExample()")
  await expect(table).toBeHidden()
  await preview.click()
  await expect(table).toBeVisible()
})

test("the official Playground edits its live example through the shared props panel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base + components + "examples/playground/#interactive-preview")
  const frame = page.locator("[data-docs-example-frame]")
  await expect(frame.getByRole("link", { name: "Read the guide", exact: true })).toBeVisible()
  const props = frame.getByRole("button", { name: "Props", exact: true })
  await expect(props).toHaveAttribute("aria-expanded", "false")
  await props.click()
  await frame.getByRole("textbox", { name: "label", exact: true }).fill("Open the docs")
  const link = frame.getByRole("link", { name: "Open the docs", exact: true })
  await expect(link).toBeVisible()
  await expect(link).toHaveAttribute("href", "/framework/hosts/")

  const destination = frame.getByRole("combobox", { name: "destination", exact: true })
  await expect(destination).toHaveText("Hosts")
  const row = frame.locator(".playground-row").filter({
    has: page.getByRole("combobox", { name: "destination", exact: true }),
  })
  const label = row.getByText("destination", { exact: true })
  const { x: labelX, y: labelY, height: labelHeight } = (await label.boundingBox())!
  const { x: triggerX, y: triggerY, height: triggerHeight } = (await destination.boundingBox())!
  expect(triggerX).toBeGreaterThan(labelX)
  expect(Math.abs(labelY + labelHeight / 2 - (triggerY + triggerHeight / 2))).toBeLessThan(1)

  await destination.press("Enter")
  const list = page.getByRole("listbox")
  await expect(list.getByRole("option", { name: "Hosts", exact: true })).toBeVisible()
  await page.keyboard.press("End")
  await page.keyboard.press("Enter")
  await expect(list).toBeHidden()
  await expect(destination).toHaveText("Components")
  await expect(link).toHaveAttribute("href", "/framework/components/")
  await frame.getByRole("button", { name: "Reset props", exact: true }).click()
  await expect(destination).toHaveText("Hosts")
  await expect(frame.getByRole("link", { name: "Read the guide", exact: true })).toHaveAttribute(
    "href",
    "/framework/hosts/",
  )
})

test("the official prop select fills its inline cell and opens over its selected value", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 844 })
  await page.goto(base + components + "examples/playground/#interactive-preview")
  const frame = page.locator("[data-docs-example-frame]")
  await frame.getByRole("button", { name: "Props", exact: true }).click()
  const trigger = frame.getByRole("combobox", { name: "destination", exact: true })
  const triggerBounds = (await trigger.boundingBox())!
  const cellBounds = (await frame
    .locator(".playground-prop-value")
    .filter({
      has: page.getByRole("combobox", { name: "destination", exact: true }),
    })
    .boundingBox())!
  await expect(trigger).toHaveCSS("border-top-width", "0px")
  await expect(trigger).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
  expect(triggerBounds.width).toBeGreaterThanOrEqual(cellBounds.width - 1)
  expect(triggerBounds.height).toBe(cellBounds.height)

  const list = page.getByRole("listbox", { name: "destination", exact: true })
  for (const [current, next] of [
    ["Hosts", "Components"],
    ["Components", "Hosts"],
  ] as const) {
    await trigger.click()
    const selected = list.getByRole("option", { name: current, selected: true, exact: true })
    await expect(selected).toBeVisible()
    const value = trigger.locator("[data-slot=select-value]")
    const item = selected.locator("[data-slot=select-item-text]")
    await expect
      .poll(async () => {
        const a = (await value.boundingBox())!
        const b = (await item.boundingBox())!
        return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
      })
      .toBeLessThan(1)
    await list.getByRole("option", { name: next, exact: true }).click()
    await expect(trigger).toHaveText(next)
  }
})

test("the official Steps example switches between its live preview and actual source", async ({
  context,
  page,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: "light" })
  const highlighterRequests: string[] = []
  page.on("request", (request) => {
    if (/\/assets\/highlight-[^/]+\.js$/.test(request.url()))
      highlighterRequests.push(request.url())
  })
  await page.goto(base + "/zh-CN" + components + "content/steps/#interactive-preview")
  const frame = page.locator("[data-docs-example-frame]")
  const list = frame.getByRole("list")
  const toolbar = frame.locator(".playground-toolbar")
  const preview = toolbar.getByRole("tab", { name: "预览", exact: true })
  const code = toolbar.getByRole("tab", { name: "源码", exact: true })
  const props = toolbar.getByRole("button", { name: "属性", exact: true })
  const reset = toolbar.getByRole("button", { name: "重置属性", exact: true })
  const start = frame.getByRole("spinbutton", { name: "start", exact: true })
  const firstTitle = frame.getByRole("textbox", { name: "firstTitle", exact: true })

  await expect(preview).toHaveAttribute("aria-selected", "true")
  await expect(list).toBeVisible()
  await expect(list).toHaveAttribute("start", "1")
  await expect(list.getByText("Capture", { exact: true })).toBeVisible()
  await expect(props).toHaveAttribute("aria-expanded", "false")
  await expect(start).toBeHidden()
  await props.click()
  const rows = frame.locator(".playground-row")
  await expect(rows).toHaveCount(2)
  for (const row of await rows.all()) {
    const { label, input, right } = await row.evaluate((element) => {
      const label = element.querySelector(".playground-prop-name")!.getBoundingClientRect()
      const input = element.querySelector("input")!.getBoundingClientRect()
      return {
        label: label.toJSON(),
        input: input.toJSON(),
        right: element.getBoundingClientRect().right,
      }
    })
    expect(input.left).toBeGreaterThanOrEqual(label.right - 1)
    expect(input.top).toBeLessThan(label.bottom)
    expect(input.right).toBeLessThanOrEqual(right + 1)
  }
  await start.fill("4")
  await firstTitle.fill("Inspect")
  await expect(list).toHaveAttribute("start", "4")
  await expect(list.getByText("Inspect", { exact: true })).toBeVisible()

  await preview.press("ArrowRight")
  await expect(code).toBeFocused()
  await expect(list).toBeVisible()
  expect(highlighterRequests).toHaveLength(0)
  await code.press("Enter")
  await expect(code).toHaveAttribute("aria-selected", "true")
  await expect(list).toBeHidden()
  await expect(start).toBeHidden()
  const source = frame
    .getByRole("tabpanel", { name: "源码", exact: true })
    .locator("figure")
    .filter({ hasText: "steps.solid.tsx" })
  await expect(source.locator("code")).toContainText("export function StepsExample")
  await expect(source.locator("code")).toContainText(
    "<Steps.Root start={Math.trunc(props.start ?? 1)}>",
  )
  const token = source.locator("pre[data-highlighted] code span[style]").first()
  await expect(token).toBeVisible()
  expect(highlighterRequests).toHaveLength(1)
  const codeFont = await source.locator("code").evaluate((node) => getComputedStyle(node).fontSize)
  await expect(token).toHaveCSS("font-size", codeFont)
  await expect(token).toHaveCSS("text-size-adjust", "100%")
  const lightColor = await token.evaluate((node) => getComputedStyle(node).color)
  await page.emulateMedia({ colorScheme: "dark" })
  await expect(token).not.toHaveCSS("color", lightColor)
  const raw = await readFile(
    "apps/web/content/examples/_components/framework/steps.solid.tsx",
    "utf8",
  )
  expect(await source.locator("code").textContent()).toBe(raw)
  await source.getByRole("button", { name: "复制", exact: true }).click()
  await expect(source.getByRole("button", { name: "已复制", exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(raw)

  await props.click()
  await expect(preview).toHaveAttribute("aria-selected", "true")
  await expect(list).toBeVisible()
  await expect(start).toHaveValue("4")
  await expect(firstTitle).toHaveValue("Inspect")
  await reset.click()
  await expect(list).toHaveAttribute("start", "1")
  await expect(list.getByText("Capture", { exact: true })).toBeVisible()
  await props.click()
  await expect(list).toBeVisible()
})

test("the Code Block copies exact source and preserves collapsed and selected state", async ({
  context,
  page,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base })
  await page.goto(base + codeBlock)
  const demo = page.locator("[data-docs-example] .framework-demo")
  await expect(demo.locator("figcaption")).toContainText("retention.ts")
  const toggle = demo.getByRole("button", { name: "Toggle code visibility" })
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-expanded", "false")
  await expect(demo.locator("pre")).toBeHidden()
  await demo.getByRole("button", { name: "Copy source" }).click()
  await expect(demo.getByRole("button", { name: "Copy source" })).toHaveAttribute(
    "data-copy-status",
    "copied",
  )
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "const days = 7\nconst dailyGB = 8\nconst storageGB = days * dailyGB",
  )
  await demo.getByRole("button", { name: "Show line 3" }).click()
  await expect(demo.locator('[data-line="3"]')).toHaveAttribute("data-selected", "")
  await expect(toggle).toHaveAttribute("aria-expanded", "true")
})

test("React and Next.js previews use the React example with manual keyboard activation", async ({
  context,
  page,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base })
  const exampleModules = new Set<string>()
  page.on("request", (request) => {
    const file = new URL(request.url()).pathname.split("/").at(-1)
    if (file && /^(?:controls\.(?:solid|react)|_virtual_docs-react-islands)-/.test(file))
      exampleModules.add(file)
  })
  const route = components + "disclosure/tabs/"
  await page.goto(base + route + "?pm=bun")
  const demo = page.locator("[data-docs-example] .framework-demo")
  const reader = demo.getByRole("tab", { name: "Reader" })
  const author = demo.getByRole("tab", { name: "Author" })
  const selector = page.getByRole("combobox", { name: "Framework", exact: true })
  const select = async (framework: string) => {
    await selector.click()
    await page.getByRole("option", { name: framework, exact: true }).click()
  }
  await expect(reader).toBeVisible()
  expect([...exampleModules].some((file) => file.startsWith("controls.solid-"))).toBe(true)
  expect([...exampleModules].some((file) => file.startsWith("controls.react-"))).toBe(false)
  expect([...exampleModules].some((file) => file.startsWith("_virtual_docs-react-islands-"))).toBe(
    false,
  )

  await select("React")
  await expect(page).toHaveURL(/ctx\.framework=react/)
  await expect(reader).toBeVisible()
  expect([...exampleModules].some((file) => file.startsWith("controls.react-"))).toBe(true)
  await expect(reader).toHaveAttribute("aria-selected", "true")
  await reader.focus()
  await reader.press("ArrowRight")
  await expect(author).toBeFocused()
  await expect(reader).toHaveAttribute("aria-selected", "true")
  await author.press("Enter")
  await expect(author).toHaveAttribute("aria-selected", "true")
  await expect(demo.getByRole("tabpanel")).toContainText("Edit a source page")

  const frame = page.locator("[data-docs-example-frame]")
  await frame.getByRole("tab", { name: "Code", exact: true }).click()
  await expect(
    frame.getByRole("tabpanel", { name: "Code", exact: true }).getByText("controls.react.tsx"),
  ).toBeVisible()
  const copiedSource = async (file: string) => {
    const panel = frame.getByRole("tabpanel", { name: "Code", exact: true })
    const source = panel.getByRole("figure", { name: file, exact: false })
    const bytes = await readFile("apps/web/content/examples/_components/framework/" + file, "utf8")
    await expect(source.locator("code")).toBeVisible()
    expect(await source.locator("code").textContent()).toBe(bytes)
    await source.getByRole("button", { name: "Copy", exact: true }).click()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(bytes)
  }
  await copiedSource("controls.react.tsx")
  await frame.getByText("Setup", { exact: true }).click()
  await expect(frame.getByText(/^bun add react react-dom @docs-sdk-dev\/react/)).toBeVisible()
  await frame.getByRole("tab", { name: "Preview", exact: true }).click()
  await expect(author).toHaveAttribute("aria-selected", "true")

  await select("Next.js")
  await expect(page).toHaveURL(/ctx\.framework=next/)
  await expect(reader).toHaveAttribute("aria-selected", "true")
  await author.click()
  await expect(demo.getByText("Selected tab author")).toBeVisible()
  await frame.getByRole("tab", { name: "Code", exact: true }).click()
  await expect(
    frame.getByRole("tabpanel", { name: "Code", exact: true }).getByText("controls.react.tsx"),
  ).toBeVisible()

  await copiedSource("controls.react.tsx")

  await select("SolidJS")
  await expect(
    frame.getByRole("tabpanel", { name: "Code", exact: true }).getByText("controls.solid.tsx"),
  ).toBeVisible()
  await copiedSource("controls.solid.tsx")
})

for (const width of [390, 1280]) {
  test(`framework selection updates component Usage and open Code at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto(base + components + "disclosure/tabs/")
    const frame = page.locator("[data-docs-example-frame]")
    const code = frame.getByRole("tab", { name: "Code", exact: true })
    const panel = frame.getByRole("tabpanel", { name: "Code", exact: true })
    const usage = page
      .locator("main")
      .getByRole("heading", { name: "Usage and source code" })
      .locator("..")
      .locator("pre code.language-tsx")
    const menu = page.getByRole("button", { name: "Menu", exact: true })
    const select = async (label: string) => {
      if (width === 390) await menu.click()
      await page.getByRole("combobox", { name: "Framework", exact: true }).click()
      await page.getByRole("option", { name: label, exact: true }).click()
      if (width === 390) await menu.click()
    }

    await code.click()
    await expect(usage).toContainText("@docs-sdk-dev/solid/content/choices")
    await expect(panel.getByText("controls.solid.tsx")).toBeVisible()

    await select("React")
    await expect(usage).toContainText("@docs-sdk-dev/react/content/client")
    await expect(code).toHaveAttribute("aria-selected", "true")
    await expect(panel.getByText("controls.react.tsx")).toBeVisible()
    await expect(
      panel.getByRole("figure", { name: /^controls\.react\.tsx/ }).locator("pre"),
    ).toContainText("@docs-sdk-dev/react/content/client")

    await select("SolidJS")
    await expect(usage).toContainText("@docs-sdk-dev/solid/content/choices")
    await expect(code).toHaveAttribute("aria-selected", "true")
    await expect(panel.getByText("controls.solid.tsx")).toBeVisible()
  })
}

test("Tabs keeps a painted preview during a cold framework switch in both directions", async ({
  page,
}) => {
  async function pause(match: RegExp) {
    let requested!: () => void
    let release!: () => void
    const pending = new Promise<void>((done) => {
      requested = done
    })
    const resume = new Promise<void>((done) => {
      release = done
    })
    await page.route(
      match,
      async (route) => {
        requested()
        await resume
        await route.fallback()
      },
      { times: 1 },
    )
    return { pending, release }
  }

  const route = base + components + "disclosure/tabs/"
  const solidModule = await pause(/\/assets\/controls\.solid-[^/]+\.js$/)
  const reactPage = await pause(/\/__docs-context\/[^/]+\.html$/)
  const reactModule = await pause(/\/assets\/controls\.react-[^/]+\.js$/)
  const solidPage = await pause(/\/disclosure\/tabs\/\?ctx\.framework=solid$/)
  const frame = page.locator("[data-docs-example-frame]")
  const snapshot = frame.locator("[data-docs-example-prerender]")
  const live = frame.locator("[data-docs-example] .framework-demo").getByRole("tab", {
    name: "Reader",
    exact: true,
  })
  const loading = frame.locator("[data-docs-example-loading]")
  const framework = page.getByRole("combobox", { name: "Framework", exact: true })
  const usage = page
    .locator("main pre code.language-tsx")
    .filter({ hasText: "import { ContentTabs }" })
  async function select(name: string) {
    await framework.click()
    await page.getByRole("option", { name, exact: true }).click()
  }
  try {
    await page.goto(route, { waitUntil: "domcontentloaded" })
    await solidModule.pending
    await expect(snapshot).toBeVisible()
    await expect(snapshot.locator('button[aria-selected="true"]')).toHaveText("Reader")
    await expect(loading).toBeHidden()
    solidModule.release()
    await expect(live).toBeVisible()
    await expect(snapshot).toBeHidden()

    const trace = await page.evaluateHandle(() => {
      const gaps: string[] = []
      let sample = 0
      function observe() {
        const visible = Array.from(
          document.querySelectorAll("[data-docs-example-frame] .framework-demo"),
        ).some(
          (demo) =>
            demo.getBoundingClientRect().height > 0 &&
            getComputedStyle(demo).visibility === "visible",
        )
        if (!visible) gaps.push(location.search)
        sample = requestAnimationFrame(observe)
      }
      sample = requestAnimationFrame(observe)
      return {
        stop() {
          cancelAnimationFrame(sample)
          return gaps
        },
      }
    })

    await select("React")
    await reactPage.pending
    await expect(framework).toHaveText("SolidJS")
    await expect(usage).toContainText("@docs-sdk-dev/solid/content/choices")
    await expect(live).toBeVisible()
    expect(page.url()).toBe(route)
    reactPage.release()
    await reactModule.pending
    await expect(framework).toHaveText("React")
    await expect(usage).toContainText("@docs-sdk-dev/react/content/client")
    await expect(snapshot).toBeVisible()
    await expect(snapshot).toHaveAttribute("inert", "")
    await expect(snapshot).toContainText("Browse the published guide.")
    await expect(loading).toBeHidden()
    reactModule.release()
    await expect(live).toBeVisible()
    await expect(snapshot).toBeHidden()

    await select("SolidJS")
    await solidPage.pending
    await expect(framework).toHaveText("React")
    await expect(usage).toContainText("@docs-sdk-dev/react/content/client")
    await expect(live).toBeVisible()
    solidPage.release()
    await expect(framework).toHaveText("SolidJS")
    await expect(usage).toContainText("@docs-sdk-dev/solid/content/choices")
    await expect(live).toBeVisible()
    await expect(loading).toBeHidden()
    await frame.getByRole("tab", { name: "Author", exact: true }).click()
    await expect(frame.getByText("Selected tab author")).toBeVisible()
    expect(await trace.evaluate((trace) => trace.stop())).toEqual([])
    await trace.dispose()
  } finally {
    for (const gate of [solidModule, reactPage, reactModule, solidPage]) gate.release()
  }
})

test("the React preview exposes a retry after its module request fails", async ({ page }) => {
  const pattern = /\/assets\/controls\.react-[^/]+\.js$/
  await page.route(pattern, (route) => route.abort())
  await page.goto(base + components + "disclosure/tabs/?ctx.framework=react")
  const frame = page.locator("[data-docs-example-frame]")
  const retry = frame.getByRole("button", { name: "Retry preview", exact: true })
  await expect(retry).toBeVisible()
  await expect(frame.getByRole("tab", { name: "Reader", exact: true })).toHaveCount(0)

  await page.unroute(pattern)
  await retry.click()
  await expect(frame.getByRole("tab", { name: "Reader", exact: true })).toBeVisible()
})

for (const framework of ["solid", "react", "next"] as const) {
  test(`a named reading preference uses its host default and permissions in ${framework}`, async ({
    page,
  }) => {
    await page.goto(base + components + "reading/reading-preferences/?ctx.framework=" + framework)
    const preview = page.locator("[data-docs-example] .framework-demo")
    const density = preview.getByRole("combobox", { name: "Reading density" })
    await expect(density).toHaveValue("comfortable")
    await expect(density.getByRole("option", { name: "wide" })).toBeDisabled()
    await density.selectOption("compact")
    await expect(preview.getByText("Density compact")).toBeVisible()

    const frame = page.locator("[data-docs-example-frame]")
    await frame.getByRole("tab", { name: "Code", exact: true }).click()
    const source = frame.getByRole("tabpanel", { name: "Code", exact: true })
    const runtime = framework === "solid" ? "solid" : "react"
    await expect(source.getByText(`reading-density.${runtime}.tsx`, { exact: true })).toBeVisible()
    await expect(source.locator("pre").first()).toContainText("<Reading.Preference")
    await expect(source.locator("pre").first()).toContainText(`@docs-sdk-dev/${runtime}/reading`)
  })
}

test("feedback reports authorization, pending, rejection and a successful retry", async ({
  page,
}) => {
  await page.goto(base + components + "reading/feedback/")
  const demo = page.locator("[data-docs-example] .framework-demo")
  await expect(demo.getByRole("button", { name: "Report another page" })).toBeDisabled()
  const reject = demo.getByRole("checkbox", { name: "Reject writes" })
  await reject.press("Space")
  const submit = demo.getByRole("button", { name: "Helpful", exact: true })
  await submit.click()
  await expect(demo.getByText("Status pending")).toBeVisible()
  await expect(demo.getByText("Status error")).toBeVisible()
  await reject.press("Space")
  await submit.click()
  await expect(demo.getByText("Status sent")).toBeVisible()
  await expect(demo.getByLabel("Feedback event trace")).toHaveText(
    "idle → pending → error → pending → sent",
  )
})

test("search behavior reads the published index and exposes its real transitions", async ({
  page,
}) => {
  await page.goto(base + "/framework/behaviors/search/#createsearchstore")
  const demo = page.locator("[data-docs-example] .framework-demo")
  await demo.getByRole("textbox", { name: "Search the current publication" }).fill("code block")
  const trace = demo.getByLabel("Search event trace")
  await expect(trace).toHaveText("idle → loading → ready")
  await demo.getByRole("button", { name: "Select first result" }).click()
  await expect(demo.locator("dt").filter({ hasText: "Selected route" }).locator("+ dd")).toHaveText(
    /^\/[^ ]+/,
  )
  await expect(demo.locator("dt").filter({ hasText: "History" }).locator("+ dd")).toHaveText(
    "code block",
  )
  await demo.getByRole("button", { name: "Clear", exact: true }).click()
  await expect(trace).toHaveText("idle → loading → ready → idle")
})

test("request preview reads the real manifest and a media preview restores focus", async ({
  page,
}) => {
  await page.goto(base + components + "references/api-request/")
  const demo = page.locator("[data-docs-example] .framework-demo")
  await demo.getByRole("button", { name: "Read manifest" }).click()
  await expect(demo.locator("output")).toContainText("200")
  await expect(demo.locator("pre")).toContainText("schemaVersion")

  await page.goto(base + components + "disclosure/media-zoom/")
  const trigger = page.getByRole("button", { name: "Enlarge app icon" })
  await trigger.click()
  await expect(page.getByRole("dialog", { name: "Docs SDK app icon" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog")).toBeHidden()
  await expect(trigger).toBeFocused()
})

test("component catalog and portable example copy are visible without JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  try {
    const page = await context.newPage()
    await serveSite(page)
    await page.goto(base + components + "catalog/")
    await expect(
      page.getByRole("link", { name: /Code Block — Display a named code source/ }),
    ).toBeVisible()
    await page.goto(base + "/zh-CN" + components + "catalog/")
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("组件目录")
    const localizedEntry = page.getByRole("link", { name: /Code Block — 展示带标题的代码/ })
    await expect(localizedEntry).toHaveAttribute("href", "/zh-CN" + codeBlock)
    await localizedEntry.click()
    await expect(page.getByRole("heading", { level: 2, name: "用法和源码" })).toBeVisible()
    await page.goto(base + codeBlock)
    await expect(page.getByText(/The retention\.ts example displays three lines/)).toBeVisible()
    await expect(
      page.locator("pre").filter({ hasText: "createCodeBlockBehavior" }).first(),
    ).toBeVisible()
  } finally {
    await context.close()
  }
})

test("the publication resource shows its portable preview before the browser module loads", async ({
  page,
}) => {
  await page.route(/\/assets\/client-[^/]+\.js$/, (route) => route.abort())
  await page.goto(base + components + "examples/resource-preview/")
  const frame = page.locator("[data-docs-example-frame]")
  await expect(frame.locator("[data-docs-example-fallback]")).toContainText(
    "This resource reads the current publication manifest",
  )
  await expect(frame.locator("[data-docs-example-fallback]")).toBeVisible()
  await expect(frame.locator("[data-docs-example-loading]")).toBeHidden()
})

test("the document and resource previews load data from the published revision", async ({
  page,
}) => {
  await page.goto(base + components + "document/document-content/")
  const document = page.locator("[data-docs-example] .framework-demo")
  await expect(document.getByRole("heading", { name: "Compose content primitives" })).toBeVisible()
  await expect(document.getByText(/Use published content for the document body/)).toBeVisible()

  await page.goto(base + "/zh-CN" + components + "document/document-content/")
  await expect(document.getByRole("heading", { name: "组合内容基础部件" })).toBeVisible()
  await expect(document.getByText(/文档正文应使用已发布的内容/)).toBeVisible()

  await page.goto(base + components + "examples/resource-preview/#interactive-preview")
  const version = page.getByLabel("Published resource version")
  await expect(version).toHaveText(/Schema version \d+ · \d+ published documents/)
  const frame = page.locator("[data-docs-example-frame]").filter({ has: version })
  await expect(frame.getByRole("button", { name: "Props", exact: true })).toHaveCount(0)
  await frame.getByRole("tab", { name: "Code", exact: true }).click()
  await expect(
    frame.getByRole("tabpanel", { name: "Code", exact: true }).locator("code"),
  ).toContainText("Published resource version")
  await expect(frame.locator("pre[data-highlighted] code span[style]").first()).toBeVisible()
  await frame.getByRole("tab", { name: "Preview", exact: true }).click()
  await expect(version).toBeVisible()
})

test("the official site shows Twoslash types and leaves page actions disabled", async ({
  page,
}) => {
  await page.goto(base + "/site/appearance/")
  await expect(page.locator("[data-docs-page-actions]")).toHaveCount(0)
  const demo = page.locator("pre[data-docs-twoslash]").filter({ hasText: "const config" })
  await expect(demo).toContainText("^ const config: DocsConfig")
  const target = demo.locator('[data-docs-type^="(alias) defineConfig"]').first()
  await target.scrollIntoViewIfNeeded()
  // Scroll first: the scroll a hover would cause hides the tooltip until the pointer moves again.
  await target.hover()
  await expect(page.getByRole("tooltip")).toContainText("defineConfig")
  await page.goto(base + "/zh-CN/site/appearance/")
  await expect(page.locator("[data-docs-page-actions]")).toHaveCount(0)
})
