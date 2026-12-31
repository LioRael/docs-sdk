import { expect, test, type Locator, type Page } from "@playwright/test"
import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { basename, extname, join, resolve } from "node:path"
import { isDeepStrictEqual, promisify, stripVTControlCharacters } from "node:util"
import { parse, serialize, type DefaultTreeAdapterTypes } from "parse5"
import type { ExampleVariant } from "../packages/core/src/model.js"
import { componentRegistry } from "../packages/core/src/components.js"
import { capture, loadProject } from "@docs-sdk-dev/node"
import { createCompiler } from "@docs-sdk-dev/core"
import matrix from "./fixtures/official-documentation-capabilities.json" with { type: "json" }

const site = resolve("apps/web")
const official = await loadProject(site, await capture(site))
const examples = componentRegistry([], [], undefined, official.examples).get(
  "Example",
)?.exampleAssets
const frameworkExamples = [...(examples?.values() ?? [])].filter(
  ({ example }) =>
    example.id.startsWith("framework-") && !example.variants?.some((variant) => variant.resource),
)
const base = "http://localhost"
const output = process.env.DOCS_OFFICIAL_TEST_OUTPUT ?? "apps/web/dist/site"
const components = "/framework/components/"
const codeBlock = components + "code/code-block/"
function hostContext(host: string) {
  return host === "solid" ? { framework: "solid" } : { framework: "react", integration: host }
}

function hostQuery(host: string) {
  return host === "next" ? "ctx.framework=react&ctx.integration=next" : "ctx.framework=" + host
}

const staticPreviews = new Map<string, RegExp>([
  ["framework-media-zoom", /<img\b[^>]*\balt="Docs SDK cover"/],
  ["framework-callout", /<aside[^>]*role="note"/],
  ["framework-cards", /href="\/framework\/components\/code\/code-block\/"/],
  ["framework-heading", /id="published-artifacts-demo"[\s\S]*href="#published-artifacts-demo"/],
  ["framework-outline", /href="#reference-outline-target"[\s\S]*id="reference-outline-target"/],
  ["framework-reference-link", /href="\/framework\/components\/code\/code-block\/"/],
])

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

test("the published official docs preserve the green palette in both token references", async ({
  page,
}) => {
  await page.goto(base + "/site/appearance/")
  for (const [colorScheme, expected] of [
    ["light", "#345344"],
    ["dark", "#c5d9c8"],
  ] as const) {
    await page.emulateMedia({ colorScheme })
    const accent = await page
      .locator("html")
      .evaluate((html) => getComputedStyle(html).getPropertyValue("--docs-color-accent").trim())
    expect(accent).toBe(expected)
  }
  const download = "/design-tokens/site/tokens/"
  const css = await readFile(join(output, download, "tokens.css"), "utf8")
  for (const [locale, title] of [
    ["", "Site design tokens"],
    ["/zh-CN", "本站设计令牌"],
  ]) {
    await page.goto(base + locale + "/site/tokens/reference/")
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible()
    const accent = page
      .locator("main tr")
      .filter({ has: page.getByText("accent", { exact: true }) })
    await expect(accent).toContainText("#345344")
    await expect(accent).toContainText("#c5d9c8")
    await expect(page.locator('main a[href="' + download + 'tokens.json"]')).toBeVisible()
    await expect(page.locator('main a[href="' + download + 'tokens.css"]')).toBeVisible()
  }
  expect(css).toContain("--light-colors-accent: #345344;")
  expect(css).toContain("--dark-colors-accent: #c5d9c8;")
})

test("generated and inline examples share Islands preview and installation controls", async ({
  page,
}) => {
  for (const route of ["variant-playground", "preview-label"]) {
    await page.goto(base + components + "examples/" + route + "/")
    const preview = page.locator("button.docs-frame-tab").first()
    const install = page.locator('[data-docs-package-install] [role="tab"]').first()
    for (const tab of [preview, install]) {
      await expect(tab).toHaveCSS("border-radius", "10px")
      await expect(tab).toHaveCSS("border-top-width", "0px")
      await expect(tab).toHaveCSS("text-transform", "none")
    }
    await expect(page.locator("[data-docs-example-frame]").first()).toHaveCSS(
      "border-radius",
      "16px",
    )
    await install.press("ArrowRight")
    await expect(page.locator('[data-docs-package-install] [role="tab"]').nth(1)).toBeFocused()
  }
})

test("published native examples have a first frame in every official framework projection", async () => {
  const index = JSON.parse(await readFile(resolve(output, "dimensions.json"), "utf8")) as {
    documents: { route: string }[]
    contextPages: Record<
      string,
      { context: { framework?: string; integration?: string }; file: string }[]
    >
  }
  const coverage = new Set<string>()
  const missing: string[] = []
  function text(node: DefaultTreeAdapterTypes.Node): string {
    if ("value" in node && node.nodeName === "#text") return node.value.trim()
    if ("attrs" in node && node.tagName === "img")
      return node.attrs.find(({ name }) => name === "alt")?.value.trim() ?? ""
    return "childNodes" in node ? node.childNodes.map(text).join("").trim() : ""
  }
  function checkFrames(node: DefaultTreeAdapterTypes.Node, file: string) {
    if ("tagName" in node && node.attrs.some(({ name }) => name === "data-docs-example-frame")) {
      const children = node.childNodes.filter((child) => "tagName" in child)
      const childWith = (name: string) =>
        children.find((child) => child.attrs.some((attribute) => attribute.name === name))
      const host = childWith("data-docs-example-name")
      const name = host?.attrs.find(({ name }) => name === "data-docs-example-name")?.value
      if (name?.startsWith("framework-")) {
        coverage.add(name)
        const context = JSON.parse(
          host?.attrs.find(({ name }) => name === "data-docs-example-context")?.value ?? "{}",
        ) as { framework?: string; integration?: string }
        const selected = nativeExamples
          .get(name)
          ?.find((variant) =>
            isDeepStrictEqual(
              variant.context,
              hostContext(context.integration ?? context.framework ?? "solid"),
            ),
          )
        if (selected) {
          const variants = JSON.parse(
            host?.attrs.find(({ name }) => name === "data-docs-example-variants")?.value ?? "[]",
          ) as ExampleVariant[]
          const published = variants.find((variant) =>
            isDeepStrictEqual(variant.context, selected.context),
          )
          if (!published || !isDeepStrictEqual(moduleFields(published), moduleFields(selected)))
            missing.push(`${file} ${name}: incorrect published module or source bundle`)
        }
        const activationOnly =
          name === "framework-resource-preview" || selected?.serverPreview === false
        const preview = childWith("data-docs-example-prerender")
        const fallback = childWith("data-docs-example-fallback")
        if (activationOnly) {
          if (!fallback || !text(fallback)) missing.push(`${file} ${name}: empty portable fallback`)
        } else if (
          fallback ||
          host?.attrs.some(({ name }) => name === "data-docs-example-group-fallback") ||
          JSON.parse(
            host?.attrs.find(({ name }) => name === "data-docs-example-variants")?.value ?? "[]",
          ).some(
            (variant: ExampleVariant) =>
              variant.fallbackHtml !== undefined || variant.markdown !== undefined,
          )
        ) {
          missing.push(`${file} ${name}: interactive frame carries portable copy`)
        }
        if (activationOnly && preview) missing.push(`${file} ${name}: unexpected pre-render`)
        if (!activationOnly && (!preview || !text(preview)))
          missing.push(`${file} ${name}: empty pre-render`)
        const expectedMarkup = staticPreviews.get(name)
        if (expectedMarkup && preview && !expectedMarkup.test(serialize(preview)))
          missing.push(`${file} ${name}: published preview is missing ${expectedMarkup}`)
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
  expect([...coverage].sort()).toEqual(
    [...frameworkExamples.map(({ example }) => example.id), "framework-resource-preview"].sort(),
  )
  expect(missing).toEqual([])
  for (const { guide, example } of matrix.uiComponents) {
    if (!example) continue
    for (const route of [guide, "/zh-CN" + guide]) {
      const fileForFramework = new Map(
        (index.contextPages[route] ?? []).map(({ context, file }) => [
          context.integration ?? context.framework,
          file,
        ]),
      )
      for (const framework of ["solid", "react", "next"]) {
        const file =
          framework === "solid" ? route.slice(1) + "index.html" : fileForFramework.get(framework)
        expect(file, `${route} (${framework})`).toBeDefined()
        const html = await readFile(resolve(output, file!), "utf8")
        expect(html, `${route} (${framework})`).toContain(`data-docs-example-name="${example}"`)
      }
    }
  }
})

test("the published framework component recipes use the right public entries in each edition", async () => {
  const index = JSON.parse(await readFile(resolve(output, "dimensions.json"), "utf8")) as {
    contextPages: Record<
      string,
      { context: { framework?: string; integration?: string }; file: string }[]
    >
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
            : index.contextPages[route]?.find(
                ({ context }) => (context.integration ?? context.framework) === framework,
              )?.file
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
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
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
    const steps = nativeExamples
      .get("framework-steps")
      ?.find(({ context }) => isDeepStrictEqual(context, hostContext("solid")))
    expect(steps?.source).toBeDefined()
    const stem = basename(steps!.source, extname(steps!.source))
    const sourceChunk = (url: URL) =>
      url.pathname.startsWith("/assets/" + stem + "-") && url.pathname.endsWith(".js")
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
      const fallback = frame.locator("[data-docs-example-fallback]")
      await expect(snapshot).toBeVisible()
      await expect(snapshot).toContainText("Capture")
      await expect(fallback).toBeHidden()
      const frameBounds = await frame.boundingBox()
      const nextHeading = page.locator("#usage-and-source-code")
      const headingBounds = await nextHeading.boundingBox()
      const sourceRequested = page.waitForRequest((request) => sourceChunk(new URL(request.url())))
      releaseClient()
      await expect(search).toBeEnabled()
      expect(await search.boundingBox()).toEqual(firstPaint)
      await sourceRequested
      await expect(snapshot).toBeVisible()
      await expect(snapshot).toContainText("Capture")
      await expect(fallback).toBeHidden()
      expect(await frame.boundingBox()).toEqual(frameBounds)
      // Catch a toolbar-only frame even if the final bounds match the snapshot.
      const sizes = await frame.evaluateHandle((node) => {
        const heights: number[] = []
        const observer = new ResizeObserver(([entry]) => heights.push(entry!.contentRect.height))
        observer.observe(node)
        return { heights, observer }
      })
      releaseExample()
      await expect(
        frame
          .locator("[data-docs-example]")
          .getByRole("list")
          .getByText("Capture", { exact: true }),
      ).toBeVisible()
      await expect(snapshot).toBeHidden()
      await expect(fallback).toBeHidden()
      expect(await frame.boundingBox()).toEqual(frameBounds)
      expect(await nextHeading.boundingBox()).toEqual(headingBounds)
      const heights = await sizes.evaluate(async (sample) => {
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        )
        sample.observer.disconnect()
        return sample.heights
      })
      expect(heights.length).toBeGreaterThan(0)
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1)
      expect(errors).toEqual([])
    } finally {
      releaseClient()
      releaseChrome()
      releaseExample()
    }
  })
}

