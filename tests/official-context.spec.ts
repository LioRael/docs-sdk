import { expect, test, type Page } from "@playwright/test"
import { resolve } from "node:path"
import { gzipSync } from "node:zlib"
import { readFile } from "node:fs/promises"
import { servePreview } from "../packages/site/src/dev.js"

let site: Awaited<ReturnType<typeof servePreview>>
const hosts = "/framework/hosts/"
const nextPreview = hosts + "next-native-preview/"
const selector = (page: Page) => page.getByRole("combobox", { name: "Framework", exact: true })
const integration = (page: Page) => page.getByRole("combobox", { name: "Integration", exact: true })
const selectedValue = (trigger: ReturnType<Page["getByRole"]>) =>
  trigger.locator('[data-slot="select-value"]')
const article = (page: Page) => page.locator("main")

test.beforeAll(async () => {
  site = await servePreview(resolve("apps/web"), { host: "127.0.0.1", port: 0 })
})
test.afterAll(async () => site?.close())

async function choose(page: Page, value: string) {
  const control = value === "Next.js" || value === "Pure React" ? integration(page) : selector(page)
  await control.click()
  await page.getByRole("option", { name: value, exact: true }).click()
}

for (const activation of ["click", "Enter"]) {
  test(`reading loads a small selector entry and the first ${activation} survives a delayed popup`, async ({
    page,
  }) => {
    await page.goto(new URL("/get-started/introduction/", site.url).href, {
      waitUntil: "networkidle",
    })
    const control = page.getByRole("combobox", { name: "Language", exact: true })
    await expect(control).toBeVisible()
    const scripts = await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .map(({ name }) => new URL(name))
        .filter(({ origin, pathname }) => origin === location.origin && pathname.endsWith(".js"))
        .map(({ pathname }) => pathname),
    )
    // Measure all modules actually downloaded by this route, including dynamic imports.
    const sizes = await Promise.all(
      [...new Set(scripts)].map(
        async (path) => gzipSync(await readFile(resolve("apps/web/dist/site", "." + path))).length,
      ),
    )
    expect(sizes.reduce((sum, size) => sum + size, 0)).toBeLessThan(118 * 1024)
    expect(scripts.length).toBeLessThan(60)

    const previous = await control.elementHandle()
    let release!: () => void
    const pause = new Promise<void>((done) => {
      release = done
    })
    await page.route(/\.js$/, async (route) => {
      await pause
      await route.continue()
    })
    try {
      const loading = page.waitForRequest(/\.js$/)
      if (activation === "click") await control.click()
      else await control.press(activation)
      await loading
      await expect(control).toBeFocused()
    } finally {
      release()
    }
    await expect(page.getByRole("option", { name: "English", exact: true })).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(control).toHaveAttribute("aria-expanded", "false")
    await expect(control).toBeFocused()
    expect(await control.evaluate((node, original) => node === original, previous)).toBe(true)
  })
}

