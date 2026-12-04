import { expect, test, type Page } from "@playwright/test"
import { resolve } from "node:path"
import { servePreview } from "../packages/site/src/dev.js"

let site: Awaited<ReturnType<typeof servePreview>>
const hosts = "/framework/hosts/"
const nextPreview = hosts + "next-native-preview/"
const selector = (page: Page) => page.getByRole("combobox", { name: "Framework", exact: true })
const article = (page: Page) => page.locator("main")

test.beforeAll(async () => {
  site = await servePreview(resolve("apps/web"), { host: "127.0.0.1", port: 0 })
})
test.afterAll(async () => site?.close())

async function choose(page: Page, framework: string) {
  await selector(page).click()
  await page.getByRole("option", { name: framework, exact: true }).click()
}

test("the official reading choice selects article, navigation, Markdown and share URL together", async ({
  page,
  browser,
}) => {
  await page.goto(new URL(hosts, site.url).href + "#quick-start")
  const header = page.getByRole("banner")
  await expect(header.getByRole("button", { name: "Language", exact: true })).toBeVisible()
  await expect(header.getByRole("combobox", { name: "Framework", exact: true })).toHaveText(
    "SolidJS",
  )
  await expect(article(page)).toContainText("--framework solid")
  await expect(article(page)).not.toContainText("--framework react")
  await expect(page.getByRole("link", { name: "Next.js native preview", exact: true })).toHaveCount(
    0,
  )

  const solidWidth = (await selector(page).boundingBox())!.width
  await choose(page, "React")
  await expect(page).toHaveURL(/ctx\.framework=react#quick-start$/)
  await expect(article(page)).toContainText("--framework react")
  await expect(article(page)).not.toContainText("--framework solid")
  await expect(selector(page)).toBeFocused()
  expect((await selector(page).boundingBox())!.width).toBeLessThan(solidWidth)
  const markdown = await article(page).getAttribute("data-docs-markdown")
  expect(markdown).toBeTruthy()
  const response = await page.request.get(new URL(markdown!, site.url).href)
  expect(response.ok()).toBeTruthy()
  expect(await response.text()).toContain("--framework react")
  expect(await response.text()).not.toContain("--framework solid")
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://docs-sdk.dev/framework/hosts/",
  )

  const shared = await browser.newPage()
  try {
    await shared.goto(page.url())
    await expect(article(shared)).toContainText("--framework react")
  } finally {
    await shared.close()
  }

  await page.goto(new URL(hosts, site.url).href)
  await expect(article(page)).toContainText("--framework react")
  await page.reload()
  await expect(selector(page)).toHaveText("React")
  await expect(article(page)).toContainText("--framework react")

  await choose(page, "Next.js")
  await expect(article(page)).toContainText("--framework next")
  const navigation = page.locator('[data-docs-nav="sidebar"]')
  await expect(navigation.getByRole("link", { name: "Next.js native preview" })).toBeVisible()
  await navigation.getByRole("link", { name: "Next.js native preview" }).click()
  await expect(page).toHaveURL(new RegExp(nextPreview))
  await expect(article(page)).toContainText("Next.js sends a Server Action request")
  await choose(page, "SolidJS")
  await expect(
    article(page).getByRole("status").filter({ hasText: "This document is available for" }),
  ).toBeVisible()
  await expect(article(page)).not.toContainText("Next.js sends a Server Action request")
  await expect(selector(page)).toHaveText("SolidJS")
})

test("a narrow viewport retains orthogonal language and framework choices", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(new URL("/zh-CN" + hosts + "?ctx.framework=react&pm=pnpm", site.url).href)
  const menu = page.getByRole("button", { name: "菜单", exact: true })
  await expect(page.getByRole("banner").getByRole("combobox", { name: "Framework" })).toBeHidden()
  await menu.click()
  const drawer = page.getByRole("navigation", { name: "文档导航", exact: true })
  await expect(drawer.getByRole("button", { name: "语言", exact: true })).toBeVisible()
  await expect(drawer.getByRole("combobox", { name: "Framework" })).toHaveText("React")
  await expect(article(page)).toContainText("--framework react")
  await choose(page, "Next.js")
  await expect(article(page)).toContainText("--framework next")
  const location = new URL(page.url())
  expect(location.pathname).toBe("/zh-CN" + hosts)
  expect(location.searchParams.get("pm")).toBe("pnpm")
  expect(location.searchParams.get("ctx.framework")).toBe("next")
  await page.goto(new URL("/sdk/overview/", site.url).href)
  await page.getByRole("button", { name: "Menu", exact: true }).click()
  await expect(selector(page)).toHaveCount(0)
  await page.goto(new URL(hosts, site.url).href)
  await page.getByRole("button", { name: "Menu", exact: true }).click()
  await expect(selector(page)).toHaveText("Next.js")
})