test("mobile search accepts input while its stylesheet downloads", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 795 })
  const route = "/framework/overview/"
  const published = await readFile(resolve(output, "." + route, "index.html"), "utf8")
  const asset = /<link data-docs-search-style href="([^"]+)"/.exec(published)?.[1]
  expect(asset).toBeTruthy()
  let count = 0
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(base + asset, async (request) => {
    count++
    await held
    await request.fallback()
  })
  let releaseCommand!: () => void
  const commandHeld = new Promise<void>((resolve) => {
    releaseCommand = resolve
  })
  let commandRequested = false
  await page.route(/\/assets\/search-command-[\w-]{8}\.js$/, async (request) => {
    commandRequested = true
    await commandHeld
    await request.fallback()
  })
  const backdropOpacity = () =>
    page.locator("body").evaluate((body) => getComputedStyle(body, "::after").opacity)
  try {
    await page.goto(base + route)
    const search = page.getByRole("button", { name: "Search", exact: true })
    await expect(search).toBeEnabled()
    expect(count).toBe(0)

    await page.keyboard.press("ControlOrMeta+k")
    const pending = page.locator("dialog[data-docs-search-loading]")
    await expect(pending).toHaveCSS("opacity", "0")
    await expect(pending.getByRole("combobox", { name: "Search query" })).toBeFocused()
    await page.keyboard.type("content")
    await expect.poll(() => count).toBe(1)
    await expect.poll(() => commandRequested).toBe(true)
    release()
    // Before the stylesheet loads, ::after has no content and its initial opacity is already 1.
    await expect(pending).toHaveCSS("opacity", "1")
    await expect.poll(backdropOpacity).toBe("1")
    const surface = page.locator(".islands-search-dialog .islands-search-surface")
    const input = page.locator(".islands-search-dialog [data-slot='command-input']")
    const close = page.getByRole("button", { name: "Close search" })
    const bounds = await Promise.all([
      surface.boundingBox(),
      input.boundingBox(),
      close.boundingBox(),
    ])
    expect(bounds[0]?.height).toBeGreaterThan(0)
    const loadingFilters = pending.locator(".search-filters")
    await expect(loadingFilters.locator("select")).toHaveCount(0)
    await expect(loadingFilters.locator('[data-slot="select-value"]')).toHaveText([
      "Docs Framework",
      "All sections",
      "English",
    ])
    releaseCommand()

    const query = page
      .locator(".islands-search-dialog:not([data-docs-search-loading])")
      .getByRole("combobox", { name: "Search query" })
    await expect(query).toBeFocused()
    await expect(query).toHaveValue("content")
    await expect(
      page.locator('.islands-search-dialog .search-filters button[role="combobox"]'),
    ).toHaveCount(3)
    expect(
      await Promise.all([surface.boundingBox(), input.boundingBox(), close.boundingBox()]),
    ).toEqual(bounds)
    expect(await backdropOpacity()).toBe("1")
    await query.press("Escape")
    await expect(search).toBeFocused()
    await expect.poll(backdropOpacity).toBe("0")
  } finally {
    release()
    releaseCommand()
  }
})

test("the official Navigation Tree has a dedicated, visible example at phone width", async ({
  browser,
  page,
}) => {
  const viewport = { width: 390, height: 844 }
  const route = base + "/zh-CN" + components + "navigation/navigation-tree/"
  await page.setViewportSize(viewport)
  await page.goto(route)
  const frame = page.locator("[data-docs-example-frame]")
  const tree = frame
    .locator("[data-docs-example]")
    .getByRole("tree", { name: "Component reference example" })
  await expect(tree).toBeVisible()
  await expect(frame.locator("[data-docs-example-fallback]")).toBeHidden()
  await expect(page.getByRole("button", { name: /运行示例|Run example/ })).toHaveCount(0)

  const withoutScript = await browser.newPage({ javaScriptEnabled: false, viewport })
  try {
    await serveSite(withoutScript)
    await withoutScript.goto(route)
    const frame = withoutScript.locator("[data-docs-example-frame]")
    await expect(frame.locator("[data-docs-example-fallback]")).toHaveCount(0)
    const snapshot = frame.locator("[data-docs-example-prerender]")
    await expect(snapshot).toBeVisible()
    await expect(snapshot).toContainText("Framework")
  } finally {
    await withoutScript.close()
  }
})

test("Callouts align their first line and retain readable spacing in both themes", async ({
  page,
}) => {
  const route = components + "content/callout/"
  const article = await createCompiler(async () => ({
    text: [
      "安装前请先确认项目的要求。",
      "",
      "> [!CAUTION]",
      "> 贡献者必须使用 JDK 8。",
      ">",
      "> 插件作者可以使用更高版本。",
      "",
      "> [!TIP]",
      "> 部分 Minecraft 版本需要更高版本的 JDK。",
    ].join("\n"),
    revision: "r",
  })).page({ scope: "guide", id: "notice", title: "JDK", file: "notice.md" })
  const markup = article.sections[0]!.artifacts[0]!.html
  for (const [locale, width] of [
    ["", 1200],
    ["/zh-CN", 390],
  ] as const) {
    await page.setViewportSize({ width, height: 795 })
    await page.emulateMedia({ colorScheme: "light" })
    await page.goto(base + locale + route)
    const native = page.locator(".example-body aside[data-docs-callout]").first()
    await expect(native.locator("[data-docs-callout-title]")).toHaveText(
      "Keep artifact URLs stable",
    )
    // Add the compiler's HTML to actual article prose, outside the component preview.
    const prose = page.locator("#main .prose").first()
    await prose.evaluate((node, html) => node.insertAdjacentHTML("afterbegin", html), markup)
    const authored = prose.locator('blockquote[data-docs-callout-type="danger"]')
    const tip = prose.locator('blockquote[data-docs-callout-type="tip"]')
    await expect(authored.locator("[data-docs-callout-title]")).toHaveText("Danger")
    await expect(tip.locator("[data-docs-callout-title]")).toHaveText("Tip")
    const articleInset = await authored.evaluate((node) =>
      Math.abs(
        node.getBoundingClientRect().left -
          node.previousElementSibling!.getBoundingClientRect().left,
      ),
    )
    expect(articleInset).toBeLessThan(1)

    for (const box of [native, authored]) {
      await expect(box).toBeVisible()
      await expect
        .poll(() => box.evaluate((node) => getComputedStyle(node, "::before").inlineSize))
        .toBe("16px")
      const inspect = () =>
        box.evaluate((node) => {
          const title = node.querySelector("[data-docs-callout-title]")!
          const icon = getComputedStyle(node, "::before")
          const style = getComputedStyle(node)
          const lineCenter =
            title.getBoundingClientRect().top +
            Number.parseFloat(getComputedStyle(title).lineHeight) / 2
          const iconCenter =
            node.getBoundingClientRect().top +
            Number.parseFloat(style.borderTopWidth) +
            Number.parseFloat(icon.insetBlockStart) +
            Number.parseFloat(icon.blockSize) / 2
          const paragraphs = [...node.querySelectorAll("p:not([data-docs-callout-title])")]
          const [first, second] = paragraphs.map((p) => p.getBoundingClientRect())
          return {
            alignment: Math.abs(iconCenter - lineCenter),
            titleGap: first!.top - title.getBoundingClientRect().bottom,
            paragraphGap: second!.top - first!.bottom,
            clipped: node.scrollWidth > node.clientWidth,
            icon: icon.backgroundColor,
            surface: style.backgroundColor,
            border: style.borderTopWidth,
            shadow: style.boxShadow,
          }
        })
      const light = await inspect()
      expect(light.alignment).toBeLessThan(1)
      expect(light.titleGap).toBeCloseTo(4, 0)
      expect(light.paragraphGap).toBeCloseTo(8, 0)
      expect(light.clipped).toBe(false)
      expect(light.border).toBe("0px")
      expect(light.shadow).toBe("none")

      await page.emulateMedia({ colorScheme: "dark" })
      const dark = await inspect()
      expect(dark.icon).not.toBe(light.icon)
      expect(dark.surface).not.toBe(light.surface)
      await page.emulateMedia({ colorScheme: "light" })
    }
    const tone = (box: Locator) =>
      box.evaluate((node) => getComputedStyle(node, "::before").backgroundColor)
    expect(await tone(authored)).not.toBe(await tone(tip))
    const palette = (box: Locator) =>
      box.evaluate((node) => ({
        background: getComputedStyle(node).backgroundColor,
        title: getComputedStyle(node.querySelector("[data-docs-callout-title]")!).color,
      }))
    expect(await palette(authored)).toEqual(await palette(tip))
  }
})

test("the live File List keeps the open branches and focus of its server preview", async ({
  page,
}) => {
  let resume!: () => void
  const paused = new Promise<void>((resolve) => {
    resume = resolve
  })
  await page.route(/\/assets\/client-[^/]+\.js$/, async (route) => {
    await paused
    await route.fallback()
  })
  const frame = page.locator("[data-docs-example-frame]")
  try {
    await page.goto(base + components + "content/file-list/", { waitUntil: "commit" })
    const folder = frame.locator("[data-docs-example-prerender] summary").last()
    await folder.press("Space")
    await expect(folder).toBeFocused()
    await expect(frame.getByText("install.mdx", { exact: true })).toBeVisible()
  } finally {
    resume()
  }
  await expect(frame.locator("[data-docs-example-prerender]")).toHaveCount(0)
  const live = frame.locator("[data-docs-example-ready] summary").last()
  await expect(live).toBeFocused()
  await expect(frame.getByText("install.mdx", { exact: true })).toBeVisible()
  await live.press("Enter")
  await expect(frame.getByText("install.mdx", { exact: true })).toBeHidden()
})

test("authored file lists and link cards work without JavaScript", async ({ browser }) => {
  const page = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 320, height: 800 },
  })
  try {
    await serveSite(page)
    await page.goto(base + components + "content/file-list/")
    const preview = page.locator("[data-docs-example-prerender]")
    await preview.locator("summary").last().press("Enter")
    await expect(preview.getByText("install.mdx", { exact: true })).toBeVisible()
    const files = page.locator("[data-docs-file-list]").filter({ hasText: "guides/" })
    const folder = files.locator("summary").last()
    const file = files.getByText("install.mdx", { exact: true })
    await expect(folder).toBeVisible()
    await expect(file).toBeHidden()
    const empty = files.locator("[data-docs-empty-folder]")
    await expect(empty).toHaveText("drafts/")
    await expect(empty.locator("summary")).toHaveCount(0)
    const folderIcon = await folder.evaluate((el) => getComputedStyle(el, "::after").maskImage)
    expect(folderIcon).not.toBe("none")
    expect(await empty.evaluate((el) => getComputedStyle(el, "::before").maskImage)).toBe(
      folderIcon,
    )
    await folder.press("Enter")
    await expect(file).toBeVisible()
    await expect(file).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    await expect(folder).toBeFocused()
    await expect(files.locator("ul").first()).toHaveCSS("border-inline-start-width", "1px")
    await folder.press("Space")
    await expect(file).toBeHidden()

    await page.goto(base + components + "content/cards/")
    const cards = page
      .locator("[data-docs-cards]")
      .filter({ has: page.locator("[data-docs-card-description]") })
    const description = cards.locator("[data-docs-card-description]").first()
    await expect(description).toHaveCSS("display", "block")
    await expect(cards.getByRole("link")).toHaveCount(2)
    const items = cards.locator("li")
    await expect(items).toHaveCount(2)
    expect((await items.nth(1).boundingBox())!.y).toBeGreaterThan(
      (await items.first().boundingBox())!.y,
    )
    await page.setViewportSize({ width: 1360, height: 900 })
    await expect
      .poll(
        async () => (await items.nth(1).boundingBox())!.y - (await items.first().boundingBox())!.y,
      )
      .toBe(0)
    await description.scrollIntoViewIfNeeded()
    const box = (await description.boundingBox())!
    await page.mouse.click(box.x + 10, box.y + box.height / 2)
    await expect(page).toHaveURL(base + codeBlock)
  } finally {
    await page.close()
  }
})

