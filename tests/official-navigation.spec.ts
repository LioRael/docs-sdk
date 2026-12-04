import { test, expect, type Locator, type Page } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { extname, resolve } from "node:path"

const origin = "http://localhost"
const output = "apps/web/dist/site"
const contentTypes: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
}

async function openSite(page: Page, path: string) {
  await page.route(origin + "/**", async (route) => {
    const url = new URL(route.request().url())
    const file = resolve(
      output,
      "." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""),
    )
    try {
      await route.fulfill({
        body: await readFile(file),
        contentType: contentTypes[extname(file)],
      })
    } catch {
      await route.fulfill({ status: 404 })
    }
  })
  await page.goto(origin + path)
}

async function currentGeometry(link: Locator) {
  return link.evaluate((node) => {
    const surface = node.closest(".docs-product-sections, .docs-mobile-sections, ul")
    const current = node.getAttribute("aria-current")!
    const rect = (element: Element | Range) => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return { x, y, width, height }
    }
    function measure() {
      const text = document.createRange()
      text.selectNodeContents(node)
      const style = getComputedStyle(node)
      return {
        layout: {
          item: rect(node),
          text: rect(text),
          container: rect(surface!),
          weight: style.fontWeight,
        },
        appearance: [style.color, style.textDecorationLine],
      }
    }
    const selected = measure()
    node.removeAttribute("aria-current")
    const normal = measure()
    node.setAttribute("aria-current", current)
    return { selected, normal }
  })
}