test("the official reading choice selects article, navigation, Markdown and share URL together", async ({
  page,
  browser,
}) => {
  await page.goto(new URL(hosts, site.url).href + "#quick-start")
  const header = page.getByRole("banner")
  await expect(header.getByRole("combobox", { name: "Language", exact: true })).toBeVisible()
  await expect(
    selectedValue(header.getByRole("combobox", { name: "Framework", exact: true })),
  ).toHaveText("SolidJS")
  await expect(integration(page)).toBeHidden()
  await expect(article(page)).toContainText("--framework solid")
  await expect(article(page)).not.toContainText("--framework react")
  await expect(page.getByRole("link", { name: "Next.js native preview", exact: true })).toHaveCount(
    0,
  )

  await choose(page, "React")
  await expect(page).toHaveURL(/ctx\.framework=react#quick-start$/)
  await expect(article(page)).toContainText("--framework react")
  await expect(article(page)).not.toContainText("--framework solid")
  await expect(selector(page)).toBeFocused()
  await expect(selectedValue(integration(page))).toHaveText("Pure React")
  await selector(page).click()
  await expect(page.getByRole("option")).toHaveText(["SolidJS", "React"])
  await page.keyboard.press("Escape")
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
  await expect(selectedValue(selector(page))).toHaveText("React")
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
  await expect(selectedValue(selector(page))).toHaveText("SolidJS")
  await expect(integration(page)).toBeHidden()
})

test("a framework switch transitions changed tokens while keeping the code frame in place", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.goto(new URL("/framework/components/disclosure/tabs/", site.url).href)
  await page.getByRole("button", { name: "Appearance", exact: true }).click()
  await expect(page.getByRole("switch", { name: "Document motion", exact: true })).toHaveCount(0)
  await page.keyboard.press("Escape")
  const usage = page
    .locator("main pre code.language-tsx")
    .filter({ hasText: "import { ContentTabs }" })
  const framework = selector(page)
  await expect(page.locator("main [data-docs-example-ready]").first()).toBeVisible()
  const trace = await page.evaluateHandle(() => {
    const animate = Element.prototype.animate
    const entering: string[] = []
    const exiting: string[] = []
    Element.prototype.animate = function (this: Element, ...args) {
      const frames = args[0]
      if (Array.isArray(frames)) {
        if (this.matches("pre [data-docs-token]") && frames[0]?.opacity === 0)
          entering.push(this.textContent ?? "")
        if (
          this.parentElement?.matches("[data-docs-token-motion-layer]") &&
          frames.at(-1)?.opacity === 0
        )
          exiting.push(this.textContent ?? "")
      }
      return animate.apply(this, args)
    }
    return { entering, exiting }
  })
  const position = () => usage.evaluate((code) => code.closest("pre")!.getBoundingClientRect().top)
  await usage.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }))
  const top = await position()
  const frames = await page.evaluateHandle(() => {
    const positions: number[] = []
    let frame = 0
    let afterPaint = 0
    function sample() {
      // Sample after ResizeObserver has aligned the frame for this render.
      afterPaint = window.setTimeout(() => {
        const usage = Array.from(document.querySelectorAll("main pre code.language-tsx")).find(
          (code) => code.textContent?.includes("import { ContentTabs }"),
        )
        if (usage) positions.push(usage.closest("pre")!.getBoundingClientRect().top)
      })
      frame = requestAnimationFrame(sample)
    }
    frame = requestAnimationFrame(sample)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(afterPaint)
      return positions
    }
  })

  await choose(page, "React")
  await expect(usage).toContainText("@docs-sdk-dev/react/content/client")
  await expect.poll(async () => Math.abs((await position()) - top)).toBeLessThanOrEqual(1)
  const forward = await trace.jsonValue()
  expect(forward.entering).toContain('"@docs-sdk-dev/react/content/client"')
  expect(forward.entering).not.toContain("Reader")

  await choose(page, "SolidJS")
  await expect(usage).toContainText("@docs-sdk-dev/solid/content/choices")
  await expect.poll(async () => Math.abs((await position()) - top)).toBeLessThanOrEqual(1)
  const reverse = await trace.jsonValue()
  expect(reverse.entering).toContain('"@docs-sdk-dev/solid/content/choices"')
  expect(reverse.exiting).toContain('"@docs-sdk-dev/react/content/client"')
  expect(reverse.entering).not.toContain("Reader")
  await expect(page.locator("[data-docs-token-motion-layer]")).toHaveCount(0)
  const samples = await frames.evaluate((stop) => stop())
  expect(samples.length).toBeGreaterThan(1)
  expect(Math.max(...samples.map((y) => Math.abs(y - top)))).toBeLessThanOrEqual(1)
  await frames.dispose()

  await expect(framework).toBeFocused()
  await framework.press("Enter")
  await page.keyboard.press("End")
  await page.keyboard.press("Enter")
  await expect(usage).toContainText("@docs-sdk-dev/react/content/client")
  expect(await trace.jsonValue()).toEqual(reverse)

  await page.emulateMedia({ reducedMotion: "reduce" })
  await choose(page, "SolidJS")
  await expect(usage).toContainText("@docs-sdk-dev/solid/content/choices")
  expect(await trace.jsonValue()).toEqual(reverse)
  await expect(page.locator("[data-docs-token-motion-layer]")).toHaveCount(0)
  await trace.dispose()
})