test("Islands applies its article surfaces to component previews", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 795 })
  const preview = (selector: string) => page.locator(".example-body").locator(selector).first()

  await page.goto(base + components + "content/cards/")
  const cards = preview("[data-docs-cards]")
  await expect(cards).toHaveCSS("gap", "8px")
  const card = cards.locator("li").first()
  const idle = await card.evaluate((node) => getComputedStyle(node).backgroundColor)
  await card.getByRole("link").hover()
  await expect(card).not.toHaveCSS("background-color", idle)
  await expect(card.getByRole("link")).toHaveCSS("text-decoration-line", "none")

  await page.goto(base + components + "content/steps/")
  const step = preview("[data-docs-steps] > li")
  await expect(step).toHaveCSS("padding-inline-start", "38px")
  await expect
    .poll(() => step.evaluate((node) => getComputedStyle(node, "::before").inlineSize))
    .toBe("26px")

  await page.goto(base + components + "disclosure/file-tree/")
  const tree = preview('[data-slot="tree"]')
  await expect(tree).toHaveCSS("padding-inline-start", "4px")
  await expect(tree).toHaveCSS("border-top-left-radius", "8px")
  await expect(tree.locator('[data-slot="tree-label"]').first()).toHaveCSS(
    "border-top-left-radius",
    "4px",
  )

  await page.goto(base + components + "disclosure/accordion/")
  const accordion = preview('[data-slot="accordion"]')
  const trigger = accordion.getByRole("button", { name: "Publish" })
  await expect(trigger).toHaveCSS("min-block-size", "40px")
  await trigger.press("Enter")
  await expect(trigger).toHaveAttribute("aria-expanded", "true")
  await expect(trigger).toHaveCSS("border-end-start-radius", "0px")
  await trigger.press("Enter")
  await expect(trigger).toHaveAttribute("aria-expanded", "false")
  await expect(trigger).toHaveCSS("border-end-start-radius", "8px")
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

  const highlighter = /\/assets\/example-source-worker-[^/]+\.js$/
  let releaseHighlighter: () => void = () => {}
  const delay = new Promise<void>((resolve) => {
    releaseHighlighter = resolve
  })
  await page.route(highlighter, async (route) => {
    await delay
    await route.fallback()
  })
  const requested = page.waitForRequest(highlighter)
  const source = frame.getByRole("tabpanel", { name: "源码", exact: true })
  const pre = source.locator("pre[data-docs-example-source]")
  try {
    await frame.getByRole("tab", { name: "源码", exact: true }).click()
    await requested
    await expect(frame.getByText("framework-table.solid.tsx", { exact: true })).toBeVisible()
    await expect(pre).toHaveCount(0)
  } finally {
    releaseHighlighter()
  }
  await expect(pre).toHaveAttribute("data-highlighted", "")
  await expect(pre.locator("code")).toContainText("export default function TableExample()")
  await expect(pre.locator("code span[style]").first()).toBeVisible()
  await expect(table).toBeHidden()
  await preview.click()
  await expect(table).toBeVisible()

  const toc = page.locator("[data-docs-compact-outline]")
  await toc.locator("summary").click()
  const install = toc.getByRole("link", { name: "安装", exact: true })
  await expect(install).toHaveAttribute("href", "#installation")
  await install.click()
  await expect(page).toHaveURL(/#installation$/)
  await expect(page.locator("h2#installation")).toBeInViewport()
  const setup = page.locator("[data-docs-example-installation]")
  const panel = setup.getByRole("tabpanel")
  await expect(panel).toHaveCSS("min-height", "0px")
  const initialHeight = (await panel.boundingBox())!.height
  for (const manager of ["pnpm", "Yarn", "Bun", "npm"]) {
    const tab = setup.getByRole("tab", { name: manager, exact: true })
    await tab.click()
    await expect(tab).toHaveAttribute("aria-selected", "true")
    await expect(panel.locator("[data-docs-install-manager]")).toHaveText(manager.toLowerCase())
    expect((await panel.boundingBox())!.height).toBeCloseTo(initialHeight)
  }
})

for (const prerender of [true, false]) {
  test(`compact preview keeps even gutters ${prerender ? "before" : "after"} activation`, async ({
    page,
  }) => {
    if (prerender) await page.route(/\/assets\/client-[^/]+\.js$/, (route) => route.abort())
    await page.goto(base + components + "examples/playground/#interactive-preview")
    // A consumer can provide a canvas shorter than the loading reservation.
    await page.addStyleTag({
      content:
        ".prose [data-docs-example-frame] div.example-body { min-block-size: 176px; padding: 0 }",
    })
    const frame = page.locator("[data-docs-example-frame]")
    const canvas = frame.locator(
      prerender
        ? "[data-docs-example-prerender] .example-body"
        : ".example-body[data-docs-example-ready]",
    )
    await expect(canvas).toBeVisible()
    const outer = (await frame.boundingBox())!
    const inner = (await canvas.boundingBox())!
    expect(inner.height).toBe(176)
    const gutter = inner.x - outer.x
    expect(gutter).toBeGreaterThan(0)
    expect(outer.x + outer.width - inner.x - inner.width).toBeCloseTo(gutter)
    expect(outer.y + outer.height - inner.y - inner.height).toBeCloseTo(gutter)
    const toolbar = frame.locator(".playground-toolbar:visible")
    for (const control of await toolbar.locator(".docs-frame-tab, .playground-tool").all()) {
      await expect(control).toHaveCSS("height", "32px")
    }
  })
}

test("preview controls distinguish selection, keyboard focus and idle reset", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base + components + "examples/playground/")
  const frame = page.locator("[data-docs-example-frame]")
  const reset = frame.getByRole("button", { name: "Reset props", exact: true })
  const props = frame.getByRole("button", { name: "Props", exact: true })
  const tab = frame.locator('.playground-views [aria-selected="true"]')
  const indicator = frame.locator('.playground-views [data-slot="tabs-indicator"][data-visible]')
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme })
    await expect(reset).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    await expect(indicator).toHaveCSS("box-shadow", /inset/)
    await tab.focus()
    await expect(tab).toHaveCSS("text-decoration-line", "underline")
    await props.press("Enter")
    await expect(props).toHaveAttribute("aria-expanded", "true")
    await expect(props).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    const input = frame.getByRole("textbox", { name: "label", exact: true })
    await input.focus()
    await expect(input).toHaveCSS("outline-offset", "-1px")
    await props.press("Enter")
    await expect(input).toBeHidden()
  }
})

test("Playground paints both editor toggles and their icons before activation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route(/\/assets\/client-[^/]+\.js$/, (route) => route.abort())
  await page.goto(base + components + "examples/playground/")
  const toolbar = page.locator("[data-docs-example-prerender] .playground-toolbar")
  for (const label of ["Props", "Trace"]) {
    const toggle = toolbar.locator(".playground-tool").filter({ hasText: label })
    await expect(toggle).toBeVisible()
    await expect(toggle.locator("svg")).toBeVisible()
    await expect(toggle).toHaveCSS("border-radius", "10px")
  }
})