test("desktop product changes preserve the remembered framework and independent language", async ({
  page,
}) => {
  await page.goto(new URL(hosts, site.url).href)
  await choose(page, "React")
  await expect(selector(page)).toHaveText("React")
  await expect(article(page)).toContainText("--framework react")
  for (const route of ["/site/authoring/", "/sdk/overview/"]) {
    await page.goto(new URL(route + "?ctx.framework=next", site.url).href)
    await expect(selector(page)).toHaveCount(0)
    await expect(page.getByRole("button", { name: "Language", exact: true })).toBeVisible()
  }
  await page.goto(new URL(hosts, site.url).href)
  await expect(selector(page)).toHaveText("React")
  await expect(article(page)).toContainText("--framework react")
})

for (const width of [1440, 390]) {
  test(`Header controls preserve their chevron and alignment at ${width}px`, async ({
    browser,
    page,
  }) => {
    const viewport = { width, height: 844 }
    const initialContext = await browser.newContext({ javaScriptEnabled: false, viewport })
    const address = new URL(hosts, site.url).href
    // Compare server and enhanced controls with the same font. An optional face can legitimately
    // use the bundled font in one navigation and the local face in another.
    await initialContext.route(/Geist.*\.woff2$/, (route) => route.abort())
    await page.route(/Geist.*\.woff2$/, (route) => route.abort())

    try {
      const initialPage = await initialContext.newPage()
      await initialPage.goto(address)
      await page.setViewportSize(viewport)
      await page.goto(address)
      if (width === 390) {
        await initialPage.locator(".nav-mobile > summary").click()
        await page.getByRole("button", { name: "Menu", exact: true }).click()
      }

      const header = (target: Page) => target.locator(width === 390 ? ".nav-mobile" : ".bar")
      const preference = (target: Page) =>
        header(target).locator('[data-docs-switcher="framework"]')
      const fallback = preference(initialPage).locator(".docs-preference-fallback")
      const adjacentTriggers = (target: Page) =>
        header(target).locator(
          ":is(.docs-product-brand, .docs-language-picker) .docs-header-menu-trigger",
        )
      const geometry = (triggers: ReturnType<Page["locator"]>) =>
        triggers.evaluateAll((nodes) =>
          nodes
            .filter((node) => node.getBoundingClientRect().height)
            .map((node) => {
              const range = document.createRange()
              range.selectNodeContents(node)
              const { y, width, height } = node.getBoundingClientRect()
              const arrow = getComputedStyle(node, "::after")
              return {
                y,
                width,
                height,
                labelY: range.getBoundingClientRect().y,
                arrow: arrow.inlineSize,
                content: arrow.content,
              }
            }),
        )

      await expect(fallback).toBeVisible()
      await expect(selector(page)).toBeVisible()
      await expect(adjacentTriggers(page).and(page.locator("button"))).toHaveCount(2)
      await initialPage.evaluate(() => document.fonts.ready)
      await page.evaluate(() => document.fonts.ready)

      const initialAdjacent = await geometry(adjacentTriggers(initialPage))
      expect(initialAdjacent).toHaveLength(2)
      expect(await geometry(adjacentTriggers(page))).toEqual(initialAdjacent)
      const initialFramework = await geometry(fallback)
      expect(initialFramework).toMatchObject([{ arrow: "6px", content: '""' }])
      expect(await geometry(selector(page))).toEqual(initialFramework)
      await expect(preference(page).locator(".docs-preference-fallback")).toBeHidden()
      const hostGeometry = (target: Page) =>
        preference(target).evaluate((node) => {
          const { y, width, height } = node.getBoundingClientRect()
          return { y, width, height }
        })
      expect(await hostGeometry(page)).toEqual(await hostGeometry(initialPage))
    } finally {
      await initialContext.close()
    }
  })
}

test("late font responses keep cold header and sidebar text in place", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 844 })
  let resume!: () => void
  let reportFontRequest!: () => void
  const fontRequested = new Promise<void>((done) => {
    reportFontRequest = done
  })
  const hold = new Promise<void>((done) => {
    resume = done
  })
  await page.route(/\.woff2$/, async (route) => {
    reportFontRequest()
    await hold
    await route.continue()
  })
  try {
    await page.goto(new URL("/framework/components/disclosure/tabs/", site.url).href, {
      waitUntil: "commit",
    })
    await fontRequested
    // Simulate a response after the optional font's short block period. The page's FCP can
    // occur while header text is still within that period.
    await new Promise<void>((done) => setTimeout(done, 250))
    await expect
      .poll(() =>
        page.evaluate(() => performance.getEntriesByName("first-contentful-paint").length),
      )
      .toBe(1)
    const dimensions = () =>
      page.locator(".docs-product-sections a, .nav-desktop .nav-group p").evaluateAll((elements) =>
        elements.map((element) => {
          const text = document.createRange()
          text.selectNodeContents(element)
          const { x, y, width, height } = text.getBoundingClientRect()
          return [x, y, width, height]
        }),
      )
    const initial = await dimensions()
    resume()
    await page.evaluate(() => document.fonts.ready)
    await expect(selector(page)).toBeVisible()
    expect(await dimensions()).toEqual(initial)
  } finally {
    resume()
  }
})