for (const width of [1440, 390]) {
  test(`Integration clears Framework throughout expansion at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await page.goto(new URL("/zh-CN/framework/overview/", site.url).href)
    const mobile = width === 390
    if (mobile) await page.getByRole("button", { name: "菜单", exact: true }).click()
    const stackSelector = mobile ? ".docs-drawer-dimensions" : ".bar .docs-header-preferences"
    const expandedHeight = mobile ? 104 : 80
    await expect(selector(page)).toBeVisible()
    await expect(integration(page)).toBeHidden()

    const frames = await page.evaluateHandle((selector) => {
      const stack = document.querySelector(selector)!
      const samples: { height: number; gap: number }[] = []
      let frame: number
      function sample() {
        const framework = stack.querySelector('[data-docs-switcher="framework"] [role="combobox"]')
        const integration = stack.querySelector(
          '[data-docs-switcher="integration"]:not([hidden]) [role="combobox"]',
        )
        if (framework && integration) {
          samples.push({
            height: stack.getBoundingClientRect().height,
            gap: integration.getBoundingClientRect().top - framework.getBoundingClientRect().bottom,
          })
        }
        frame = requestAnimationFrame(sample)
      }
      frame = requestAnimationFrame(sample)
      return {
        stop() {
          cancelAnimationFrame(frame)
          return samples
        },
      }
    }, stackSelector)

    await choose(page, "React")
    await expect(integration(page)).toBeVisible()
    await expect(page.locator(stackSelector)).toHaveCSS("height", `${expandedHeight}px`)
    const samples = await frames.evaluate((trace) => trace.stop())
    await frames.dispose()
    expect(samples.some(({ height }) => height < expandedHeight)).toBe(true)
    expect(Math.min(...samples.map(({ gap }) => gap))).toBeGreaterThanOrEqual(0)

    await choose(page, "SolidJS")
    await expect(integration(page)).toBeHidden()
    await expect(selectedValue(selector(page))).toHaveText("SolidJS")
  })
}

test("a narrow viewport retains orthogonal language and framework choices", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(new URL("/zh-CN" + hosts + "?ctx.framework=react&pm=pnpm", site.url).href)
  const menu = page.getByRole("button", { name: "菜单", exact: true })
  await expect(page.getByRole("banner").getByRole("combobox", { name: "Framework" })).toBeHidden()
  await menu.click()
  const drawer = page.getByRole("navigation", { name: "文档导航", exact: true })
  await expect(drawer.getByRole("combobox", { name: "语言", exact: true })).toBeVisible()
  await expect(
    selectedValue(drawer.getByRole("combobox", { name: "Framework", exact: true })),
  ).toHaveText("React")
  await expect(article(page)).toContainText("--framework react")
  await choose(page, "Next.js")
  await expect(article(page)).toContainText("--framework next")
  const location = new URL(page.url())
  expect(location.pathname).toBe("/zh-CN" + hosts)
  expect(location.searchParams.get("pm")).toBe("pnpm")
  expect(location.searchParams.get("ctx.framework")).toBe("react")
  expect(location.searchParams.get("ctx.integration")).toBe("next")
  await page.goto(new URL("/sdk/overview/", site.url).href)
  await page.getByRole("button", { name: "Menu", exact: true }).click()
  await expect(selector(page)).toHaveCount(0)
  await page.goto(new URL(hosts, site.url).href)
  await page.getByRole("button", { name: "Menu", exact: true }).click()
  await expect(selectedValue(selector(page))).toHaveText("SolidJS")
  await expect(integration(page)).toBeHidden()
  await choose(page, "React")
  await expect(selectedValue(integration(page))).toHaveText("Next.js")
  await expect(article(page)).toContainText("--framework next")
  await choose(page, "Pure React")
  await expect(selectedValue(selector(page))).toHaveText("React")
  await expect(article(page)).toContainText("--framework react")
})

test("desktop product changes preserve the remembered framework and independent language", async ({
  page,
}) => {
  await page.goto(new URL(hosts, site.url).href)
  await choose(page, "React")
  await expect(selectedValue(selector(page))).toHaveText("React")
  await expect(article(page)).toContainText("--framework react")
  for (const route of ["/site/authoring/", "/sdk/overview/"]) {
    await page.goto(new URL(route + "?ctx.framework=react&ctx.integration=next", site.url).href)
    await expect(selector(page)).toHaveCount(0)
    await expect(page.getByRole("combobox", { name: "Language", exact: true })).toBeVisible()
  }
  await page.goto(new URL(hosts, site.url).href)
  await expect(selectedValue(selector(page))).toHaveText("React")
  await expect(article(page)).toContainText("--framework react")
})

for (const width of [1440, 390]) {
  test(`Header controls preserve their chevron and alignment at ${width}px`, async ({
    browser,
    page,
  }) => {
    const viewport = { width, height: 844 }
    const initialContext = await browser.newContext({ javaScriptEnabled: false, viewport })
    await page.emulateMedia({ reducedMotion: "reduce" })
    const address = new URL(hosts + "?ctx.framework=react", site.url).href
    // Compare server and enhanced controls with the same font. An optional face can legitimately
    // use the bundled font in one navigation and the local face in another.
    await initialContext.route(/\.woff2$/, (route) => route.abort())
    await page.route(/\.woff2$/, (route) => route.abort())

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
      const preference = (target: Page, dimension: string) =>
        header(target).locator(`[data-docs-switcher="${dimension}"]`)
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
              range.selectNodeContents(
                node.querySelector('[data-slot="edition-choice"], [data-slot="select-value"]') ??
                  node,
              )
              const { y, width, height } = node.getBoundingClientRect()
              const arrow = getComputedStyle(node, "::after")
              return {
                y,
                width: Math.round(width * 10) / 10,
                height,
                labelY: range.getBoundingClientRect().y,
                arrow: arrow.inlineSize,
                content: arrow.content,
              }
            }),
        )

      await expect(adjacentTriggers(page).and(page.locator("button:visible"))).toHaveCount(
        width === 390 ? 1 : 2,
      )
      await initialPage.evaluate(() => document.fonts.ready)
      await page.evaluate(() => document.fonts.ready)

      const initialAdjacent = await geometry(adjacentTriggers(initialPage))
      expect(initialAdjacent).toHaveLength(width === 390 ? 1 : 2)
      const enhancedAdjacent = await geometry(adjacentTriggers(page))
      expect(enhancedAdjacent).toHaveLength(initialAdjacent.length)
      for (const [index, { width: initialWidth, ...initial }] of initialAdjacent.entries()) {
        const { width: enhancedWidth, ...enhanced } = enhancedAdjacent[index]!
        expect(enhanced).toEqual(initial)
        // Native summary and button text shaping can round the product wordmark differently.
        expect(Math.abs(enhancedWidth - initialWidth)).toBeLessThanOrEqual(3)
      }
      for (const [dimension, trigger] of [
        ["framework", selector(page)],
        ["integration", integration(page)],
      ] as const) {
        const server = preference(initialPage, dimension)
        const fallback = server.locator(".docs-preference-fallback")
        await expect(fallback).toBeVisible()
        await expect(trigger).toBeVisible()
        const initial = await geometry(fallback)
        expect(initial).toMatchObject([{ arrow: "13px", content: '""' }])
        expect(await geometry(trigger)).toEqual(initial)
        // A generated chevron can have the correct size but still be clipped by the row.
        const { reserved, needed, mask } = await fallback.evaluate((control) => {
          const bounds = control.getBoundingClientRect()
          const valueRow = control.querySelector("li")!.getBoundingClientRect()
          const arrow = getComputedStyle(control, "::after")
          const style = getComputedStyle(control)
          return {
            reserved: bounds.right - valueRow.right,
            needed: parseFloat(arrow.width) + parseFloat(style.paddingRight),
            mask: arrow.maskImage,
          }
        })
        expect(mask).not.toBe("none")
        expect(reserved).toBeGreaterThanOrEqual(needed)

        const enhanced = preference(page, dimension)
        await expect(enhanced.locator(".docs-preference-fallback")).toBeHidden()
        const hostGeometry = (target: ReturnType<Page["locator"]>) =>
          target.evaluate((node) => {
            const { y, width, height } = node.getBoundingClientRect()
            return { y, width, height }
          })
        expect(await hostGeometry(enhanced)).toEqual(await hostGeometry(server))
      }
    } finally {
      await initialContext.close()
    }
  })
}

for (const width of [1440, 390]) {
  test(`conditional dimensions animate their row in both directions at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto(new URL(hosts, site.url).href)
    if (width === 390) await page.getByRole("button", { name: "Menu", exact: true }).click()
    const stack = page.locator(width === 390 ? ".docs-drawer-dimensions" : ".bar")
    await expect(stack).toBeVisible()
    await stack.evaluate((element) => {
      element.addEventListener("transitionrun", (event) => {
        if (
          event.target === element &&
          event instanceof TransitionEvent &&
          event.propertyName === "grid-template-rows"
        )
          document.body.dataset.animatedRows = String(
            Number(document.body.dataset.animatedRows ?? 0) + 1,
          )
      })
    })
    await choose(page, "React")
    await expect(integration(page)).toBeVisible()
    await expect(page.locator("body")).toHaveAttribute("data-animated-rows", "1")
    await expect(stack).toHaveCSS(
      "grid-template-rows",
      width === 390 ? "32px 36px 36px" : "48px 44px 36px 80px 32px",
    )
    await choose(page, "SolidJS")
    await expect(integration(page)).toBeHidden()
    await expect(page.locator("body")).toHaveAttribute("data-animated-rows", "2")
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
    await expect(page.locator(".docs-product-sections a").first()).toBeVisible()
    // Start the delay after the text participates in layout. A preload can request the font
    // before its optional display period starts.
    await dimensions()
    await new Promise<void>((done) => setTimeout(done, 250))
    const initial = await dimensions()
    resume()
    await page.evaluate(() => document.fonts.ready)
    await expect(selector(page)).toBeVisible()
    const settled = await dimensions()
    expect(settled).toHaveLength(initial.length)
    for (const [index, box] of settled.entries())
      for (const [axis, value] of box.entries())
        expect(Math.abs(value - initial[index]![axis]!)).toBeLessThan(2.5)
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
    const enhanced = await read()
    expect(enhanced.visible).toBe(true)
    expect(Math.abs(enhanced.scroll - initial.scroll)).toBeLessThanOrEqual(1)
  } finally {
    resume()
  }
})