test("the official Playground edits its live example through the shared props panel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base + components + "examples/playground/#interactive-preview")
  const frame = page.locator("[data-docs-example-frame]")
  await expect(frame.getByRole("link", { name: "Read the guide", exact: true })).toBeVisible()
  const toolbar = frame.locator(".playground-toolbar")
  const props = toolbar.getByRole("button", { name: "Props", exact: true })
  const trace = toolbar.getByRole("button", { name: "Trace", exact: true })
  await expect(trace).toBeVisible()
  await expect(trace.locator("svg")).toBeVisible()
  await expect(props.locator("svg")).toBeVisible()
  await expect(toolbar.getByRole("button", { name: "Reset props", exact: true })).toBeVisible()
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
  const fieldName = frame.locator(".playground-prop-name").filter({ hasText: /^label$/ })
  const input = frame.getByRole("textbox", { name: "label", exact: true })
  for (const property of ["color", "font-family"]) {
    const expected = await fieldName.evaluate(
      (el, key) => getComputedStyle(el).getPropertyValue(key),
      property,
    )
    await expect(label).toHaveCSS(property, expected)
  }
  await expect(destination).toHaveCSS(
    "padding-inline-start",
    await input.evaluate((el) => getComputedStyle(el).paddingInlineStart),
  )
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
  await trace.click()
  const traceEvents = frame.getByRole("list", { name: "Trace", exact: true })
  await expect(traceEvents.locator("..")).toHaveCSS("border-radius", "10px")
  await expect(traceEvents).toContainText("Props · destination")
  await expect(traceEvents).toContainText("Hosts → Components")
  await expect(frame.getByRole("textbox", { name: "label", exact: true })).toBeHidden()
  await trace.click()
  await expect(traceEvents).toBeHidden()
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
    if (/\/assets\/example-source-worker-[^/]+\.js$/.test(request.url()))
      highlighterRequests.push(request.url())
  })
  await page.goto(base + "/zh-CN" + components + "content/steps/#interactive-preview")
  const frame = page.locator("[data-docs-example-frame]")
  const list = frame.getByRole("list")
  const toolbar = frame.locator(".playground-toolbar")
  const preview = toolbar.getByRole("tab", { name: "预览", exact: true })
  const code = toolbar.getByRole("tab", { name: "源码", exact: true })
  const editor = frame.locator(".playground-editor-actions")
  const props = editor.getByRole("button", { name: "属性", exact: true })
  const reset = frame.getByRole("button", { name: "重置属性", exact: true })
  const start = frame.getByRole("spinbutton", { name: "start", exact: true })
  const firstTitle = frame.getByRole("textbox", { name: "firstTitle", exact: true })

  await expect(preview).toHaveAttribute("aria-selected", "true")
  await expect(list).toBeVisible()
  await expect(list).toHaveAttribute("start", "1")
  await expect(list.getByText("Capture", { exact: true })).toBeVisible()
  const canvas = frame.locator("div.example-body").first()
  await expect(canvas).toHaveCSS("min-height", "256px")
  await expect(frame).toHaveCSS("overflow-y", "visible")
  await expect(toolbar.getByRole("button")).toHaveCount(2)
  await expect(toolbar.getByRole("button", { name: "Trace", exact: true })).toHaveCount(0)
  await expect(toolbar.getByRole("button", { name: "重置属性", exact: true })).toBeVisible()
  const closedHeight = (await frame.boundingBox())!.height
  await expect(props).toHaveAttribute("aria-expanded", "false")
  await expect(start).toBeHidden()
  await props.click()
  const rows = frame.locator(".playground-row")
  await expect(rows).toHaveCount(2)
  await expect.poll(async () => (await frame.boundingBox())!.height).toBeGreaterThan(closedHeight)
  for (const row of await rows.all()) {
    const { label, input, right } = await row.evaluate((element) => {
      const label = element.querySelector(".playground-prop-name")!.getBoundingClientRect()
      const input = element.querySelector("input")!.getBoundingClientRect()
      type Box = { top: number; right: number; bottom: number; left: number }
      return {
        label: label.toJSON() as Box,
        input: input.toJSON() as Box,
        right: element.getBoundingClientRect().right,
      }
    })
    expect(input.left).toBeGreaterThanOrEqual(label.right - 1)
    expect(input.top).toBeLessThan(label.bottom)
    expect(input.right).toBeLessThanOrEqual(right + 1)
  }
  const numberBox = (await start.boundingBox())!
  const textBox = (await firstTitle.boundingBox())!
  expect(numberBox.width).toBeLessThan(textBox.width)
  expect(numberBox.x + numberBox.width).toBeCloseTo(textBox.x + textBox.width)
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
  const source = frame.getByRole("tabpanel", { name: "源码", exact: true })
  const displayedCode = source.locator("pre[data-docs-example-source] code")
  await expect(toolbar.getByText("framework-steps.solid.tsx", { exact: true })).toBeVisible()
  await expect(toolbar.getByRole("combobox", { name: "示例源码" })).toHaveCount(0)
  await expect(toolbar.getByRole("button", { name: "复制", exact: true })).toHaveCSS(
    "box-shadow",
    "none",
  )
  await expect(displayedCode).toContainText("export function StepsExample")
  await expect(displayedCode).toContainText("<Steps.Root start={Math.trunc(props.start ?? 1)}>")
  const token = source.locator("pre[data-highlighted] code span[style]").first()
  await expect(token).toBeVisible()
  expect(highlighterRequests).toHaveLength(1)
  const codeFont = await displayedCode.evaluate((node) => getComputedStyle(node).fontSize)
  await expect(token).toHaveCSS("font-size", codeFont)
  await expect(token).toHaveCSS("text-size-adjust", "100%")
  const lightColor = await token.evaluate((node) => getComputedStyle(node).color)
  await page.emulateMedia({ colorScheme: "dark" })
  await expect(token).not.toHaveCSS("color", lightColor)
  const raw = await readFile(
    "apps/web/content/examples/_playgrounds/framework-steps.solid.tsx",
    "utf8",
  )
  expect(await displayedCode.textContent()).toBe(raw)
  await frame.getByRole("button", { name: "复制", exact: true }).click()
  await expect(frame.getByRole("button", { name: "已复制", exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(raw)

  await preview.click()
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

test("the quick-start prompt and goal tabs collapse every inactive pane", async ({ page }) => {
  await page.goto(base + "/zh-CN/get-started/quick-start/")
  const goal = page
    .getByRole("region", { name: "你想构建什么？", exact: true })
    .locator(".docs-tabs:visible")
  const prompt = page
    .getByRole("region", { name: "复制任务", exact: true })
    .locator(".docs-tabs:visible")
  for (const [tabs, label] of [
    [goal, "Site（SSR）"],
    [prompt, "现有项目"],
  ] as const) {
    const inactive = tabs.locator('[role="tabpanel"][hidden="until-found"]')
    await expect(inactive.first()).toBeAttached()
    expect(
      await inactive.evaluateAll((panes) =>
        panes.every((pane) => pane.getBoundingClientRect().height === 0),
      ),
    ).toBe(true)
    await tabs.getByRole("tab", { name: label, exact: true }).click()
    const visible = tabs.locator('[role="tabpanel"]:not([hidden])')
    await expect(visible).toBeVisible()
    await expect(inactive.first()).toHaveCSS("padding", "0px")
  }
  const promptPanel = prompt.locator('[role="tabpanel"]:not([hidden])')
  await expect(promptPanel).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
  await expect(promptPanel.locator("[data-docs-code-frame]")).toHaveCSS("margin-block-start", "0px")
})

test("the Code Block copies exact source and preserves collapsed and selected state", async ({
  context,
  page,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base })
  await page.goto(base + codeBlock)
  const demo = page.locator("[data-docs-example] .framework-demo")
  const caption = demo.locator("figcaption")
  await expect(caption).toContainText("retention.ts")
  await expect(caption).toHaveCSS("border-width", "0px")
  await expect(caption).toHaveCSS("border-radius", "0px")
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

test("plain headless article controls use the Islands surface without changing the other preset", async ({
  page,
}) => {
  await page.goto(base + components + "references/api-reference/")
  const field = page.locator("#main .prose").first()
  await field.evaluate((prose) => {
    // Exercise the author-facing slot contract independently of specialized demos.
    const controls = document.createElement("div")
    controls.id = "islands-article-control-fixture"
    for (const slot of [
      "button",
      "menu-trigger",
      "popover-trigger",
      "tooltip-trigger",
      "select-trigger",
    ]) {
      const button = document.createElement("button")
      button.type = "button"
      button.dataset.slot = slot
      button.textContent = slot
      controls.append(button)
    }
    const input = document.createElement("input")
    input.dataset.slot = "field-control"
    controls.append(input)
    prose.prepend(controls)
  })
  const fixture = page.locator("#islands-article-control-fixture")
  for (const button of await fixture.getByRole("button").all()) {
    await expect(button).toHaveCSS("border-radius", "10px")
    await expect(button).toHaveCSS("box-shadow", "none")
  }
  const input = fixture.getByRole("textbox")
  await expect(input).toHaveCSS("border-radius", "8px")
  await expect(input).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)")
  await input.fill("Request label")
  await expect(input).toHaveValue("Request label")

  await page.locator("html").evaluate((root) => root.setAttribute("data-docs-preset", "uisdk"))
  await expect(fixture.getByRole("button", { name: "menu-trigger", exact: true })).toHaveCSS(
    "border-radius",
    "0px",
  )
  await expect(input).toHaveCSS("border-radius", "0px")
})

test("unadorned Islands portal menus use rounded options without changing the alternate preset", async ({
  page,
}) => {
  await page.goto(base + "/framework/hosts/")
  await page.evaluate(() => {
    for (const kind of ["menu", "select"]) {
      const popup = document.createElement("div")
      popup.id = "portal-fixture-" + kind
      popup.dataset.slot = kind + "-content"
      for (const [text, state] of [
        ["Overview", "selected"],
        ["Reference", "highlighted"],
        ["Unavailable", "disabled"],
      ]) {
        const option = document.createElement("div")
        option.dataset.slot = kind + "-item"
        option.textContent = text!
        if (state === "selected") {
          if (kind === "select") option.setAttribute("aria-selected", "true")
        } else if (state) option.dataset[state] = ""
        popup.append(option)
      }
      document.body.append(popup)
    }
    for (const kind of ["popover", "tooltip"]) {
      const popup = document.createElement("div")
      popup.id = "portal-fixture-" + kind
      popup.dataset.slot = kind + "-content"
      popup.textContent = kind
      document.body.append(popup)
    }
  })
  for (const kind of ["popover", "tooltip"]) {
    await expect(page.locator("#portal-fixture-" + kind)).toHaveCSS("border-radius", "10px")
  }
  for (const kind of ["menu", "select"]) {
    const popup = page.locator("#portal-fixture-" + kind)
    const option = popup.getByText("Reference", { exact: true })
    await expect(popup).toHaveCSS("border-radius", "14px")
    await expect(option).toHaveCSS("border-radius", "10px")
    await expect(option).toHaveCSS("box-shadow", "none")
    if (kind === "select")
      await expect(popup.getByText("Unavailable", { exact: true })).toHaveCSS("opacity", "0.5")
    await expect
      .poll(() =>
        option.evaluate(
          (element) =>
            getComputedStyle(element).backgroundColor !==
            getComputedStyle(element.previousElementSibling!).backgroundColor,
        ),
      )
      .toBe(true)
  }
  await page.locator("html").evaluate((root) => root.setAttribute("data-docs-preset", "uisdk"))
  const highlighted = page.locator("#portal-fixture-select [data-highlighted]")
  await expect(highlighted).toHaveCSS("border-radius", "0px")
  await expect(highlighted).not.toHaveCSS("box-shadow", "none")
  await page.locator("html").evaluate((root) => root.setAttribute("data-docs-preset", "default"))
  await expect(highlighted).toHaveCSS("border-radius", "10px")
  await expect(highlighted).toHaveCSS("box-shadow", "none")
})

test("Islands Package Install keeps its rounded surface behind Copy", async ({ context, page }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base })
  for (const [width, scheme, manager] of [
    [1440, "light", "pnpm"],
    [390, "dark", "Bun"],
  ] as const) {
    await page.setViewportSize({ width, height: 850 })
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" })
    await page.goto(base + "/framework/hosts/")
    const group = page.locator(".docs-tabs[data-docs-package-install]").first()
    await expect(group).toHaveCSS("border-radius", "16px")
    await group.getByRole("tab", { name: manager, exact: true }).click()
    const active = group.locator('[role="tabpanel"]:not([hidden]):visible')
    const copyFloat = active.locator(".code-copy-float")
    await expect(copyFloat).toHaveCSS("background-image", "none")
    await copyFloat.getByRole("button", { name: "Copy", exact: true }).click()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      manager === "pnpm" ? "pnpm add @docs-sdk-dev/solid" : "bun add @docs-sdk-dev/solid",
    )
  }
})

test("the installation Copy icon holds its hover pose after feedback clears", async ({
  context,
  page,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base })
  await page.setViewportSize({ width: 1440, height: 850 })
  await page.goto(
    base + components + "content/table/?" + hostQuery("solid") + "#interactive-preview",
  )
  // The live example replaces the static installation controls. Wait for that layout before
  // holding the pointer over Copy, otherwise startup can move the button under the pointer.
  const table = page.locator('[data-docs-example-name="framework-table"]')
  await expect(table.locator("[data-docs-example-variant-context]")).toHaveAttribute(
    "data-docs-example-variant-context",
    JSON.stringify(hostContext("solid")),
  )
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  const copy = page.locator("[data-docs-example-installation] .copy-icon:visible")
  const front = copy.locator(".copy-glyph-idle .copy-glyph-front")
  const check = copy.locator(".copy-glyph-confirm")

  await copy.hover()
  await expect(copy).toHaveAttribute("data-copy-hover", "")
  await expect(front).toHaveCSS("transform", "matrix(1, 0, 0, 1, 1, 1)")
  await copy.click()
  await expect(copy).toHaveAttribute("data-copy-status", "copied")
  await expect(check).toHaveCSS("opacity", "1")
  await expect(check).toHaveCSS("filter", "blur(0px)")
  await expect(copy).not.toHaveAttribute("data-copy-status", "copied")
  await expect(front).toHaveCSS("transform", "matrix(1, 0, 0, 1, 1, 1)")
  await page.mouse.move(1, 1)
  await expect(copy).not.toHaveAttribute("data-copy-hover", "")
  await expect(front).toHaveCSS("transform", "none")
})