test("cold sidebar already shows the current item when the client is delayed", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 700 })
  let resume!: () => void
  const hold = new Promise<void>((done) => {
    resume = done
  })
  await page.route(/\/assets\/client-[^/]+\.js$/, async (route) => {
    await hold
    await route.continue()
  })
  try {
    await page.goto(new URL("/framework/components/reading/feedback/", site.url).href, {
      waitUntil: "commit",
    })
    await expect
      .poll(() =>
        page.evaluate(() => performance.getEntriesByName("first-contentful-paint").length),
      )
      .toBe(1)
    const sidebar = page.locator(".ui-sidebar-rail .sidebar")
    const read = () =>
      sidebar.evaluate((element) => {
        const current = element.querySelector('.nav-desktop a[aria-current="page"]')!
        const item = current.getBoundingClientRect()
        const viewport = element.getBoundingClientRect()
        return {
          scroll: element.scrollTop,
          visible: item.top >= viewport.top && item.bottom <= viewport.bottom,
        }
      })
    const initial = await read()
    expect(initial.scroll).toBeGreaterThan(0)
    expect(initial.visible).toBe(true)
    resume()
    await expect(selector(page)).toBeVisible()
    expect(await read()).toEqual(initial)
  } finally {
    resume()
  }
})

test("refreshing an explicit framework URL serves its own first frame", async ({ page }) => {
  await page.route(/\/assets\/client-[^/]+\.js$/, (route) => route.abort())
  const route = "/framework/components/disclosure/tabs/?ctx.framework=react"
  await page.goto(new URL(route, site.url).href)
  const selection = page.locator(".docs-header-preferences .docs-preference-fallback")
  await expect(selection).toHaveText("React")
  await expect(article(page)).toContainText("@docs-sdk-dev/react/content/client")
  await expect(article(page).locator("[data-docs-example-prerender]")).toContainText(
    "Browse the published guide.",
  )
  await page.reload()
  await expect(selection).toHaveText("React")
})

test("the mobile language and framework menus share their trigger and panel styles", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(new URL(hosts, site.url).href)
  await page.getByRole("button", { name: "Menu", exact: true }).click()
  const drawer = page.locator(".nav-mobile")
  const language = drawer.getByRole("button", { name: "Language", exact: true })
  const framework = drawer.getByRole("combobox", { name: "Framework", exact: true })
  const styles = async (element: ReturnType<Page["locator"]>, properties: string[]) =>
    element.evaluate((node, names) => {
      const computed = getComputedStyle(node)
      return names.map((name) => computed.getPropertyValue(name))
    }, properties)
  const triggerStyles = [
    "width",
    "height",
    "border-radius",
    "border-top-width",
    "background-color",
    "font-size",
    "line-height",
    "padding-inline-start",
  ]
  await expect(framework).toBeVisible()
  expect(await styles(framework, triggerStyles)).toEqual(await styles(language, triggerStyles))

  const panelStyles = ["width", "border-radius", "background-color", "box-shadow"]
  const itemStyles = ["height", "font-size", "line-height", "padding-inline-start"]
  await language.click()
  const languagePanel = drawer.locator(
    '.docs-language-picker [data-slot="navigation-menu-content"]',
  )
  await expect(languagePanel).toBeVisible()
  const expectedPanel = await styles(languagePanel, panelStyles)
  const expectedItem = await styles(
    languagePanel.getByRole("link", { name: "English" }),
    itemStyles,
  )
  await page.reload()
  await page.getByRole("button", { name: "Menu", exact: true }).click()
  await framework.click()
  const frameworkPanel = drawer.locator(
    '[data-docs-switcher="framework"] [data-slot="select-content"]',
  )
  const selected = frameworkPanel.getByRole("option", { name: "SolidJS" })
  await expect(selected).toBeVisible()
  expect(await styles(frameworkPanel, panelStyles)).toEqual(expectedPanel)
  expect(await styles(selected, itemStyles)).toEqual(expectedItem)
  await expect(selected).toHaveAttribute("aria-selected", "true")
})

test("official search follows framework availability", async ({ page }) => {
  await page.goto(new URL(hosts + "?ctx.framework=react", site.url).href)
  await expect(article(page)).toContainText("--framework react")
  const search = page.getByRole("button", { name: /^Search/ }).first()
  await search.click()
  const query = page.getByRole("combobox", { name: "Search query" })
  await query.fill("Next.js native preview")
  const result = page.getByRole("option").filter({ hasText: "Next.js native preview" })
  await expect(result).toHaveCount(0)
  await query.press("Escape")
  await choose(page, "Next.js")
  await expect(article(page)).toContainText("--framework next")
  await search.click()
  await query.fill("Next.js native preview")
  await expect(result.first()).toBeVisible()
})

test("the Site validates reading choices from inline context when dimensions cannot load", async ({
  page,
}) => {
  await page.route("**/dimensions.json", (route) => route.abort())
  await page.goto(new URL(hosts + "?ctx.framework=unknown", site.url).href)
  await expect(article(page)).not.toHaveAttribute("data-docs-preferences")
  await page.getByRole("button", { name: "Search", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeVisible()
  await expect(article(page)).toContainText("Unavailable reading choice: framework=unknown")
  await expect(article(page)).toContainText("--framework solid")
})