test("refreshing an explicit framework URL serves its own first frame", async ({ page }) => {
  await page.route(/\/assets\/client-[^/]+\.js$/, (route) => route.abort())
  const route = "/framework/components/disclosure/tabs/?ctx.framework=react"
  await page.goto(new URL(route, site.url).href)
  const fallback = (name: string) =>
    page.locator(
      `.docs-header-preferences [data-docs-switcher="${name}"] .docs-preference-fallback`,
    )
  for (const [axis, label, selected] of [
    ["framework", "Framework", "React"],
    ["integration", "Integration", "Pure React"],
  ]) {
    const firstPaint = fallback(axis!)
    await expect(firstPaint.locator(".islands-dimension-label")).toHaveText(label!)
    await expect(firstPaint.locator(".islands-dimension-label svg")).toBeVisible()
    await expect(firstPaint.locator('[data-slot="edition-choice"]')).toHaveText(selected!)
  }
  await expect(article(page)).toContainText("@docs-sdk-dev/react/content/client")
  await expect(article(page).locator("[data-docs-example-prerender]")).toContainText(
    "Browse the published guide.",
  )
  await page.reload()
  for (const [axis, label, selected] of [
    ["framework", "Framework", "React"],
    ["integration", "Integration", "Pure React"],
  ]) {
    const firstPaint = fallback(axis!)
    await expect(firstPaint.locator(".islands-dimension-label")).toHaveText(label!)
    await expect(firstPaint.locator(".islands-dimension-label svg")).toBeVisible()
    await expect(firstPaint.locator('[data-slot="edition-choice"]')).toHaveText(selected!)
  }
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

  let release!: () => void
  const hold = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route("**/__docs-context/*.html", async (route) => {
    await hold
    await route.continue()
  })
  try {
    await choose(page, "Next.js")
    await search.click()
    await query.fill("Next.js native preview")
    await expect(article(page)).toContainText("--framework react")
    await expect(page.getByRole("option", { name: /Sandbox Preview/ })).toBeVisible()
    await expect(result).toHaveCount(0)

    release()
    await expect(article(page)).toContainText("--framework next")
    await expect(result.first()).toBeVisible()
  } finally {
    release()
  }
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