test("React and Next.js previews use the React example with manual keyboard activation", async ({
  context,
  page,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base })
  const exampleModules = new Set<string>()
  page.on("request", (request) => {
    const file = new URL(request.url()).pathname.split("/").at(-1)
    if (file && /^(?:framework-tabs\.(?:solid|react)|_virtual_docs-react-islands)-/.test(file))
      exampleModules.add(file)
  })
  const route = components + "disclosure/tabs/"
  await page.goto(base + route + "?pm=bun")
  const demo = page.locator("[data-docs-example] .framework-demo")
  const reader = demo.getByRole("tab", { name: "Reader" })
  const author = demo.getByRole("tab", { name: "Author" })
  const selector = page.getByRole("combobox", { name: "Framework", exact: true })
  const select = async (framework: string) => {
    const control =
      framework === "Next.js"
        ? page.getByRole("combobox", { name: "Integration", exact: true })
        : selector
    await control.click()
    await page.getByRole("option", { name: framework, exact: true }).click()
  }
  await expect(reader).toBeVisible()
  expect([...exampleModules].some((file) => file.startsWith("framework-tabs.solid-"))).toBe(true)
  expect([...exampleModules].some((file) => file.startsWith("framework-tabs.react-"))).toBe(false)
  expect([...exampleModules].some((file) => file.startsWith("_virtual_docs-react-islands-"))).toBe(
    false,
  )

  await select("React")
  await expect(page).toHaveURL(/ctx\.framework=react/)
  await expect(reader).toBeVisible()
  expect([...exampleModules].some((file) => file.startsWith("framework-tabs.react-"))).toBe(true)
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
  await expect(frame.getByText("framework-tabs.react.tsx", { exact: true })).toBeVisible()
  const copiedSource = async (file: string) => {
    const panel = frame.getByRole("tabpanel", { name: "Code", exact: true })
    const source = panel.locator("pre[data-docs-example-source] code")
    const bytes = await readFile("apps/web/content/examples/" + file, "utf8")
    await expect(source).toBeVisible()
    expect(await source.textContent()).toBe(bytes)
    await frame.getByRole("button", { name: "Copy", exact: true }).click()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(bytes)
  }
  await copiedSource("framework-tabs.react.tsx")
  const installation = page.locator("[data-docs-example-installation]")
  await expect(installation.getByRole("heading", { name: "Setup" })).toBeVisible()
  await expect(installation.getByText(/^bun add react @docs-sdk-dev\/react$/)).toBeVisible()
  await frame.getByRole("tab", { name: "Preview", exact: true }).click()
  await expect(author).toHaveAttribute("aria-selected", "true")

  await select("Next.js")
  await expect(page).toHaveURL(/ctx\.integration=next/)
  await expect(reader).toHaveAttribute("aria-selected", "true")
  await author.click()
  await expect(demo.getByText("Selected tab author")).toBeVisible()
  await frame.getByRole("tab", { name: "Code", exact: true }).click()
  await expect(frame.getByText("framework-tabs.react.tsx", { exact: true })).toBeVisible()

  await select("SolidJS")
  await expect(frame.getByText("framework-tabs.solid.tsx", { exact: true })).toBeVisible()
  await copiedSource("framework-tabs.solid.tsx")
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
    await expect(frame.getByText("framework-tabs.solid.tsx", { exact: true })).toBeVisible()

    await select("React")
    await expect(usage).toContainText("@docs-sdk-dev/react/content/client")
    await expect(code).toHaveAttribute("aria-selected", "true")
    await expect(frame.getByText("framework-tabs.react.tsx", { exact: true })).toBeVisible()
    await expect(panel.locator("pre[data-docs-example-source]")).toContainText(
      "@docs-sdk-dev/react/content/client",
    )

    await select("SolidJS")
    await expect(usage).toContainText("@docs-sdk-dev/solid/content/choices")
    await expect(code).toHaveAttribute("aria-selected", "true")
    await expect(frame.getByText("framework-tabs.solid.tsx", { exact: true })).toBeVisible()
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
  const solidModule = await pause(/\/assets\/framework-tabs\.solid-[^/]+\.js$/)
  const reactPage = await pause(/\/__docs-context\/[^/]+\.html$/)
  const reactModule = await pause(/\/assets\/framework-tabs\.react-[^/]+\.js$/)
  const solidPage = await pause(/\/disclosure\/tabs\/\?ctx\.framework=solid$/)
  const frame = page.locator("[data-docs-example-frame]")
  const snapshot = frame.locator("[data-docs-example-prerender]")
  const live = frame.locator("[data-docs-example] .framework-demo").getByRole("tab", {
    name: "Reader",
    exact: true,
  })
  const loading = frame.locator("[data-docs-example-loading]")
  const framework = page.getByRole("combobox", { name: "Framework", exact: true })
  const frameworkValue = framework.locator('[data-slot="select-value"]')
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
    await expect(frameworkValue).toHaveText("SolidJS")
    await expect(usage).toContainText("@docs-sdk-dev/solid/content/choices")
    await expect(live).toBeVisible()
    expect(page.url()).toBe(route)
    reactPage.release()
    await reactModule.pending
    await expect(frameworkValue).toHaveText("React")
    await expect(usage).toContainText("@docs-sdk-dev/react/content/client")
    await expect(snapshot).toBeVisible()
    await expect(snapshot).toHaveAttribute("inert", "")
    await expect(snapshot).toContainText("Browse the published guide.")
    await expect(frame.locator("[data-docs-example-fallback]")).toHaveCount(0)
    await expect(
      page.getByText(/Reader and Author select different documentation instructions/),
    ).toHaveCount(0)
    await expect(loading).toBeHidden()
    reactModule.release()
    await expect(live).toBeVisible()
    await expect(snapshot).toBeHidden()

    await select("SolidJS")
    await solidPage.pending
    await expect(frameworkValue).toHaveText("React")
    await expect(usage).toContainText("@docs-sdk-dev/react/content/client")
    await expect(live).toBeVisible()
    solidPage.release()
    await expect(frameworkValue).toHaveText("SolidJS")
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
  const pattern = /\/assets\/framework-tabs\.react-[^/]+\.js$/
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

test("component catalog and the real preview are visible without JavaScript", async ({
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
    await expect(page.locator("[data-docs-example-prerender]")).toBeVisible()
    await expect(page.getByText(/The retention\.ts example displays three lines/)).toHaveCount(0)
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

test("the published pinned Reader recipes run verbatim with only Reader installed", async () => {
  const project = await mkdtemp(join(tmpdir(), "docs-published-reader-"))
  const publication = resolve(output)
  const pin = createHash("sha256")
    .update(await readFile(join(publication, "artifacts.json")))
    .digest("hex")
  try {
    const dependencies = join(project, "node_modules/@docs-sdk-dev")
    await mkdir(dependencies, { recursive: true })
    await symlink(resolve("packages/reader"), join(dependencies, "reader"), "dir")
    const run = promisify(execFile)
    await expect(
      run(
        process.execPath,
        ["--input-type=module", "--eval", 'import.meta.resolve("@docs-sdk-dev/cli")'],
        { cwd: project },
      ),
    ).rejects.toThrow(/ERR_MODULE_NOT_FOUND/)
    const tsx = ["--import", import.meta.resolve("tsx")]
    for (const prefix of ["", "zh-CN/"]) {
      const markdown = await readFile(
        join(publication, "content", prefix, "sdk/reader/index.md"),
        "utf8",
      )
      const code = [...markdown.matchAll(/^```ts twoslash\n([\s\S]*?)^```$/gm)].map(
        (block) => block[1]!,
      )
      expect(code).toHaveLength(2)
      const [installGuide, inspect] = code as [string, string]
      await writeFile(join(project, "read-install.mts"), installGuide)
      await writeFile(join(project, "inspect.mts"), inspect)
      await writeFile(
        join(project, "check.mts"),
        `import { readInstallGuide } from "./read-install.mts"\nconsole.log(await readInstallGuide(process.argv[2], process.argv[3]))\n`,
      )
      const read = await run(process.execPath, [...tsx, "check.mts", publication, pin], {
        cwd: project,
      })
      const body = await readFile(
        join(publication, "content", prefix, "get-started/installation/sections/body.md"),
        "utf8",
      )
      expect(read.stdout).toBe(body + "\n")

      const composed = await run(process.execPath, [...tsx, "inspect.mts", publication, pin], {
        cwd: project,
      })
      const rendered = stripVTControlCharacters(composed.stdout)
      const identityIndex = rendered.indexOf("id: 'identity'")
      const readerIndex = rendered.indexOf("id: 'reader'")
      expect(identityIndex).toBeGreaterThanOrEqual(0)
      expect(readerIndex).toBeGreaterThan(identityIndex)
      expect(rendered).toMatch(
        /^symbol:reference\/reader\/openDocs .*open-docs\.d\.ts \d+ [a-f0-9]{64}$/m,
      )
      await expect(
        run(process.execPath, [...tsx, "check.mts", publication, "0".repeat(64)], { cwd: project }),
      ).rejects.toThrow(/Inventory revision differs/)
    }
  } finally {
    await rm(project, { recursive: true, force: true })
  }
})

test("the official site shows Twoslash types and leaves page actions disabled", async ({
  page,
}) => {
  await page.goto(base + "/site/appearance/")
  await expect(page.locator("[data-docs-page-actions]")).toHaveCount(0)
  const demo = page.locator("pre[data-docs-twoslash]").filter({ hasText: "const config" })
  await expect(demo).toContainText("^ const config: DocsConfig")
  const target = demo.locator('[data-docs-type^="(alias) defineConfig"]').first()
  await expect(target).toHaveCSS("text-decoration-line", "underline")
  await target.scrollIntoViewIfNeeded()
  // Scroll first: the scroll a hover would cause hides the tooltip until the pointer moves again.
  await target.hover()
  const tooltip = page.getByRole("tooltip")
  await expect(tooltip).toContainText("defineConfig")
  const token = tooltip.locator("code span").first()
  await expect(token).toBeVisible()
  await page.emulateMedia({ colorScheme: "light" })
  const light = await token.evaluate((node) => getComputedStyle(node).color)
  await page.emulateMedia({ colorScheme: "dark" })
  await expect(token).not.toHaveCSS("color", light)
  const anchor = (await target.boundingBox())!
  const popover = (await tooltip.boundingBox())!
  const gap =
    popover.y >= anchor.y
      ? (anchor.y + anchor.height + popover.y) / 2
      : (popover.y + popover.height + anchor.y) / 2
  await page.mouse.move(anchor.x + 2, gap)
  await expect(tooltip).toBeVisible()
  await token.dblclick()
  await expect.poll(() => page.evaluate(() => getSelection()?.toString().length)).toBeGreaterThan(0)
  await expect(tooltip).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(tooltip).toBeHidden()
  await page.goto(base + "/zh-CN/site/appearance/")
  await expect(page.locator("[data-docs-page-actions]")).toHaveCount(0)
})

type DemoCheck = (demo: Locator, frame: Locator, page: Page, framework: string) => Promise<void>

async function expectIslandsControl(control: Locator) {
  await expect(control).toHaveCSS("border-radius", "10px")
  await expect(control).toHaveCSS("box-shadow", "none")
  await expect(control).toHaveCSS("border-top-width", "0px")
}

async function expectMovingTabs(tab: Locator) {
  await expectIslandsControl(tab)
  await expect(tab).toHaveCSS("font-weight", "450")
  await expect(tab).toHaveAttribute("aria-selected", "true")
  const indicator = tab
    .locator("xpath=ancestor::*[@role='tablist'][1]")
    .locator(':scope > [data-slot="tabs-indicator"][data-visible]')
  await expect(indicator).toHaveCSS("border-radius", "10px")
  await expect(indicator).toHaveCSS("transition-duration", "0.22s, 0.22s, 0.22s")
  await expect(indicator).toHaveCSS("background-color", /color\(srgb|rgba?\(/)
  await expect(tab).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
}

async function expectTabsHover(tab: Locator, page: Page) {
  await page.mouse.move(4, 4)
  await expect(tab).toHaveAttribute("aria-selected", "false")
  const list = tab.locator("xpath=ancestor::*[@role='tablist'][1]")
  const selected = list.getByRole("tab", { selected: true })
  const indicator = list.locator(':scope > [data-slot="tabs-indicator"][data-visible]')
  const hover = list.locator(":scope > .islands-hover-indicator[data-visible]")
  await selected.hover()
  await expect(hover).toHaveCount(1)
  await expect(hover).toHaveCSS("opacity", "0")
  const origin = (await hover.boundingBox())!.x
  const target = (await tab.boundingBox())!.x
  const motion = await list.evaluateHandle((element) => {
    const tabs = [
      ...element.querySelectorAll(':scope > [role="tab"], :scope > [data-slot="tabs-indicator"]'),
    ]
    const marker = element.querySelector(":scope > .islands-hover-indicator")!
    const bounds = (node: Element) => {
      const { x, y, width, height } = node.getBoundingClientRect()
      return [x, y, width, height]
    }
    const initial = tabs.map(bounds)
    const markerInitial = bounds(marker)
    const positions: number[] = []
    let drift = 0
    let verticalDrift = 0
    let exit: number[] | undefined
    let fadeDrift = 0
    let fadeFrames = 0
    let frame = 0
    element.addEventListener(
      "pointerleave",
      () => {
        exit = bounds(marker)
      },
      { once: true },
    )
    function sample() {
      tabs.forEach((tab, index) => {
        bounds(tab).forEach((value, axis) => {
          drift = Math.max(drift, Math.abs(value - initial[index]![axis]!))
        })
      })
      const [x, y, , height] = bounds(marker)
      positions.push(x!)
      verticalDrift = Math.max(
        verticalDrift,
        Math.abs(y! - markerInitial[1]!),
        Math.abs(height! - markerInitial[3]!),
      )
      if (
        exit &&
        !marker.hasAttribute("data-visible") &&
        Number(getComputedStyle(marker).opacity) > 0.01
      ) {
        fadeFrames++
        bounds(marker).forEach((value, axis) => {
          fadeDrift = Math.max(fadeDrift, Math.abs(value - exit![axis]!))
        })
      }
      frame = requestAnimationFrame(sample)
    }
    frame = requestAnimationFrame(sample)
    return () => {
      cancelAnimationFrame(frame)
      return { drift, verticalDrift, positions, exit, fadeDrift, fadeFrames }
    }
  })
  await tab.hover()
  await expect(hover).toHaveCSS("opacity", "1")
  await expect
    .poll(async () => Math.abs((await hover.boundingBox())!.x - target))
    .toBeLessThanOrEqual(1)
  await expect(tab).toHaveAttribute("aria-selected", "false")
  await expect(selected).toHaveAttribute("aria-selected", "true")
  expect(Math.abs((await indicator.boundingBox())!.x - origin)).toBeLessThanOrEqual(1)
  await selected.hover()
  await expect
    .poll(async () => Math.abs((await hover.boundingBox())!.x - origin))
    .toBeLessThanOrEqual(0.5)
  const trigger = (await tab.boundingBox())!
  await page.mouse.move(trigger.x + trigger.width / 2, trigger.y + trigger.height / 2)
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  )
  await page.mouse.move(4, 4)
  await expect(hover).toHaveCount(0)
  await expect(list.locator(":scope > .islands-hover-indicator")).toHaveCSS("opacity", "0")
  const { drift, verticalDrift, positions, exit, fadeDrift, fadeFrames } = await motion.evaluate(
    (stop) => stop(),
  )
  const low = Math.min(origin, target)
  const high = Math.max(origin, target)
  expect(positions.some((x) => x > low + 1 && x < high - 1)).toBe(true)
  expect(exit?.[0]).toBeGreaterThan(low + 1)
  expect(exit?.[0]).toBeLessThan(high - 1)
  expect(fadeFrames).toBeGreaterThan(0)
  expect(fadeDrift).toBeLessThanOrEqual(0.5)
  expect(drift).toBeLessThanOrEqual(0.5)
  expect(verticalDrift).toBeLessThanOrEqual(0.5)
  await motion.dispose()
  await expect(selected).toHaveAttribute("aria-selected", "true")
}

const demoChecks: Record<string, DemoCheck> = {
  "framework-code-block": async (demo) => {
    await demo.getByRole("button", { name: "Show line 3" }).click()
    await expect(demo.locator('[data-line="3"]')).toHaveAttribute("data-selected", "")
    const disclosure = demo.getByRole("button", { name: "Toggle code visibility" })
    await disclosure.click()
    await expect(disclosure).toHaveAttribute("aria-expanded", "false")
    await expect(demo.locator('[data-line="3"]')).toBeHidden()
  },
  "framework-code-group": async (demo, _frame, page) => {
    const build = demo.getByRole("tab", { name: "Build" })
    await expectTabsHover(build, page)
    await build.click()
    await expectMovingTabs(build)
    const panel = demo.getByRole("tabpanel", { name: "Build", exact: true })
    await expect(panel).toContainText("bun run docs build")
    await expect(panel).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
  },
  "framework-copy": async (demo, _frame, page) => {
    const copy = demo.getByRole("button", { name: "Copy documentation URL" })
    await expect(copy).toHaveCSS("box-shadow", "none")
    await expect(copy).not.toHaveCSS("border-top-left-radius", "0px")
    await copy.click()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("https://docs-sdk.dev/")
  },
  "framework-package-install": async (demo, frame, page) => {
    await page.emulateMedia({ reducedMotion: "no-preference" })
    const group = demo.locator("[data-docs-package-install]")
    await expect(group).toHaveCSS("border-top-left-radius", "16px")
    await expect(group.getByRole("tab")).toHaveText(["npm", "pnpm", "Yarn", "Bun"])
    await expectTabsHover(group.getByRole("tab", { name: "pnpm", exact: true }), page)
    await expect(group.locator("[data-docs-install-motion-word]")).toHaveCount(12)
    await expect(
      page.locator(
        "[data-docs-package-install]:not([data-docs-example-frame] *, [data-docs-example-installation] *)",
      ),
    ).toHaveCount(0)
    await expect(group.getByRole("tabpanel")).toHaveCSS("border-top-width", "0px")
    const departures = await page.evaluateHandle(() => {
      const animate = Element.prototype.animate
      const words: string[] = []
      Element.prototype.animate = function (this: Element, ...args) {
        const frames = args[0]
        if (
          this.parentElement?.matches("[data-docs-token-motion-layer]") &&
          Array.isArray(frames) &&
          frames[0]?.opacity === 0.9
        )
          words.push(this.textContent ?? "")
        return animate.apply(this, args)
      }
      return words
    })
    await group.getByRole("tab", { name: "npm", exact: true }).press("ArrowRight")
    await page.keyboard.press("Enter")
    await expect(group.getByRole("tab", { name: "pnpm", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    await expect.poll(() => departures.jsonValue()).toEqual(["npm", "install"])
    const bun = group.getByRole("tab", { name: "Bun" })
    await bun.click()
    await expect.poll(() => departures.jsonValue()).toEqual(["npm", "install", "pnpm"])
    await departures.dispose()
    await expectMovingTabs(bun)
    const copy = group.getByRole("button", { name: "Copy Bun command" })
    await expect(copy).toHaveClass(/copy-icon/)
    await expect(copy).toHaveCSS("top", "5px")
    await copy.click()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "bun add @docs-sdk-dev/core",
    )
    const source = frame
      .locator(".playground-views")
      .getByRole("tab", { name: "Code", exact: true })
    await source.click()
    await expectMovingTabs(source)
    const installation = page.locator(
      "[data-docs-example-installation] [data-docs-package-install]",
    )
    await installation.scrollIntoViewIfNeeded()
    await expectTabsHover(installation.getByRole("tab", { name: "Bun", exact: true }), page)
    const command = installation.locator("[data-selected][role='tabpanel'] code")
    await expect(
      command.locator("[data-docs-install-motion-word]").filter({ hasText: /^npm$/ }),
    ).toHaveCount(1)
    const position = await installation.boundingBox()
    const lower = await page.evaluateHandle(() => {
      const animate = Element.prototype.animate
      const moved: string[] = []
      Element.prototype.animate = function (this: Element, ...args) {
        const frames = args[0]
        if (
          this.parentElement?.matches("[data-docs-token-motion-layer]") &&
          Array.isArray(frames) &&
          frames.at(-1)?.opacity === undefined
        )
          moved.push(this.textContent ?? "")
        return animate.apply(this, args)
      }
      return moved
    })
    await installation.getByRole("tab", { name: "Bun", exact: true }).click()
    await expect(command).toContainText("bun add")
    await expect
      .poll(() => lower.jsonValue())
      .toEqual(expect.arrayContaining([expect.stringMatching(/^@docs-sdk-dev\//)]))
    const next = await installation.boundingBox()
    expect(next?.height).toBeCloseTo(position!.height, 0)
    expect(next?.y).toBeCloseTo(position!.y, 0)
    await lower.dispose()
  },
  "framework-file-list": async (demo) => {
    await expect(demo.getByText("index.mdx")).toBeVisible()
    await demo.getByText("guides", { exact: true }).press("Enter")
    await expect(demo.getByText("install.mdx")).toBeVisible()
    await demo.getByText("content", { exact: true }).click()
    await expect(demo.getByText("install.mdx")).toBeHidden()
    await expect(demo.getByText("docs.config.ts")).toBeVisible()
  },
  "framework-media": async (demo) => {
    const image = demo.getByRole("img", { name: "Docs SDK app icon" })
    await expect(image).toBeVisible()
    await expect(image).toHaveJSProperty("naturalWidth", 48)
    await expect(demo.locator("figcaption")).toHaveText("The Docs SDK app icon.")
  },
  "framework-steps": async (demo, frame) => {
    await frame.getByRole("button", { name: "Props", exact: true }).click()
    await frame.getByRole("spinbutton", { name: "start", exact: true }).fill("4")
    await expect(demo.getByRole("list")).toHaveAttribute("start", "4")
  },
  "framework-table": async (demo) => {
    await expect(
      demo
        .getByRole("table", { name: "Publication files" })
        .getByRole("columnheader", { name: "Use" }),
    ).toHaveAttribute("scope", "col")
  },
  "framework-type-table": async (demo) => {
    await expect(
      demo
        .getByRole("table", { name: "Example request options" })
        .getByRole("rowheader", { name: "signal" }),
    ).toHaveAttribute("scope", "row")
    await expect(demo.getByRole("cell", { name: "AbortSignal" })).toBeVisible()
    await expect(demo.getByRole("cell", { name: "Cancels a pending request." })).toBeVisible()
  },
  "framework-accordion": async (demo) => {
    const publish = demo.getByRole("button", { name: "Publish", exact: true })
    await publish.click()
    await expect(demo.getByRole("button", { name: "Capture", exact: true })).toHaveAttribute(
      "aria-expanded",
      "true",
    )
    await expect(demo.getByRole("button", { name: "Publish", exact: true })).toHaveAttribute(
      "aria-expanded",
      "true",
    )
  },
  "framework-file-tree": async (demo) => {
    await demo.getByRole("button", { name: "Reveal guide.mdx" }).click()
    const file = demo.getByRole("treeitem", { name: "guide.mdx" })
    await file.press("Enter")
    await expect(demo.getByText("Opened file guide.mdx")).toBeVisible()
  },
  "framework-media-zoom": async (demo, _frame, page) => {
    const trigger = demo.getByRole("button", { name: "Enlarge image: Docs SDK cover" })
    await trigger.press("Enter")
    const dialog = page.getByRole("dialog", { name: "Docs SDK cover" })
    await expect(dialog).toBeVisible()
    const image = dialog.getByRole("img", { name: "Docs SDK cover" })
    await expect(image).toBeVisible()
    await expect(trigger.locator("img")).toHaveAttribute("data-docs-zoom-source", "")
    await page.keyboard.press("+")
    await expect(image).toHaveAttribute("data-zoomed", "")
    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
    await expect(trigger.locator("img")).not.toHaveAttribute("data-docs-zoom-source", "")
    await expect(trigger).toBeFocused()
  },
  "framework-tabs": async (demo, _frame, page) => {
    const reader = demo.getByRole("tab", { name: "Reader" })
    const author = demo.getByRole("tab", { name: "Author" })
    await expectTabsHover(author, page)
    await reader.press("ArrowRight")
    await expect(reader).toHaveAttribute("aria-selected", "true")
    await author.press("Enter")
    await expectMovingTabs(author)
    const panel = demo.getByRole("tabpanel", { name: "Author", exact: true })
    await expect(panel).toContainText("Edit a source page")
    await expect(panel).toHaveCSS("border-radius", "8px")
    await expect(panel).toHaveCSS("border-top-width", "0px")
  },
  "framework-segmented-control": async (demo) => {
    const root = demo.locator("[data-docs-segmented-control]")
    const pnpm = demo.getByRole("radio", { name: "pnpm", exact: true })
    await expect(root).toHaveAttribute("role", "radiogroup")
    await expect(root).toHaveCSS("padding-top", "3px")
    await pnpm.click()
    await expect(pnpm).toHaveAttribute("aria-checked", "true")
    await pnpm.press("ArrowRight")
    const bun = demo.getByRole("radio", { name: "Bun", exact: true })
    await expect(bun).toHaveAttribute("aria-checked", "true")
    await expect(bun).toBeFocused()
    await expect(demo.locator("output")).toHaveText("Selected manager bun")
    await expect(root.locator('[data-slot="segmented-control-indicator"]')).toHaveAttribute(
      "data-visible",
      "",
    )
  },
  "framework-agent-actions": async (demo) => {
    const allowed = demo.getByRole("button", { name: "Open allowed target" })
    await expectIslandsControl(allowed)
    await allowed.click()
    await expect(demo.getByText("Resolved " + codeBlock)).toBeVisible()
    await demo.getByRole("button", { name: "Open unlisted target" }).click()
    await expect(demo.getByText("Denied " + components + "disclosure/tabs/")).toBeVisible()
  },
  "framework-document": async (demo) => {
    await expect(demo.getByRole("heading", { name: "Compose content primitives" })).toBeVisible()
    await expect(demo.getByText(/Use published content for the document body/)).toBeVisible()
  },
  "framework-search": async (demo) => {
    const query = demo.getByRole("combobox", { name: "Search the current publication" })
    await expect(query).toHaveCSS("border-top-left-radius", "7px")
    await query.fill("code block")
    await expect(demo.getByRole("option").first()).toBeVisible()
    await query.press("ArrowDown")
    await expect(demo.locator('[data-slot="command-item"][data-highlighted]')).toHaveCSS(
      "border-top-left-radius",
      "7px",
    )
  },
  "framework-playground": async (demo, frame) => {
    await frame.getByRole("button", { name: "Props", exact: true }).click()
    await frame.getByRole("textbox", { name: "label", exact: true }).fill("Open handbook")
    await expect(demo.getByRole("link", { name: "Open handbook" })).toHaveAttribute(
      "href",
      "/framework/hosts/",
    )
    await frame.getByRole("button", { name: "Reset props", exact: true }).click()
    await expect(demo.getByRole("link", { name: "Read the guide" })).toBeVisible()
  },
  "framework-variant-playground": async (demo, frame) => {
    await frame.getByRole("button", { name: "Props", exact: true }).click()
    await frame.getByRole("textbox", { name: "label", exact: true }).fill("Open hosts")
    await expect(demo.getByRole("link", { name: "Open hosts" })).toHaveAttribute(
      "href",
      "/framework/hosts/",
    )
  },
  "framework-dimension-picker": async (demo, _frame, page) => {
    const picker = demo.getByRole("combobox", { name: "Example framework" })
    await expectIslandsControl(picker)
    const current = (await picker.innerText()).trim()
    const next = current === "Solid" ? "React" : "Solid"
    await picker.press("ArrowDown")
    const selected = page.getByRole("option", { name: current, exact: true })
    const other = page.getByRole("option", { name: next, exact: true })
    await expect(selected).toHaveAttribute("aria-selected", "true")
    await expect(other).toHaveCSS("border-radius", "10px")
    await expect(other).toHaveCSS("box-shadow", "none")
    await other.click()
    await expect(picker).toBeFocused()
    await expect(demo.getByText("Framework " + next.toLowerCase())).toBeVisible()
  },
  "framework-document-navigation": async (demo) => {
    const breadcrumb = demo.getByRole("navigation", { name: "Reference breadcrumb" })
    await expect(breadcrumb.getByRole("link", { name: "Code Block" })).toHaveAttribute(
      "aria-current",
      "page",
    )
    const adjacent = demo.getByRole("navigation", { name: "Adjacent component" })
    await expect(breadcrumb.locator("ol")).toHaveCSS("display", "flex")
    await expect(adjacent).toHaveCSS("gap", "0px")
    const next = adjacent.getByRole("link", { name: /Tabs/ })
    await expect(next).toHaveAttribute("rel", "next")
    await next.hover()
    await expect(next).toHaveCSS("text-decoration-line", "none")
  },
  "framework-outline": async (demo, _frame, page) => {
    const outline = demo.getByRole("navigation", { name: "Example outline" })
    const section = outline.getByRole("link", { name: "Publication manifest" })
    await expect(section).toHaveCSS("border-top-left-radius", "10px")
    await section.press("Enter")
    await expect(page).toHaveURL(/#reference-outline-target$/)
  },
  "framework-navigation-tree": async (demo) => {
    const branch = demo.getByRole("treeitem", { name: "Framework", exact: true })
    await branch.press("ArrowLeft")
    await expect(branch).toHaveAttribute("aria-expanded", "false")
    await branch.press("ArrowRight")
    await expect(branch).toHaveAttribute("aria-expanded", "true")
  },
  "framework-appearance": async (demo, _frame, page) => {
    await expect(demo.getByText("Preference system")).toBeVisible()
    const dark = demo.getByRole("button", { name: "Dark", exact: true })
    await expect(dark).toHaveCSS("border-top-left-radius", "8px")
    await dark.click()
    await expect(dark).toHaveAttribute("aria-pressed", "true")
    await expect(demo.getByText("Preference dark")).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem("docs-sdk:appearance"))).toBe("dark")
  },
  "framework-feedback": async (demo) => {
    await expect(demo.getByRole("button", { name: "Report another page" })).toBeDisabled()
    await demo.getByRole("checkbox", { name: "Reject writes" }).press("Space")
    const submit = demo.getByRole("button", { name: "Helpful", exact: true })
    await expect(submit).toHaveCSS("border-top-left-radius", "10px")
    await submit.click()
    await expect(demo.getByText("Status error")).toBeVisible()
    await demo.getByRole("checkbox", { name: "Reject writes" }).press("Space")
    const retry = demo.getByRole("button", { name: "Retry" })
    await retry.press("Enter")
    await expect(demo.getByText("Status sent")).toBeVisible()
    await expect(submit).toBeDisabled()
    await expect(retry).toBeHidden()
    await expect(submit).toBeFocused()
    await expect(demo.getByLabel("Feedback event trace")).toHaveText(
      "idle → pending → error → pending → sent",
    )
  },
  "framework-reading-preference": async (demo) => {
    const trigger = demo.getByRole("combobox", { name: "Reading mode" })
    await expectIslandsControl(trigger)
    const chevron = () =>
      trigger.evaluate((element) => {
        const indicator = getComputedStyle(element, "::after")
        return [indicator.borderRightWidth, indicator.rotate]
      })
    expect(await chevron()).toEqual(["0px", "none"])
    await trigger.press("ArrowDown")
    await expect.poll(chevron).toEqual(["0px", "180deg"])
    const detailed = demo.getByRole("option", { name: "detailed" })
    await expect(detailed).toBeVisible()
    await expect(detailed).toHaveCSS("border-radius", "10px")
    await expect(detailed).toHaveCSS("box-shadow", "none")
    await detailed.click()
    await expect(trigger).toBeFocused()
    await expect(demo.getByText(/Publish the verified manifest/)).toBeVisible()
  },
  "framework-reading-density": async (demo, frame, _page, framework) => {
    const select = demo.getByRole("combobox", { name: "Reading density" })
    await expect(select).toHaveText("comfortable")
    await expectIslandsControl(select)
    await select.click()
    await expect(demo.getByRole("option", { name: "wide" })).toBeDisabled()
    await demo.getByRole("option", { name: "compact" }).click()
    await expect(demo.getByText("Density compact")).toBeVisible()
    await frame.getByRole("tab", { name: "Code", exact: true }).click()
    const source = frame.getByRole("tabpanel", { name: "Code", exact: true }).locator("pre").first()
    const runtime = framework === "solid" ? "solid" : "react"
    await expect(
      frame.getByText(`framework-reading-density.${runtime}.tsx`, { exact: true }),
    ).toBeVisible()
    await expect(source).toContainText("<Reading.Preference")
    await expect(source).toContainText(`@docs-sdk-dev/${runtime}/reading`)
  },
  "framework-reading-progress": async (demo) => {
    await demo.getByRole("region", { name: "Example scroll area" }).evaluate((element) => {
      element.scrollTop = element.scrollHeight
    })
    await expect(demo.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100")
    const track = demo.locator('[data-slot="progress-track"]')
    await expect(track).toHaveCSS("block-size", "6px")
    await expect(track).toHaveCSS("padding-top", "0px")
  },
  "framework-api-reference": async (demo) => {
    await expect(demo.getByRole("heading", { name: "GET /manifest.json" })).toBeVisible()
    const accept = demo.getByRole("textbox", { name: "Accept" })
    await expect(accept).toHaveValue("application/json")
    await expect(accept).toHaveCSS("border-radius", "8px")
    await expect(accept).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)")
  },
  "framework-api-request": async (demo) => {
    const request = demo.getByRole("button", { name: "Read manifest" })
    await expectIslandsControl(request)
    await request.click()
    await expect(demo.locator("output")).toContainText("200")
    await expect(demo.locator("pre")).toContainText("schemaVersion")
  },
  "framework-reference-preview": async (demo, _frame, page) => {
    const trigger = demo.getByRole("button", { name: "Preview Code Block" })
    await expectIslandsControl(trigger)
    await trigger.click()
    const dismiss = page.getByRole("button", { name: "Close preview" })
    await expect(dismiss).toBeVisible()
    await expectIslandsControl(dismiss)
    await expect(page.locator("[data-docs-reference-preview]:visible")).toHaveCSS(
      "border-radius",
      "22px",
    )
    await expect(dismiss.locator("..").locator("p")).not.toContainText(
      /Loading excerpt|No excerpt|unavailable/,
    )
    await dismiss.click()
    await expect(dismiss).toBeHidden()
    await expect(trigger).toBeFocused()
  },
  "framework-search-trace": async (demo) => {
    await demo.getByRole("textbox", { name: "Search the current publication" }).fill("code block")
    const trace = demo.getByLabel("Search event trace")
    await expect(trace).toHaveText("idle → loading → ready")
    await demo.getByRole("button", { name: "Select first result" }).click()
    await expect(
      demo.locator("dt").filter({ hasText: "Selected route" }).locator("+ dd"),
    ).toHaveText(/^\/[^ ]+/)
    await expect(demo.locator("dt").filter({ hasText: "History" }).locator("+ dd")).toHaveText(
      "code block",
    )
    await demo.getByRole("button", { name: "Clear", exact: true }).click()
    await expect(trace).toHaveText("idle → loading → ready → idle")
  },
}

const liveGuideCases = [
  ...matrix.uiComponents.filter(({ example }) => example && example in demoChecks),
  {
    guide: "/framework/behaviors/search/",
    example: "framework-search-trace",
  },
]

test("every registered native example has a published guide and preview check", () => {
  const checked = new Set([
    ...staticPreviews.keys(),
    ...liveGuideCases.map(({ example }) => example),
  ])
  expect([...checked].sort()).toEqual(frameworkExamples.map(({ example }) => example.id).sort())
})

const nativeExamples = new Map(
  frameworkExamples.map(({ example }) => [example.id, example.variants ?? []]),
)

function moduleFields(variant: ExampleVariant) {
  const { source, export: name, framework, files, controls, preload, serverPreview } = variant
  return { source, name, framework, files, controls, preload, serverPreview }
}

function sharesReactModule(example: string) {
  const variants = nativeExamples.get(example)
  const react = variants?.find(({ context }) => context.integration === "react")
  const next = variants?.find(({ context }) => context.integration === "next")
  return react && next && isDeepStrictEqual(moduleFields(react), moduleFields(next))
}

for (const framework of ["solid", "react"]) {
  test(`${framework} retries a failed reference in the open popover`, async ({ page }) => {
    await page.goto(base + components + "references/reference-preview/?ctx.framework=" + framework)
    const trigger = page
      .locator("[data-docs-example] .framework-demo")
      .getByRole("button", { name: "Preview Code Block" })
    await expect(trigger).toBeVisible()
    await page.route(base + "/manifest.json", (route) => route.abort(), { times: 1 })
    await trigger.click()
    const dialog = page.locator("[data-docs-reference-preview]:visible")
    await expect(dialog).toContainText("Excerpt unavailable")
    await dialog.getByRole("button", { name: "Retry" }).click()
    await expect(dialog.getByRole("status")).not.toContainText(/Loading|unavailable|No excerpt/)
    await expect(dialog.getByRole("button", { name: "Close preview" })).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(trigger).toBeFocused()
  })

  test(`${framework} resumes the embedded reading pane after reload`, async ({ page }) => {
    await page.goto(base + components + "reading/reading-progress/?ctx.framework=" + framework)
    const pane = page.getByRole("region", { name: "Example scroll area" })
    await expect(pane).toBeVisible()
    const offset = await pane.evaluate((el) => {
      const anchor = el.querySelector<HTMLElement>('[data-reading-id="compile"]')!
      const offset = anchor.getBoundingClientRect().top - el.getBoundingClientRect().top + 4
      // Simulate an extra paragraph that will no longer exist after reload.
      const extra = document.createElement("p")
      extra.style.height = "60px"
      anchor.before(extra)
      el.scrollTop = anchor.getBoundingClientRect().top - el.getBoundingClientRect().top + 4
      return Math.round(offset)
    })
    expect(offset).toBeGreaterThan(0)
    await expect
      .poll(() =>
        page.evaluate(() =>
          Object.keys(sessionStorage).some((k) => k.startsWith("docs-sdk:reading:")),
        ),
      )
      .toBe(true)
    await page.reload()
    await expect(pane).toBeVisible()
    await expect.poll(() => pane.evaluate((el) => el.scrollTop)).toBeCloseTo(offset, 0)
  })

  test(`${framework} aborts a pending reference preview when it closes`, async ({ page }) => {
    await page.goto(
      base + components + "references/reference-preview/?ctx.framework=" + framework,
      { waitUntil: "domcontentloaded" },
    )
    const trigger = page.locator("[data-docs-example] .framework-demo").getByRole("button", {
      name: "Preview Code Block",
    })
    await expect(trigger).toBeVisible()
    const requested = page.waitForRequest(base + "/manifest.json")
    let release!: () => void
    const hold = new Promise<void>((done) => {
      release = done
    })
    await page.route(base + "/manifest.json", async (route) => {
      await hold
      await route.fallback()
    })
    try {
      await page.evaluate(() => {
        const fetch = window.fetch
        window.fetch = (input, init) => {
          if (input === "/manifest.json") {
            init?.signal?.addEventListener(
              "abort",
              () => {
                document.documentElement.dataset.previewAborted = ""
              },
              { once: true },
            )
          }
          return fetch(input, init)
        }
      })
      await trigger.click()
      await requested
      await page.getByRole("button", { name: "Close preview" }).click()
      await expect(page.locator("html")).toHaveAttribute("data-preview-aborted", "")
    } finally {
      release()
    }
  })
}

for (const framework of ["solid", "react", "next"]) {
  for (const { guide, example } of liveGuideCases) {
    if (framework === "next" && sharesReactModule(example!)) continue
    test(`${framework} activates the official preview at ${guide}`, async ({ context, page }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base })
      const errors: string[] = []
      page.on("pageerror", (error) => errors.push(error.message))
      await page.goto(base + guide + "?" + hostQuery(framework) + "#interactive-preview")
      const host = page.locator(`[data-docs-example-name="${example}"]`)
      const frame = page.locator("[data-docs-example-frame]").filter({ has: host })
      const mounted = host.locator("[data-docs-example-variant-context]")
      await expect(mounted).toHaveAttribute(
        "data-docs-example-variant-context",
        JSON.stringify(hostContext(framework)),
      )
      await frame.scrollIntoViewIfNeeded()
      const demo = mounted
      await expect(demo).toBeVisible()
      await demoChecks[example!]!(demo, frame, page, framework)
      await expect(frame.locator("[data-docs-example-prerender]")).toBeHidden()
      expect(errors).toEqual([])
    })
  }
}

test("Islands highlights all outline headings in the visible reading pane", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 850 })
  await page.goto(base + "/zh-CN" + components + "content/table/")
  const track = page.locator(".outline [data-docs-outline-range]")
  const visible = track.locator("[data-viewport-active]")
  await expect(visible).toHaveText(["安装", "用法和源码"])
  await expect(track.locator(".islands-outline-range")).toBeVisible()
  await expect(track.locator('[aria-current="location"]')).toHaveCount(0)

  await track.getByRole("link", { name: "用法和源码", exact: true }).click()
  await expect(page).toHaveURL(/#usage-and-source-code$/)
  await expect(track.locator('[href="#installation"]')).not.toHaveAttribute(
    "data-viewport-active",
    "",
  )
  await expect(track.locator('[href="#usage-and-source-code"]')).toHaveAttribute(
    "data-viewport-active",
    "",
  )
  await expect(track.locator('[aria-current="location"]')).toHaveCount(1)

  await page.setViewportSize({ width: 390, height: 850 })
  const compact = page.locator("[data-docs-compact-outline]")
  await compact.locator("summary").click()
  const last = compact.getByRole("link", { name: "API 参考", exact: true })
  await last.click()
  await expect(page).toHaveURL(/#api-reference$/)
  await expect(last).toHaveAttribute("aria-current", "location")
  await expect(compact.locator("[data-docs-compact-outline-label]")).toHaveText("API 参考")
})

test("Islands uses the outline gradient on hover at desktop and mobile widths", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto(base + "/zh-CN" + components + "content/table/")
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 850 })
    const toc = page.locator(width === 390 ? "[data-docs-compact-outline]" : ".outline")
    if (width === 390) await toc.locator("summary").click()
    const target = toc.getByRole("link", { name: "API 参考", exact: true })
    await target.hover()
    await expect(target).toHaveCSS("text-decoration-line", "none")
    await expect(target).toHaveCSS("background-image", /linear-gradient/)
  }
})

test("initial fragment positioning gives way to reading before the document finishes loading", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 850 })
  let release!: () => void
  const delayed = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(/\/assets\/framework-table\.solid-[\w-]+\.js$/, async (route) => {
    await delayed
    await route.fallback()
  })
  try {
    const url = base + components + "content/table/#usage-and-source-code"
    await page.goto(url, { waitUntil: "commit" })
    const paper = page.locator("main")
    await expect(page.locator("html")).not.toHaveAttribute("data-docs-reading-pending", "")
    await expect(paper).toHaveAttribute("data-docs-restoring-reading", "")
    await expect.poll(() => paper.evaluate((pane) => pane.scrollTop)).toBeGreaterThan(100)
    const read = await paper.evaluate(async (pane) => {
      window.dispatchEvent(new Event("wheel"))
      const top = pane.scrollTop + 145
      // Wait for the actual scroll notification, rather than assuming the next
      // frame delivered it, before modeling a late browser fragment scroll.
      await new Promise<void>((resolve) => {
        pane.addEventListener("scroll", () => resolve(), { once: true })
        pane.scrollTo({ top, behavior: "instant" })
      })
      if (Math.abs(pane.scrollTop - top) >= 4 || !pane.hasAttribute("data-docs-restoring-reading"))
        throw new Error("Initial fragment guard did not observe the new reading position.")
      const fragment = document.getElementById("usage-and-source-code")
      if (!fragment) throw new Error("Missing the initial fragment target.")
      fragment.scrollIntoView({ behavior: "instant" })
      return top
    })
    await expect
      .poll(async () => Math.abs((await paper.evaluate((pane) => pane.scrollTop)) - read))
      .toBeLessThan(4)
    await expect(page).toHaveURL(url)
    release()
    await page.reload()
    await expect
      .poll(async () => Math.abs((await paper.evaluate((pane) => pane.scrollTop)) - read))
      .toBeLessThan(4)
  } finally {
    release()
  }
})