for (const width of [1440, 390]) {
  for (const surface of ["Header", "Sidebar"]) {
    test(`${surface} selection preserves navigation geometry at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      await page.emulateMedia({ reducedMotion: "reduce" })
      await openSite(page, "/framework/components/disclosure/tabs/")
      await page.evaluate(() => document.fonts.ready)
      if (width === 390) await page.getByRole("button", { name: "Menu", exact: true }).click()
      const header =
        width === 390 ? ".nav-mobile .docs-mobile-sections" : '[data-docs-nav="primary"]'
      const sidebar =
        width === 390 ? '[data-docs-nav="mobile-sidebar"]' : '[data-docs-nav="sidebar"]'
      const link =
        surface === "Header"
          ? page.locator(header).getByRole("link", { name: "Components", exact: true })
          : page.locator(sidebar).getByRole("link", { name: "Tabs", exact: true })
      await expect(link).toBeVisible()
      await expect(link).toHaveAttribute("aria-current", surface === "Header" ? "true" : "page")
      const { selected, normal } = await currentGeometry(link)
      expect(selected.layout).toEqual(normal.layout)
      expect(selected.appearance).not.toEqual(normal.appearance)
    })
  }
}

test("the brand menu uses keyboard navigation and follows the current product through history", async ({
  page,
}) => {
  await openSite(page, "/get-started/introduction/?ctx.framework=react")
  const trigger = page.getByRole("button", { name: "Docs Site product" })
  await trigger.focus()
  await trigger.press("ArrowDown")
  const menu = page.getByRole("navigation", { name: "Docs Site product" })
  const popup = menu.locator('[data-slot="navigation-menu-content"]')
  const items = popup.getByRole("link")
  await expect(items).toHaveCount(3)
  await expect(items.first()).toHaveAttribute("aria-current", "page")
  await expect(items.first()).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(popup).toBeHidden()
  await expect(trigger).toBeFocused()

  await trigger.press("ArrowDown")
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/framework\/overview\/\?ctx\.framework=react$/)
  const framework = page.getByRole("button", { name: "Docs Framework product" })
  const sections = page.getByRole("navigation", { name: "Documentation sections" })
  await expect(framework).toBeVisible()
  await expect(sections.getByRole("link", { name: "Overview" })).toHaveAttribute(
    "aria-current",
    "true",
  )
  await sections.getByRole("link", { name: "Guides" }).click()
  await expect(sections.getByRole("link", { name: "Guides" })).toHaveAttribute(
    "aria-current",
    "true",
  )
  const rail = page.locator(".nav-desktop")
  await expect(rail.getByRole("paragraph").filter({ hasText: /^Connect content$/ })).toBeVisible()
  await expect(rail.getByRole("paragraph").filter({ hasText: /^Customize$/ })).toBeVisible()
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toHaveCount(0)
  await page.goBack()
  await expect(sections.getByRole("link", { name: "Overview" })).toHaveAttribute(
    "aria-current",
    "true",
  )
  await page.goBack()
  await expect(trigger).toBeVisible()
  await page.goForward()
  await expect(framework).toBeVisible()
  await page.reload()
  await expect(framework).toBeVisible()
})

test("a mobile drawer exposes the active product's sections and their groups", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: "dark" })
  await openSite(page, "/sdk/reader/")
  const menu = page.getByRole("button", { name: "Menu", exact: true })
  await menu.click()
  const drawer = page.locator(".nav-mobile")
  await expect(drawer.getByRole("link", { name: "Reader", exact: true })).toHaveAttribute(
    "aria-current",
    "true",
  )
  await expect(drawer.getByText("Storage adapters", { exact: true })).toBeVisible()
  await drawer.getByRole("link", { name: "Linker", exact: true }).click()
  await expect(page).toHaveURL(/\/sdk\/linker\/$/)
  await expect(menu).toHaveAttribute("aria-expanded", "false")
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

  await page.goto(origin + "/framework/components/disclosure/tabs/")
  const example = page.locator("main [data-docs-example-frame]")
  await example.getByRole("tab", { name: "Code", exact: true }).click()
  await expect(
    example.getByRole("tabpanel", { name: "Code", exact: true }).getByText("controls.solid.tsx"),
  ).toBeVisible()
  await menu.click()
  await expect(menu).toHaveAttribute("aria-expanded", "true")
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test("the default theme shows the article outline only on desktop", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openSite(page, "/sdk/reader-storage/")
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
  await expect(page.locator(".ui-mobile-outline")).toHaveCount(0)
  const outline = page.getByRole("navigation", { name: "On this page" })
  await expect(outline).toBeHidden()

  await page.setViewportSize({ width: 1440, height: 900 })
  await outline.getByRole("link", { name: "Select an adapter" }).click()
  await expect(page).toHaveURL(/#select-an-adapter$/)
})

test("native brand and section links remain available with JavaScript disabled", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  try {
    const page = await context.newPage()
    await openSite(page, "/sdk/reader-storage/")
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    const brand = page.getByRole("banner").locator("[data-docs-products-fallback]")
    await brand.locator("summary").click()
    const sdk = brand.getByRole("link", { name: /^Docs SDK/ })
    await expect(sdk).toHaveAttribute("aria-current", "true")
    await brand.getByRole("link", { name: /^Docs Site/ }).click()
    await expect(page).toHaveURL(/\/get-started\/introduction\/$/)
    await page.getByRole("link", { name: "Authoring", exact: true }).click()
    await expect(page).toHaveURL(/\/site\/authoring\/$/)
    const picker = page.getByRole("banner").locator('[data-docs-nav="language"]')
    await picker.locator("summary").click()
    await picker.getByRole("link", { name: /中文/ }).click()
    await expect(page).toHaveURL(/\/zh-CN\/site\/authoring\/$/)
    await page.setViewportSize({ width: 320, height: 720 })
    const mobile = page.locator("details.nav-mobile")
    await mobile.locator(":scope > summary").click()
    const language = mobile.locator(".docs-language-picker")
    await language.locator("summary").click()
    await language.getByRole("link", { name: "English", exact: true }).click()
    await expect(page).toHaveURL(/\/site\/authoring\/$/)
  } finally {
    await context.close()
  }
})

test("search announces the current product and can search across products", async ({ page }) => {
  await openSite(page, "/framework/overview/")
  await page.getByRole("button", { name: "Search", exact: true }).click()
  const scope = page.getByRole("button", { name: "Docs Framework", exact: true })
  await expect(scope).toHaveAttribute("aria-pressed", "true")
  const query = page.getByRole("combobox", { name: "Search query" })
  await query.fill("documentation lock")
  const outside = page
    .getByRole("option")
    .filter({ hasText: "Resolve installed documentation with Linker" })
  await expect(outside).toHaveCount(0)
  await scope.click()
  await expect(scope).toHaveAttribute("aria-pressed", "false")
  await expect(outside.first()).toBeVisible()
})

test("the Site syntax comparison does not change the Framework product preference", async ({
  page,
}) => {
  await openSite(page, "/reference/syntax/#native-and-hybrid-tsx")
  await page.getByRole("tab", { name: "React", exact: true }).click()
  await expect(page).toHaveURL(/\/reference\/syntax\/#native-and-hybrid-tsx$/)
  await expect(page.getByRole("tab", { name: "React", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  )
  await expect(page.getByRole("button", { name: "Docs Site product" })).toBeVisible()
  await expect(page.getByRole("banner").getByRole("combobox", { name: "Framework" })).toHaveCount(0)

  await page.goto(origin + "/framework/hosts/")
  await expect(page.getByRole("combobox", { name: "Framework" })).toHaveText("SolidJS")
})

test("a reading agent can discover the product menu and follow a published product link", async ({
  page,
}) => {
  await openSite(page, "/get-started/introduction/?agent=1")
  await expect(page.getByRole("button", { name: "Docs Site product" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Language", exact: true })).toBeVisible()
  const result = await page.evaluate(async () => {
    const bridge = (
      window as unknown as {
        docsAgent: {
          navigation: {
            list(): { href: string; label: string }[]
            open(href: string): { ok: boolean }
          }
        }
      }
    ).docsAgent
    const product = bridge.navigation.list().find(({ label }) => label === "Docs Framework")
    return !!product && bridge.navigation.open(product.href).ok
  })
  expect(result).toBe(true)
  await expect(page.getByRole("button", { name: "Docs Framework product" })).toBeVisible()
})

test("the official manual switches to Simplified Chinese and searches its published sections", async ({
  page,
}) => {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  await openSite(page, "/get-started/installation/")
  await expect(page.locator("html")).toHaveAttribute("lang", "en")
  await expect(page.locator('link[rel="alternate"][hreflang="zh-CN"]')).toHaveAttribute(
    "href",
    "https://docs-sdk.dev/zh-CN/get-started/installation/",
  )

  const header = page.getByRole("banner")
  await expect(page.getByRole("main").locator('[data-slot^="edition"]')).toHaveCount(0)
  const trigger = header.getByRole("button", { name: "Language", exact: true })
  await trigger.press("Enter")
  const popup = header.locator('.docs-language-picker [data-slot="navigation-menu-content"]')
  const options = popup.getByRole("link")
  await expect(options).toHaveCount(2)
  const selected = popup.getByRole("link", { name: "English", exact: true })
  await expect(selected).toHaveAttribute("aria-current", "page")
  await expect(popup.getByRole("link", { name: /中文/ })).toHaveAttribute(
    "href",
    "/zh-CN/get-started/installation/",
  )
  await expect(popup).toHaveCSS("border-radius", "0px")
  await expect(popup).toHaveCSS("width", "176px")
  await expect(selected).toHaveCSS("height", "32px")
  const rowGap = await options.evaluateAll(
    ([first, second]) =>
      second!.getBoundingClientRect().top - first!.getBoundingClientRect().bottom,
  )
  expect(rowGap).toBeLessThanOrEqual(2)
  await trigger.press("Escape")
  await expect(trigger).toBeFocused()
  await expect(popup).toBeHidden()
  await trigger.press("Enter")
  await popup.getByRole("link", { name: /中文/ }).click()
  await expect(page).toHaveURL(/\/zh-CN\/get-started\/installation\/$/)
  await expect(page).toHaveTitle("安装 · Docs SDK")
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN")
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
    "href",
    "https://docs-sdk.dev/get-started/installation/",
  )
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("安装")

  await page.getByRole("button", { name: "搜索", exact: true }).click()
  await expect(page.getByRole("combobox", { name: "搜索语言" })).toHaveText(/中文/)
  await page.getByRole("combobox", { name: "搜索关键词" }).fill("发布多语言和多版本文档")
  const result = page.getByRole("option", { name: /^发布多语言和多版本文档/ }).first()
  await expect(result).toBeVisible()
  await result.click()
  await expect(page).toHaveURL(/\/zh-CN\/site\/editions\//)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("发布多语言和多版本文档")
  await expect(errors).toEqual([])
})

test("the Chinese Docs Site workflow stays localized from authoring to deployment", async ({
  page,
}) => {
  await openSite(page, "/zh-CN/get-started/project-structure/")
  await page.getByRole("main").getByRole("link", { name: "文档编写指南" }).click()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("编写文档页面")
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
    "href",
    "https://docs-sdk.dev/site/authoring/",
  )

  const main = page.getByRole("main")
  await main.getByRole("link", { name: "组织页面和导航", exact: true }).click()
  await expect(page).toHaveURL(/\/zh-CN\/site\/navigation\/$/)
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("组织页面和导航")
  await main.getByRole("link", { name: "开发和预览站点", exact: true }).click()
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("开发和预览站点")
  await main.getByRole("link", { name: "部署站点", exact: true }).click()
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("部署站点")
  await main.getByRole("link", { name: "发布方式指南" }).click()
  await main.getByRole("link", { name: "请求时渲染的站点服务" }).click()
  await expect(page).toHaveURL(/\/zh-CN\/site\/deploy\/#serve-the-site-at-request-time$/)
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN")
  await expect(main.locator("#serve-the-site-at-request-time")).toHaveText("在请求时渲染站点")
})

test("the Chinese Framework workflow keeps host setup, rendering and layout in Chinese", async ({
  page,
}) => {
  await openSite(page, "/zh-CN/framework/overview/")
  const main = page.getByRole("main")
  await main.getByRole("link", { name: "选择 Web 宿主", exact: true }).first().click()
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("选择 Web 宿主")
  const framework = page
    .getByRole("banner")
    .getByRole("combobox", { name: "Framework", exact: true })
  await framework.click()
  await page.getByRole("option", { name: "Next.js", exact: true }).click()
  await expect(main).toContainText("--framework next")
  await framework.click()
  await page.getByRole("option", { name: "SolidJS", exact: true }).click()
  await expect(main).toContainText("--framework solid")
  await main.getByRole("link", { name: "在服务端渲染指南", exact: true }).click()
  await expect(page).toHaveURL(/\/zh-CN\/framework\/rendering\/.*#render-a-guide-on-the-server$/)
  await expect(main.locator("#render-a-guide-on-the-server")).toHaveText("在服务端渲染指南")
  await main.getByRole("link", { name: "构建自定义文档布局", exact: true }).click()
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("构建自定义文档布局")
  await expect(main.locator("#attach-an-outline")).toHaveText("接入页内目录")
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN")
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
    "href",
    "https://docs-sdk.dev/framework/custom-layout/",
  )
})

test("the mobile language switcher opens the English edition from Chinese quick start", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openSite(page, "/zh-CN/get-started/quick-start/")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("快速开始")
  await page.getByRole("tab", { name: "Site（SSR）", exact: true }).click()
  await page.getByRole("tab", { name: "现有项目", exact: true }).click()
  await expect(page.locator("main pre:visible")).toContainText("检查现有包清单")
  await expect(page.locator("main pre:visible")).toContainText("docs build --ssr")

  const header = page.getByRole("banner")
  await expect(header.getByRole("button", { name: "语言", exact: true })).toBeHidden()
  await expect(page.getByRole("main").locator('[data-slot^="edition"]')).toHaveCount(0)
  const drawer = page.getByRole("navigation", { name: "文档导航", exact: true })
  await drawer.getByRole("button", { name: "菜单", exact: true }).click()
  const trigger = drawer.getByRole("button", { name: "语言", exact: true })
  await expect(trigger).toHaveCSS("height", "48px")
  await trigger.click()
  const popup = drawer.locator('.docs-language-picker [data-slot="navigation-menu-content"]')
  await expect(popup).toBeVisible()
  const [triggerBox, popupBox] = await Promise.all([trigger.boundingBox(), popup.boundingBox()])
  expect(Math.abs(triggerBox!.width - popupBox!.width)).toBeLessThan(1)
  await drawer
    .getByRole("navigation", { name: "语言", exact: true })
    .getByRole("link", { name: "English", exact: true })
    .click()
  await expect(page).toHaveURL(/\/get-started\/quick-start\/$/)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Quick Start")
})

test("the official configuration reference switches to the matching Chinese page", async ({
  page,
}) => {
  await openSite(page, "/reference/configuration/")
  const picker = page.getByRole("banner").locator('[data-docs-nav="language"]')
  await picker.getByRole("button", { name: "Language" }).click()
  const chinese = picker.getByRole("link", { name: /中文/ })
  await expect(chinese).toHaveAttribute("href", "/zh-CN/reference/configuration/")
  await chinese.click()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("项目配置")
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN")
})

test("Chinese SDK, agent, and generated references link to matching editions", async ({ page }) => {
  await openSite(page, "/zh-CN/sdk/overview/")
  const main = page.getByRole("main")
  await main.getByRole("link", { name: "读取固定修订版" }).click()
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("读取固定修订版的发布物")
  await main.getByRole("link", { name: "Node 适配器" }).click()
  await expect(page).toHaveURL(/\/zh-CN\/reference\/api\/reader-node\/$/)
  await expect(main.getByRole("heading", { name: "导出", exact: true })).toHaveAttribute(
    "id",
    "exports-heading",
  )
  await expect(main.locator("#exports")).toBeVisible()
  await expect(main.getByText("从 @docs-sdk-dev/reader/node 导入。")).toBeVisible()

  await page.goto(origin + "/zh-CN/agent/documentation/")
  await main.getByRole("link", { name: "CLI 参考" }).click()
  await main.getByRole("link", { name: "查看完整命令目录" }).click()
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("命令目录")
  await expect(main.getByRole("columnheader", { name: "用途" })).toBeVisible()
  await expect(main.getByRole("cell", { name: "编译项目，不写入输出。" })).toBeVisible()

  await page.goto(origin + "/zh-CN/reference/backup-api/list-backups/")
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("列出备份")
  await expect(main.getByRole("cell", { name: "返回的备份数量上限。" })).toBeVisible()
})

test("the default header keeps desktop controls and uses a compact mobile toolbar", async ({
  page,
}) => {
  await openSite(page, "/zh-CN/get-started/introduction/")
  const header = page.getByRole("banner")
  const language = header.getByRole("button", { name: "语言", exact: true })
  const search = header.getByRole("button", { name: "搜索", exact: true })
  const github = header.getByRole("link", { name: "GitHub", exact: true })
  await expect(github).toHaveAttribute("href", "https://github.com/LioRael/docs-sdk")
  await expect(github).toHaveAttribute("target", "_blank")

  await page.setViewportSize({ width: 1440, height: 900 })
  const framework = header.getByRole("combobox", { name: "Framework", exact: true })
  async function checkDesktop(controls: (typeof framework)[]) {
    for (const control of controls) {
      await expect(control).toBeVisible()
      await expect(control).toHaveCSS("height", "32px")
      await expect(control).toHaveCSS("border-top-width", "1px")
    }
    const actions = await Promise.all(controls.map((control) => control.boundingBox()))
    for (const [index, action] of actions.slice(1).entries()) {
      const previous = actions[index]!
      expect(action!.x - (previous.x + previous.width)).toBeCloseTo(8)
    }
  }
  await expect(framework).toHaveCount(0)
  await checkDesktop([language, search, github])
  await openSite(page, "/zh-CN/framework/hosts/")
  await checkDesktop([language, framework, search, github])
  await openSite(page, "/zh-CN/get-started/introduction/")

  await page.setViewportSize({ width: 320, height: 720 })
  await expect(header.getByRole("link", { name: "Docs SDK", exact: true })).toBeVisible()
  await expect(language).toBeHidden()
  await expect(framework).toHaveCount(0)
  await expect(header.getByRole("button", { name: "Docs Site 产品导航" })).toBeHidden()
  for (const control of [search, github]) {
    await expect(control).toHaveCSS("height", "32px")
    await expect(control).toHaveCSS("border-top-width", "0px")
  }
  const menu = page.getByRole("button", { name: "菜单", exact: true })
  const [searchBox, githubBox, menuBox] = await Promise.all(
    [search, github, menu].map((control) => control.boundingBox()),
  )
  expect(searchBox!.x + searchBox!.width).toBeLessThanOrEqual(githubBox!.x)
  expect(githubBox!.x + githubBox!.width).toBeLessThanOrEqual(menuBox!.x)
  expect(menuBox!.x + menuBox!.width).toBeLessThan(320)
  expect(Math.abs(searchBox!.y - githubBox!.y)).toBeLessThan(1)
  expect(Math.abs(githubBox!.y - menuBox!.y)).toBeLessThan(1)
})

test("an explicit product choice updates the neutral homepage entry", async ({ page }) => {
  await openSite(page, "/get-started/introduction/")
  await page.getByRole("button", { name: "Docs Site product" }).click()
  await page
    .getByRole("navigation", { name: "Docs Site product" })
    .getByRole("link", { name: /Docs Framework/ })
    .click()
  await expect(page).toHaveURL(/\/framework\/overview\/$/)
  await page.goto(origin + "/")
  await expect(page.locator("[data-docs-resume-product]")).toHaveAttribute(
    "href",
    "/framework/overview/",
  )
  await page.goto(origin + "/sdk/overview/")
  await expect(page.getByRole("button", { name: "Docs SDK product" })).toBeVisible()
  await page.goto(origin + "/")
  await expect(page.locator("[data-docs-resume-product]")).toHaveAttribute(
    "href",
    "/framework/overview/",
  )
})

test("package installation shares remembered choices without saving an incoming URL", async ({
  page,
}) => {
  const path = "/framework/components/code/package-install/"
  await openSite(page, path)
  const commands = page.locator("main").getByRole("tablist").first()
  const pnpm = commands.getByRole("tab", { name: "pnpm", exact: true })
  await pnpm.click()
  await expect(page).toHaveURL(/\?pm=pnpm$/)
  await page.goto(origin + path + "?pm=bun")
  await expect(commands.getByRole("tab", { name: "Bun", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  )
  await page.goto(origin + path)
  await expect(pnpm).toHaveAttribute("aria-selected", "true")
})

test("a language choice is remembered without overriding an explicit edition link", async ({
  page,
}) => {
  await openSite(page, "/site/development/")
  const header = page.getByRole("banner")
  await header.getByRole("button", { name: "Language", exact: true }).click()
  await header
    .getByRole("navigation", { name: "Language", exact: true })
    .getByRole("link", { name: /中文/ })
    .click()
  await expect(page).toHaveURL(/\/zh-CN\/site\/development\/$/)
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN")

  await page.goto(origin + "/get-started/installation/")
  await expect(page.locator("html")).toHaveAttribute("lang", "en")
  await page.goto(origin + "/")
  const brand = header.locator("[data-docs-resume-product]")
  await expect(brand).toHaveAttribute("href", "/zh-CN/get-started/introduction/")
  await brand.click()
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN")

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(origin + "/")
  const mobileBrand = header.locator("[data-docs-mobile-resume-product]")
  await expect(mobileBrand).toBeVisible()
  await expect(mobileBrand).toHaveAttribute("href", "/zh-CN/get-started/introduction/")
})