for (const width of [390, 1440]) {
  test(`the Islands reading pane keeps separate visits to the same anchor at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 850 })
    await page.addInitScript(() => {
      window.addEventListener(
        "docs:reading-ready",
        () => document.documentElement.setAttribute("data-test-reading-ready", ""),
        { once: true },
      )
    })
    const route = base + "/zh-CN" + components + "content/table/"
    await page.goto(route + "#usage-and-source-code", { waitUntil: "domcontentloaded" })
    const article = page.locator("main")
    const section = page.locator(".outline [data-docs-toc] a[href='#usage-and-source-code']")
    const scrollTop = () => article.evaluate((element) => element.scrollTop)
    const place = (top: number) =>
      article.evaluate((element, y) => element.scrollTo({ top: y, behavior: "instant" }), top)
    const eventuallyAt = (top: number) =>
      expect.poll(async () => Math.abs((await scrollTop()) - top)).toBeLessThan(4)
    const settleReading = async () => {
      await expect(article.locator("[data-docs-example-installation]")).toBeAttached()
      await expect(page.locator("html")).toHaveAttribute("data-test-reading-ready", "")
      await expect(article).not.toHaveAttribute("data-docs-restoring-reading", "", {
        timeout: 10_000,
      })
    }
    const entry = () => page.evaluate(() => history.state?.docsSdkEntry as string)
    await settleReading()
    // The installation controls above the heading can expand after the initial fragment scroll.
    // Measure the anchor in the settled layout rather than using its provisional scroll offset.
    const anchor = await article.evaluate((pane) => {
      const target = pane.querySelector<HTMLElement>("#usage-and-source-code")!
      const inset = Number.parseFloat(getComputedStyle(target).scrollMarginBlockStart) || 0
      const offset = target.getBoundingClientRect().top - pane.getBoundingClientRect().top
      return pane.scrollTop + offset - pane.clientTop - inset
    })
    expect(anchor).toBeGreaterThan(100)
    const firstEntry = await entry()
    const first = anchor + 150
    await place(first)
    await eventuallyAt(first)

    // Clicking the same fragment starts a separate browser history entry.
    await section.evaluate((link) => (link as HTMLAnchorElement).click())
    await eventuallyAt(anchor)
    const repeatedEntry = await entry()
    expect(repeatedEntry).not.toEqual(firstEntry)
    await expect(page).toHaveURL(route + "#usage-and-source-code")
    const repeated = anchor + 75
    await place(repeated)
    await eventuallyAt(repeated)
    await page.reload({ waitUntil: "domcontentloaded" })
    await settleReading()
    await eventuallyAt(repeated)
    expect(await entry()).toEqual(repeatedEntry)
    await page.goBack()
    await eventuallyAt(first)
    expect(await entry()).toEqual(firstEntry)
    await page.goForward()
    await eventuallyAt(repeated)
    expect(await entry()).toEqual(repeatedEntry)
    await expect(section).toHaveAttribute("aria-current", "location")
  })
}
