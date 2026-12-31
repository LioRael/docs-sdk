import { test, expect, type Locator, type Page } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { extname, resolve } from "node:path"

const origin = "http://localhost"
const output = process.env.DOCS_OFFICIAL_TEST_OUTPUT ?? "apps/web/dist/site"
const contentTypes: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".md": "text/markdown",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
}

test("the official Mark landing keeps text still while Silk fills the second island", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 900 })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await openSite(page, "/")
  const hero = page.locator(".landing-hero")
  await expect(hero).not.toHaveAttribute("data-landing-entering")
  for (const { width, height } of [
    { width: 1024, height: 768 },
    { width: 1440, height: 900 },
    { width: 1920, height: 900 },
    { width: 1920, height: 1080 },
    { width: 2560, height: 1440 },
  ]) {
    await page.setViewportSize({ width, height })
    await expect(hero).toHaveAttribute("data-layout", "mark")
    const art = await hero.locator(".landing-art").boundingBox()
    const intro = await hero.locator(".landing-center").boundingBox()
    if (!art || !intro) throw new Error("Missing Mark islands")
    expect(art.height).toBeCloseTo(height - 12, 0)
    expect(art.height).toEqual(intro.height)
    expect(art.x - intro.x - intro.width).toBeCloseTo(6, 0)
    expect(art.x + art.width).toBeCloseTo(width - 6, 0)
  }
  await expect(hero.getByRole("link", { name: "Playground" })).toHaveAttribute(
    "href",
    "/playground/",
  )
  await page.reload()
  await expect(hero.locator(".landing-center")).toHaveCSS("animation-name", "none")
})

test("Quick Start tab labels stay still while the hover background fades in and out", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openSite(page, "/get-started/quick-start/")
  const list = page.locator("#goal").getByRole("tablist")
  const label = list.getByRole("tab", { name: "Site (static)", exact: true })
  await expectStableHover(
    page,
    list,
    label,
    list.getByRole("tab", { name: "Framework", exact: true }),
  )
})

test("navigation and outline labels stay still when another link fades in and out", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openSite(page, "/get-started/quick-start/")
  const header = page.locator(".bar .docs-product-sections")
  const outline = page.locator(".outline [data-docs-toc]")
  await expect(outline).toHaveAttribute("data-range-active", "")
  for (const list of [header, outline]) {
    const links = list.getByRole("link")
    await expectStableHover(page, list, links.first(), links.last())
  }
})

test("the outline hover slides independently across visible headings", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await openSite(page, "/get-started/quick-start/")
  const outline = page.locator(".outline [data-docs-toc]")
  await expect(outline).toHaveAttribute("data-range-active", "")
  const range = outline.locator(":scope > .islands-outline-range")
  const links = outline.getByRole("link")
  const first = links.first()
  const second = links.nth(1)
  const marker = outline.locator(":scope > .islands-hover-indicator")
  await first.hover()
  await expect(marker).toHaveCSS("opacity", "1")
  await expect(marker).toHaveCSS("background-image", /linear-gradient/)
  await expect(first).toHaveCSS("background-image", "none")
  const start = (await marker.boundingBox())!.y
  const end = (await second.boundingBox())!.y
  const originalRange = await range.boundingBox()

  // Slow only the marker's transition and sample its actual geometry at the midpoint.
  await marker.evaluate((node) => node.style.setProperty("transition-duration", "5s"))
  await second.hover()
  await expect(marker).toHaveCount(1)
  const middle = await marker.evaluate((node) => {
    const slide = node
      .getAnimations()
      .find(
        (motion): motion is CSSTransition =>
          motion instanceof CSSTransition && motion.transitionProperty === "top",
      )
    if (!slide) throw new Error("Expected a TOC hover slide")
    slide.pause()
    slide.currentTime = Number(slide.effect!.getTiming().duration) / 2
    return node.getBoundingClientRect().top
  })
  expect(middle).toBeGreaterThan(Math.min(start, end) + 1)
  expect(middle).toBeLessThan(Math.max(start, end) - 1)
  await expect(second).toHaveCSS("background-image", "none")
  expect(await range.boundingBox()).toEqual(originalRange)

  await page.emulateMedia({ reducedMotion: "reduce" })
  await expect(marker).not.toHaveAttribute("data-visible", "")
})

async function expectStableHover(page: Page, list: Locator, label: Locator, target: Locator) {
  await expect(label).toBeVisible()
  await list.evaluate(async (node) => {
    node.scrollIntoView({ block: "center", behavior: "instant" })
    await document.fonts.ready
  })
  await page.mouse.move(4, 4)
  const before = await label.screenshot()
  const marker = list.locator(":scope > .islands-hover-indicator")
  const bounds = await target.boundingBox()
  // The first pointer entry mounts the marker, so it may have no starting opacity.
  await target.hover()
  await expect(marker).toHaveCSS("opacity", "1")
  expect(await label.screenshot()).toEqual(before)
  await page.mouse.move(4, 4)
  await expect(marker).toHaveCSS("opacity", "0")
  // Hold the fade midway so even a slow screenshot captures the composited state.
  await marker.evaluate((node) => node.style.setProperty("transition-duration", "10s", "important"))
  const checkFade = async () => {
    await marker.evaluate((node) => {
      const fade = node
        .getAnimations()
        .find(
          (animation) =>
            animation instanceof CSSTransition && animation.transitionProperty === "opacity",
        )
      if (!fade) throw new Error("Expected a hover fade")
      fade.pause()
      fade.currentTime = Number(fade.effect!.getTiming().duration) / 2
    })
    expect(await target.boundingBox()).toEqual(bounds)
    expect(await label.screenshot()).toEqual(before)
    await marker.evaluate((node) => node.getAnimations().forEach((animation) => animation.finish()))
  }
  await target.hover()
  await expect(marker).toHaveAttribute("data-visible", "")
  await checkFade()
  await page.mouse.move(4, 4)
  await checkFade()
  await marker.evaluate((node) => node.style.removeProperty("transition-duration"))
  expect(await label.screenshot()).toEqual(before)
}

test("Mark and Silk transition to Quick Start navigation and article", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.addInitScript(() => {
    window.addEventListener("pagereveal", (event) => {
      void (event as PageRevealEvent).viewTransition?.ready.then(
        () => {
          const snapshots = document
            .getAnimations()
            .flatMap((animation) =>
              animation.effect instanceof KeyframeEffect ? [animation.effect.pseudoElement] : [],
            )
          document.documentElement.dataset.transitionSnapshots = JSON.stringify(snapshots)
        },
        () => {},
      )
    })
  })
  await openSite(page, "/")
  await page.getByRole("link", { name: "Read the docs", exact: true }).click()
  await expect(page).toHaveURL(origin + "/get-started/quick-start/")
  const root = page.locator("html")
  await expect(root).toHaveAttribute("data-transition-snapshots", /docs-entry/)
  const snapshots: unknown = JSON.parse(
    (await root.getAttribute("data-transition-snapshots")) ?? "[]",
  )
  for (const region of ["navigation", "article"]) {
    for (const frame of ["old", "new"]) {
      expect(snapshots).toContain(`::view-transition-${frame}(docs-entry-${region})`)
    }
  }
})

async function serveSite(page: Page) {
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
}

async function openSite(page: Page, path: string) {
  await serveSite(page)
  await page.goto(origin + path)
}

test("first paint preserves the article layout while controls load", async ({ page }) => {
  await serveSite(page)
  const cases = [
    {
      width: 1440,
      path: "/get-started/quick-start/",
      anchor: "#task-heading",
      ready: "#goal [role=tablist]:not([inert])",
    },
    {
      width: 390,
      path: "/get-started/introduction/",
      anchor: "#main > .article-lead",
      ready: "[data-docs-appearance-select]:not([hidden]) [data-slot=select-trigger]",
    },
    {
      width: 1440,
      path: "/framework/hosts/?ctx.framework=solid&pm=pnpm",
      anchor: "#compose-a-document",
      ready:
        ".docs-tabs[data-docs-package-install]:not([data-docs-tab-preview]) [role=tab][aria-selected=true]",
    },
    {
      width: 390,
      path: "/zh-CN/framework/hosts/#match-project",
      anchor: "#compose-a-document",
      ready: ".docs-project-guide [role=combobox]",
    },
    ...[1440, 390].map((width) => ({
      width,
      path: width === 390 ? "/zh-CN/site/tutorial/" : "/site/tutorial/",
      anchor: "#links",
      ready: ".docs-tutorial .tutorial-document",
    })),
    {
      width: 1440,
      path: "/framework/components/disclosure/tabs/?ctx.framework=react",
      anchor: ".bar .search",
      ready: '.bar [data-docs-switcher="integration"] [role=combobox]',
    },
    {
      width: 390,
      path: "/framework/components/disclosure/tabs/?ctx.framework=react",
      anchor: "#installation",
      ready: "#interactive-preview [data-docs-mounted] [data-docs-component-root]:not(:empty)",
    },
  ]
  for (const { width, path, anchor, ready } of cases) {
    await page.setViewportSize({ width, height: 900 })
    let release!: () => void
    const modules = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route("**/*.js", async (route) => {
      await modules
      await route.fallback()
    })
    const landmark = page.locator(anchor).first()
    let initial
    try {
      await page.goto(origin + path, { waitUntil: "commit" })
      await expect(landmark).toBeVisible()
      await page.waitForFunction(
        () => performance.getEntriesByName("first-contentful-paint").length > 0,
      )
      await page.evaluate(() => document.fonts.ready)
      initial = await page.evaluateHandle((selector) => {
        // Hydration can replace the heading. Track the visible landmark on each frame.
        const bounds = () =>
          document.querySelector(selector)?.getBoundingClientRect() ?? new DOMRect()
        const { x, y, width, height } = bounds()
        const box = { x, y, width, height }
        let frame = 0
        let moved: typeof box | undefined
        const measure = () => {
          const next = bounds()
          if (next.x !== x || next.y !== y || next.width !== width || next.height !== height)
            moved ??= { x: next.x, y: next.y, width: next.width, height: next.height }
          frame = requestAnimationFrame(measure)
        }
        measure()
        return () => {
          cancelAnimationFrame(frame)
          return { box, moved }
        }
      }, anchor)
    } finally {
      release()
    }
    await page.waitForLoadState("load")
    await page.unroute("**/*.js")
    await expect(page.locator(ready).first()).toBeAttached()
    await page.evaluate(() => document.fonts.ready)
    const { box, moved } = await initial.evaluate((stop) => stop())
    await initial.dispose()
    expect(moved ?? (await landmark.boundingBox()), path).toEqual(box)
    if (path.includes("pm=pnpm")) await expect(page.locator(ready).first()).toHaveText("pnpm")
    if (anchor === "#installation")
      await expect(page.locator("#interactive-preview > [data-docs-example-fallback]")).toBeHidden()
  }
})

for (const width of [390, 1440]) {
  test(`the Islands sidebar shows and expands a nested group at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.emulateMedia({ reducedMotion: "reduce" })
    await openSite(page, "/reference/cli/")
    const mobile = width < 760
    if (mobile) await page.getByRole("button", { name: "Menu", exact: true }).click()
    const sidebar = page.locator(mobile ? ".sidebar .nav-mobile" : ".sidebar .nav-desktop")
    const trigger = sidebar.getByRole("button", { name: "CLI commands", exact: true })
    const catalog = sidebar.getByRole("link", { name: "Command catalog", exact: true })
    const chevron = () => trigger.evaluate((node) => getComputedStyle(node, "::after").rotate)
    await expect(trigger).toHaveAttribute("aria-expanded", "false")
    await expect(catalog).toBeHidden()
    expect(await chevron()).toBe("-90deg")

    await trigger.focus()
    await trigger.press("Enter")
    await expect(trigger).toHaveAttribute("aria-expanded", "true")
    await expect(catalog).toBeVisible()
    expect(await chevron()).toBe("0deg")
    const branch = sidebar
      .locator(".nav-folder > [data-slot=collapsible] > [data-slot=collapsible-panel] > div")
      .filter({ hasText: "Command catalog" })
    expect(await branch.evaluate((node) => getComputedStyle(node, "::before").width)).toBe("1px")
    expect((await catalog.boundingBox())!.x).toBeGreaterThan((await trigger.boundingBox())!.x)

    await trigger.press("Space")
    await expect(trigger).toHaveAttribute("aria-expanded", "false")
    await expect(catalog).toBeHidden()
  })

  test(`the official sidebar scrolls through every public API entry at ${width}px`, async ({
    page,
  }) => {
    const manifest = JSON.parse(await readFile(resolve(output, "manifest.json"), "utf8")) as {
      documents: {
        route: string
        identity: { dimensions: Record<string, string> }
        origin?: { collection?: string }
      }[]
    }
    const routes = manifest.documents
      .filter(
        (document) =>
          document.origin?.collection === "reference/api" &&
          document.identity.dimensions.locale === "en",
      )
      .map((document) => document.route)
      .sort()

    await page.setViewportSize({ width, height: 844 })
    await page.emulateMedia({ reducedMotion: "reduce" })
    await openSite(page, "/sdk/sdk-validation/")
    await expect(page.locator('link[data-docs-page-style^="sidebar-"]')).toHaveCount(1)
    const mobile = width < 760
    const menu = page.getByRole("button", { name: "Menu", exact: true })
    const sidebar = page.locator(mobile ? ".sidebar .nav-mobile" : ".sidebar .nav-desktop")
    const group = sidebar.locator(".nav-folder").filter({ hasText: "Public package entries" })
    const trigger = group.getByRole("button", { name: "Public package entries", exact: true })
    if (mobile) await menu.click()
    await trigger.click()
    await expect(trigger).toHaveAttribute("aria-expanded", "true")

    const links = group.getByRole("link")
    const scrollRoot = page.locator(mobile ? ".docs-mobile-menu-panel > div" : ".sidebar")
    await expect(links).toHaveCount(routes.length)
    await expect(group.locator("li[data-docs-nav-key] > a")).toHaveCount(0)
    const ordered = await links.evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("href")!),
    )
    expect([...ordered].sort()).toEqual(routes)

    for (const index of [Math.floor(ordered.length / 2), ordered.length - 1]) {
      const link = links.nth(index)
      await scrollRoot.hover()
      const initialScroll = await scrollRoot.evaluate((node) => node.scrollTop)
      await page.mouse.wheel(0, 520)
      await expect
        .poll(() => scrollRoot.evaluate((node) => node.scrollTop))
        .toBeGreaterThan(initialScroll)
      await link.scrollIntoViewIfNeeded()
      await expect(link).toBeInViewport()
      await link.click()
      await expect(page).toHaveURL(origin + ordered[index])
      if (mobile) await menu.click()
      await expect(trigger).toHaveAttribute("aria-expanded", "true")
      await expect(links).toHaveCount(routes.length)
      await expect(links.nth(index)).toHaveAttribute("aria-current", "page")
    }
  })

  test(`the landing page fits one screen and opens Quick Start at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.emulateMedia({ reducedMotion: "reduce" })
    await openSite(page, "/")
    await expect(page.locator(".landing > *")).toHaveCount(1)
    await expect(page.locator(".landing > .landing-hero")).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(844)
    await expect(
      page.getByRole("heading", { name: "Docs SDK", exact: true, level: 1 }),
    ).toBeVisible()
    const mobile = width < 760
    const preview = page.locator(".landing-art")
    await expect(preview).toBeVisible()
    await expect(preview.locator("canvas")).toHaveCount(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    const islands = page.locator(".landing-hero > :visible")
    expect((await islands.first().boundingBox())?.y).toBe(6)
    const landingBoxes = await islands.evaluateAll((nodes) =>
      nodes.map((node) => {
        const { x, y, width, height } = node.getBoundingClientRect()
        return [x, y, width, height]
      }),
    )
    expect(landingBoxes.length).toBe(2)
    expect(landingBoxes[1][mobile ? 1 : 0]).toBeGreaterThan(landingBoxes[0][mobile ? 1 : 0])
    await expect(preview).toBeVisible()
    await page.getByRole("link", { name: "Read the docs", exact: true }).click()
    await expect(page).toHaveURL(origin + "/get-started/quick-start/")
    await expect(
      page.getByRole("heading", { name: "Quick Start", exact: true, level: 1 }),
    ).toBeVisible()
    await page.goBack()
    await expect(page.locator(".landing-hero")).toBeVisible()
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })

  test(`rapid component navigation retains the framework picker at ${width}px`, async ({
    page,
  }) => {
    const components = "/framework/components/"
    await page.setViewportSize({ width, height: 844 })
    await openSite(page, components + "code/package-install/")
    const mobile = width < 760
    if (mobile) await page.getByRole("button", { name: "Menu", exact: true }).click()
    const picker = page.getByRole("combobox", { name: "Framework", exact: true })
    await expect(picker).toBeVisible()
    const active = await picker.elementHandle()
    const product = page
      .getByRole("banner")
      .getByRole("combobox", { name: "Docs Framework product" })
    const activeProduct = await product.elementHandle()
    const language = page.locator('header [data-docs-nav="language"] [data-slot="select-trigger"]')
    const activeLanguage = mobile ? undefined : await language.elementHandle()
    await page.route(origin + components + "**", async (route) => {
      if (route.request().headers().accept === "text/html")
        await new Promise((resolve) =>
          setTimeout(resolve, route.request().url().includes("/steps/") ? 300 : 60),
        )
      await route.fallback()
    })
    await page.evaluate((base) => {
      const choose = (path: string) => {
        document.querySelector<HTMLAnchorElement>(`.sidebar a[href="${base}${path}"]`)!.click()
      }
      choose("content/steps/")
      setTimeout(() => choose("disclosure/tabs/"), 30)
    }, components)
    await expect(page.getByRole("heading", { level: 1, name: "Tabs", exact: true })).toBeVisible()
    if (mobile) await page.getByRole("button", { name: "Menu", exact: true }).click()
    expect(await picker.evaluate((element, previous) => element === previous, active)).toBe(true)
    expect(await product.evaluate((element, previous) => element === previous, activeProduct)).toBe(
      true,
    )
    if (activeLanguage)
      expect(
        await language.evaluate((element, previous) => element === previous, activeLanguage),
      ).toBe(true)
  })
}

for (const width of [390, 1440]) {
  test(`the official product switcher keeps the existing combined presentation at ${width}px`, async ({
    browser,
  }) => {
    for (const javaScriptEnabled of [false, true]) {
      const context = await browser.newContext({
        javaScriptEnabled,
        viewport: { width, height: 844 },
      })
      try {
        const page = await context.newPage()
        await openSite(page, "/get-started/introduction/")
        for (const [route, product] of [
          ["/get-started/introduction/", "Site"],
          ["/get-started/installation/", "Site"],
          ["/framework/overview/", "Framework"],
          ["/sdk/overview/", "SDK"],
        ]) {
          await page.goto(origin + route)
          const name = "Docs " + product + " product"
          const header = page.getByRole("banner")
          const trigger = javaScriptEnabled
            ? header.getByRole("combobox", { name, exact: true })
            : header.locator(".docs-product-brand [data-docs-products-fallback] summary").first()
          await expect(header.locator("[data-docs-resume-product]")).toBeHidden()
          await expect(trigger).toBeVisible()
          await expect(trigger).toHaveAccessibleName(name)
          await expect(trigger).toHaveText(product)
          await expect(trigger).toHaveAttribute("data-docs-product-prefix", "Docs")
          expect(await trigger.evaluate((node) => getComputedStyle(node, "::before").content)).toBe(
            '"Docs"',
          )
        }
      } finally {
        await context.close()
      }
    }
  })
}

test("the brand menu uses keyboard navigation and follows the current product through history", async ({
  page,
}) => {
  await openSite(page, "/get-started/introduction/?ctx.framework=react")
  const trigger = page.getByRole("combobox", { name: "Docs Site product" })
  await expect(trigger).toHaveText("Site")
  await expect(trigger).toHaveAttribute("data-docs-product-prefix", "Docs")
  await trigger.evaluate((node) => {
    const measure = new MutationObserver(() => {
      if (node.hasAttribute("data-select-resizing")) {
        node.setAttribute("data-tested-width-transition", "")
        measure.disconnect()
      }
    })
    measure.observe(node, { attributes: true, attributeFilter: ["data-select-resizing"] })
  })
  await trigger.focus()
  await trigger.press("ArrowDown")
  const popup = page.locator('.docs-product-brand [data-slot="select-content"]')
  const items = popup.getByRole("option")
  await expect(items).toHaveCount(3)
  await expect(items.first()).toHaveAccessibleName("Docs Site")
  await expect(items.first()).toHaveAttribute("aria-selected", "true")
  await expect(trigger).toHaveAttribute(
    "aria-activedescendant",
    (await items.first().getAttribute("id"))!,
  )
  await page.keyboard.press("Escape")
  await expect(popup).toBeHidden()
  await expect(trigger).toBeFocused()

  await trigger.press("ArrowDown")
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/framework\/overview\/\?ctx\.framework=react$/)
  const framework = page.getByRole("combobox", { name: "Docs Framework product" })
  const sections = page.getByRole("navigation", { name: "Documentation sections" })
  await expect(framework.locator('[data-slot="select-value"]')).toHaveText("Framework")
  await expect(framework).toHaveAttribute("data-docs-product-prefix", "Docs")
  await expect(framework).toHaveAttribute("data-tested-width-transition", "")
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
  await expect(trigger).toHaveText("Site")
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
  const sections = drawer.getByRole("navigation", { name: "Documentation sections" })
  await expect(sections).toBeVisible()
  const rows = await sections
    .getByRole("link")
    .evaluateAll((links) => links.map((link) => link.getBoundingClientRect().top))
  expect(rows.length).toBeGreaterThan(1)
  expect(new Set(rows).size).toBe(1)
  await expect(drawer.getByRole("combobox", { name: "Docs SDK product" })).toBeHidden()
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
  await expect(example.getByRole("combobox", { name: "Example source" })).toHaveText(
    "framework-tabs.solid.tsx",
  )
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
  await page.setViewportSize({ width: 1440, height: 850 })
  await openSite(page, "/framework/overview/")
  const trigger = page.locator(".bar .search [data-slot=dialog-trigger]")
  const triggerLabel = await trigger.locator(".search-label-wide").textContent()
  expect(triggerLabel).toBeTruthy()
  await page.getByRole("button", { name: "Search", exact: true }).click()
  const dialog = page.locator(".islands-search-dialog[data-open]")
  await dialog.waitFor()
  await expect(trigger.locator(".search-label-wide")).toHaveText(triggerLabel!)
  const scope = page.getByRole("combobox", { name: "Search product" })
  await expect(scope).toHaveText("Docs Framework")
  const emptyHeight = await dialog.evaluate((node) => (node as HTMLElement).offsetHeight)
  const query = page.getByRole("combobox", { name: "Search query" })
  await query.fill("documentation lock")
  const outside = page
    .getByRole("option")
    .filter({ hasText: "Resolve installed documentation with Linker" })
  await expect(outside).toHaveCount(0)
  await scope.click()
  await page.getByRole("option", { name: "All products", exact: true }).click()
  await expect(scope).toHaveText("All products")
  await expect(outside.first()).toBeVisible()
  const height = () => dialog.evaluate((node) => (node as HTMLElement).offsetHeight)
  await expect.poll(height).toBeGreaterThan(emptyHeight)
  await query.fill("")
  await expect.poll(height).toBe(emptyHeight)
})

test("Islands search keeps both filter controls inside the panel after switching to all products", async ({
  page,
}) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 850 })
    await openSite(page, "/zh-CN/framework/components/navigation/dimension-picker/")
    await page.getByRole("button", { name: "搜索", exact: true }).click()
    const dialog = page.locator(".islands-search-dialog[data-open]")
    const scope = dialog.locator(".islands-search-product [role=combobox]")
    const section = dialog.locator('.search-section button[role="combobox"]')
    const sectionWidth = () => section.evaluate((node) => node.getBoundingClientRect().width)
    const allSectionsWidth = await sectionWidth()
    await section.evaluate((node) => {
      const observer = new MutationObserver(() => {
        if (!(node as HTMLElement).hasAttribute("data-select-resizing")) return
        node.setAttribute("data-test-section-resized", "")
        observer.disconnect()
      })
      observer.observe(node, { attributeFilter: ["data-select-resizing"] })
    })
    await section.click()
    await page.getByRole("option", { name: "组件", exact: true }).click()
    await expect(section).toHaveText("组件")
    await expect(section).toHaveAttribute("data-test-section-resized", "")
    await expect.poll(sectionWidth).toBeLessThan(allSectionsWidth)
    await scope.click()
    await page.getByRole("option", { name: "所有产品", exact: true }).click()
    await expect(scope).toHaveText("所有产品")
    const collapsed = dialog.locator(".search-section[data-collapsed]")
    await expect(collapsed).toHaveCSS("block-size", "0px")
    await expect
      .poll(() =>
        dialog.evaluate((panel) => {
          const footer = panel.querySelector(".search-filters")!.getBoundingClientRect()
          return [
            ...panel.querySelectorAll(".search-filters [role=combobox]:not([inert] *)"),
          ].every((item) => {
            const box = item.getBoundingClientRect()
            return (
              box.height > 0 &&
              box.bottom <= footer.bottom - 8 &&
              footer.bottom <= panel.getBoundingClientRect().bottom + 1
            )
          })
        }),
      )
      .toBe(true)
  }
})

test("Islands search keeps its width and renders result details on desktop and mobile", async ({
  page,
}) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 850 })
    await openSite(page, "/zh-CN/framework/components/content/table/")
    await page.getByRole("button", { name: "搜索", exact: true }).click()
    const dialog = page.locator(".islands-search-dialog[data-open]")
    const input = dialog.locator('[data-slot="command-input"]')
    const list = dialog.locator('[data-slot="command-list"]')
    const results = list.locator('[data-slot="command-item"]')
    const mobile = width === 390
    const frame = mobile ? dialog.locator('[data-slot="command"]') : dialog
    const size = () => frame.evaluate((node) => [node.clientWidth, node.clientHeight])
    await expect(input).toBeFocused()
    const [emptyWidth, emptyHeight] = await size()

    await input.fill("table")
    await expect(results.first()).toBeVisible()
    await expect.poll(async () => (await size())[1]).toBeGreaterThan(emptyHeight + 80)
    await expect(list).toHaveCSS("padding", mobile ? "0px 12px 16px" : "0px 16px")
    await expect(results.nth(1)).toHaveCSS("margin-block-start", mobile ? "2px" : "4px")
    await expect(results.first().locator('[data-search="category"]')).toHaveText("Docs Framework")
    await expect(results.first().locator('[data-search="snippet"]')).toHaveCSS(
      "-webkit-line-clamp",
      mobile ? "2" : "1",
    )
    await expect.poll(async () => (await size())[0]).toBe(emptyWidth)

    await input.fill("目录")
    await expect(results.first()).toBeVisible()
    await expect.poll(async () => (await size())[1]).toBeGreaterThan(emptyHeight + 80)
    await input.fill("qqqqqqzxzx")
    await expect(results).toHaveCount(0)
    await expect.poll(size).toEqual([emptyWidth, emptyHeight])
    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
  }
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
  await expect(page.getByRole("combobox", { name: "Docs Site product" })).toBeVisible()
  await expect(page.getByRole("banner").getByRole("combobox", { name: "Framework" })).toHaveCount(0)

  await page.goto(origin + "/framework/hosts/")
  await expect(
    page
      .getByRole("combobox", { name: "Framework", exact: true })
      .locator('[data-slot="select-value"]'),
  ).toHaveText("SolidJS")
})

test("a reading agent can discover the product menu and follow a published product link", async ({
  page,
}) => {
  await openSite(page, "/get-started/introduction/?agent=1")
  await expect(page.getByRole("combobox", { name: "Docs Site product" })).toBeVisible()
  await expect(page.getByRole("combobox", { name: "Language", exact: true })).toBeVisible()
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
  await expect(page.getByRole("combobox", { name: "Docs Framework product" })).toBeVisible()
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
  const trigger = header.getByRole("combobox", { name: "Language", exact: true })
  await trigger.press("Enter")
  const popup = header.locator('.docs-language-picker [data-slot="select-content"]')
  const options = popup.getByRole("option")
  await expect(options).toHaveCount(2)
  const selected = popup.getByRole("option", { name: "English", exact: true })
  await expect(selected).toHaveAttribute("aria-selected", "true")
  await expect(header.locator('.docs-language-picker details a[lang="zh-CN"]')).toHaveAttribute(
    "href",
    "/zh-CN/get-started/installation/",
  )
  const rowGap = await options.evaluateAll(
    ([first, second]) =>
      second!.getBoundingClientRect().top - first!.getBoundingClientRect().bottom,
  )
  expect(rowGap).toBeLessThanOrEqual(2)
  await trigger.press("Escape")
  await expect(trigger).toBeFocused()
  await expect(popup).toBeHidden()
  await trigger.press("Enter")
  await popup.getByRole("option", { name: /中文/ }).click()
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
  await page.getByRole("option", { name: "React", exact: true }).click()
  await page.getByRole("combobox", { name: "Integration", exact: true }).click()
  await page.getByRole("option", { name: "Next.js", exact: true }).click()
  await expect(main).toContainText("--framework next")
  await framework.click()
  await page.getByRole("option", { name: "SolidJS", exact: true }).click()
  await expect(main).toContainText("--framework solid")
  await main.getByRole("link", { name: "在服务端渲染指南", exact: true }).click()
  await expect(page).toHaveURL(/\/zh-CN\/framework\/rendering\/.*#render-a-guide-on-the-server$/)
  await expect(main.locator("#render-a-guide-on-the-server")).toHaveText("在 Solid 服务端渲染文档")
  await main.getByRole("link", { name: "构建自定义文档布局", exact: true }).click()
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("构建自定义文档布局")
  await expect(main.locator("#attach-an-outline")).toHaveText("跟踪嵌套滚动面板中的页内目录")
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
  const task = page.locator("main pre:visible")
  await expect(task).toContainText("保留已有版本、路由和项目指引")
  await expect(task).toContainText("优先使用现有的 product-docs")
  await expect(task).not.toContainText("npx skills")
  await expect(task).not.toContainText("AGENTS.md")
  await expect(task).toContainText("docs build --ssr")

  const header = page.getByRole("banner")
  await expect(header.getByRole("combobox", { name: "语言", exact: true })).toBeHidden()
  await expect(page.getByRole("main").locator('[data-slot^="edition"]')).toHaveCount(0)
  const drawer = page.getByRole("navigation", { name: "文档导航", exact: true })
  await drawer.getByRole("button", { name: "菜单", exact: true }).click()
  const trigger = drawer.getByRole("combobox", { name: "语言", exact: true })
  await expect(trigger).toHaveCSS("height", "32px")
  await trigger.click()
  const popup = drawer.locator('.docs-language-picker [data-slot="select-content"]')
  await expect(popup).toBeVisible()
  const triggerWidth = await trigger.evaluate((node) => (node as HTMLElement).offsetWidth)
  await expect
    .poll(() => popup.evaluate((node) => (node as HTMLElement).offsetWidth))
    .toBe(triggerWidth)
  await popup.getByRole("option", { name: "English", exact: true }).click()
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/get-started/quick-start/" &&
      url.searchParams.get("ctx.goal") === "site-ssr" &&
      url.searchParams.get("ctx.project") === "existing",
  )
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Quick Start")
  await expect(page.locator("main pre:visible")).toContainText("Inspect the existing manifest")
  await expect(page.locator("main pre:visible")).toContainText("docs build --ssr")
})

test("the official configuration reference switches to the matching Chinese page", async ({
  page,
}) => {
  await openSite(page, "/reference/configuration/")
  const picker = page.getByRole("banner").locator('[data-docs-nav="language"]')
  await picker.getByRole("combobox", { name: "Language" }).click()
  const chinese = picker.getByRole("option", { name: /中文/ })
  await expect(picker.locator('details a[lang="zh-CN"]')).toHaveAttribute(
    "href",
    "/zh-CN/reference/configuration/",
  )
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
  const language = header.getByRole("combobox", { name: "语言", exact: true })
  const search = header.getByRole("button", { name: "搜索", exact: true })
  const github = header.getByRole("link", { name: "GitHub", exact: true })
  await expect(github).toHaveAttribute("href", "https://github.com/LioRael/docs-sdk")
  await expect(github).toHaveAttribute("target", "_blank")

  await page.setViewportSize({ width: 1440, height: 900 })
  const glyph = github.locator("svg > path")
  const shape = () => glyph.evaluate((path) => getComputedStyle(path).getPropertyValue("d"))
  const idle = await shape()
  await github.hover({ position: { x: 4, y: 4 } })
  await expect.poll(shape).not.toBe(idle)
  await expect(github.locator("svg")).toHaveCSS("transform", "none")
  await search.hover()
  await expect.poll(shape).toBe(idle)
  const framework = header.getByRole("combobox", { name: "Framework", exact: true })
  async function checkDesktop(controls: (typeof framework)[]) {
    for (const control of controls) {
      await expect(control).toBeVisible()
      await expect(control).toHaveCSS("height", "32px")
    }
    const actions = await Promise.all(controls.map((control) => control.boundingBox()))
    for (const [index, action] of actions.slice(1).entries()) {
      const previous = actions[index]!
      expect(action!.x).toBeCloseTo(previous.x)
      expect(action!.width).toBeCloseTo(previous.width)
      expect(action!.y).toBeGreaterThan(previous.y + previous.height)
    }
  }
  await expect(framework).toHaveCount(0)
  await checkDesktop([language, search])
  const [languageBox, searchWithoutFramework] = await Promise.all([
    language.boundingBox(),
    search.boundingBox(),
  ])
  expect(searchWithoutFramework!.y - languageBox!.y - languageBox!.height).toBeCloseTo(4)
  await openSite(page, "/zh-CN/framework/hosts/")
  await checkDesktop([language, framework, search])
  const dimensions = await Promise.all(
    [language, framework, search].map((control) => control.boundingBox()),
  )
  expect(dimensions[1]!.y - dimensions[0]!.y).toBeCloseTo(36)
  expect(dimensions[2]!.y - dimensions[1]!.y).toBeCloseTo(44)
  const section = page.locator(".nav-desktop a[aria-current=page]").first()
  expect((await section.boundingBox())!.width).toBeCloseTo(dimensions[0]!.width)
  await openSite(page, "/zh-CN/get-started/introduction/")

  await page.setViewportSize({ width: 320, height: 720 })
  await expect(header.getByRole("combobox", { name: "Docs Site 产品导航" })).toBeVisible()
  await expect(language).toBeHidden()
  await expect(framework).toHaveCount(0)
  await expect(github).toBeHidden()
  const menu = page.getByRole("button", { name: "菜单", exact: true })
  for (const control of [search, menu]) {
    await expect(control).toHaveCSS("height", "32px")
    await expect(control).toHaveCSS("width", "32px")
    await expect(control).toHaveCSS("border-top-width", "0px")
  }
  const [searchBox, menuBox] = await Promise.all(
    [search, menu].map((control) => control.boundingBox()),
  )
  expect(searchBox!.x + searchBox!.width).toBeLessThanOrEqual(menuBox!.x)
  expect(menuBox!.x + menuBox!.width).toBeLessThan(320)
  expect(Math.abs(searchBox!.y - menuBox!.y)).toBeLessThan(1)
})

test("the compact outline keeps its padding and collapses the hidden return-to-top row", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await openSite(page, "/framework/surfaces/")
  const outline = page.locator(".islands-compact-outline")
  const panel = outline.locator(":scope > nav")
  const markdown = panel.getByRole("link", { name: "Open as Markdown" })
  const backToTop = panel.locator("[data-docs-scroll-top-action]")
  await outline.locator("summary").click()
  await expect(panel).toHaveCSS("padding-block-start", "8px")
  await expect(panel).toHaveCSS("padding-block-end", "8px")
  await expect(markdown).toBeVisible()
  await expect(backToTop).toHaveCSS("height", "0px")
  const compact = (await panel.boundingBox())!
  const lastAction = (await markdown.boundingBox())!
  expect(compact.y + compact.height - lastAction.y - lastAction.height).toBeLessThanOrEqual(10)

  const article = page.locator(".layout > main")
  await article.evaluate((node) => (node.scrollTop = 180))
  await expect(backToTop).toHaveAttribute("data-visible", "")
  await expect(backToTop).toBeInViewport()
  await expect.poll(async () => (await panel.boundingBox())!.height).toBeGreaterThan(compact.height)

  await article.evaluate((node) => (node.scrollTop = 0))
  await expect(backToTop).not.toHaveAttribute("data-visible")
  await expect.poll(async () => (await panel.boundingBox())!.height).toBe(compact.height)
})

test("vertical sections follow the sidebar controls on desktop and mobile", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await openSite(page, "/get-started/quick-start/")
  const appearance = page.getByRole("button", { name: "Appearance", exact: true })
  const settings = page.getByRole("dialog", { name: "Reading settings", exact: true })
  const root = page.locator("html")
  async function setLayout(sections: "Horizontal" | "Vertical", useHeader?: boolean) {
    await appearance.click()
    if (useHeader !== undefined) {
      const header = settings.getByRole("switch", { name: "Page header", exact: true })
      if ((await header.isChecked()) !== useHeader) await header.click()
      if (useHeader) await expect(root).toHaveAttribute("data-docs-header", "top")
      else await expect(root).not.toHaveAttribute("data-docs-header", "top")
    }
    await settings.getByRole("radio", { name: sections, exact: true }).click()
    await expect(root).toHaveAttribute("data-docs-sections", sections.toLowerCase())
    await page.keyboard.press("Escape")
    await expect(settings).toBeHidden()
  }

  const horizontal = page.locator(".bar .docs-product-sections")
  const vertical = page.locator(".nav-desktop .docs-sidebar-sections")
  await expect(horizontal).toBeVisible()
  await expect(vertical).toBeHidden()
  await setLayout("Vertical")
  await expect(horizontal).toBeHidden()
  await expect(vertical).toBeVisible()
  const section = vertical.getByRole("link", { name: "Authoring", exact: true })
  const [search, row, list, tree] = await Promise.all([
    page.locator(".bar .search [data-slot=dialog-trigger]").boundingBox(),
    section.boundingBox(),
    vertical.boundingBox(),
    page.locator(".nav-desktop .nav-group").first().boundingBox(),
  ])
  expect(list!.y).toBeGreaterThanOrEqual(search!.y + search!.height)
  expect(row!.width).toBeCloseTo(list!.width)
  expect(tree!.y).toBeGreaterThan(list!.y + list!.height)
  await expect(section).toHaveCSS("min-height", "32px")
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await section.hover()
  await expect(page.locator(".nav-desktop .islands-hover-indicator[data-visible]")).toBeVisible()

  await setLayout("Horizontal", true)
  await expect(horizontal).toBeVisible()
  await expect(vertical).toBeHidden()
  await setLayout("Vertical", false)

  // The real preference must survive the viewport listener reapplying layout.
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(root).toHaveAttribute("data-docs-sections", "vertical")
  await page.getByRole("button", { name: "Menu", exact: true }).click()
  const drawer = page.locator(".docs-mobile-menu-panel")
  const language = drawer.getByRole("combobox", { name: "Language" })
  const choices = drawer.locator(".docs-sidebar-sections")
  await expect(drawer.locator(".docs-mobile-sections")).toBeHidden()
  await expect(choices).toBeVisible()
  const [filterBox, choicesBox, mobileTree] = await Promise.all([
    language.boundingBox(),
    choices.boundingBox(),
    drawer.locator(".nav-group").first().boundingBox(),
  ])
  expect(choicesBox!.y).toBeGreaterThan(filterBox!.y + filterBox!.height)
  expect(choicesBox!.width).toBeCloseTo(filterBox!.width)
  expect(mobileTree!.y).toBeGreaterThan(choicesBox!.y + choicesBox!.height)
  await expect(choices.getByRole("link", { name: "Overview", exact: true })).toHaveAttribute(
    "aria-current",
    "true",
  )
})

test("the mobile menu keeps internal actions open and reveals links when focus leaves", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openSite(page, "/get-started/quick-start/")
  const menu = page.getByRole("button", { name: "Menu", exact: true })
  await menu.press("Enter")
  const panel = page.locator(".docs-mobile-menu-panel")
  await expect(panel).toBeVisible()
  // Reproduce an option unmounting during its own click, independent of rendering speed.
  await panel.evaluate((element) => {
    const option = document.createElement("button")
    element.append(option)
    option.onclick = () => option.remove()
    option.click()
  })
  await expect(menu).toHaveAttribute("aria-expanded", "true")

  const link = page.locator("main a[href]:visible").first()
  await link.focus()
  await expect(link).toBeFocused()
  await expect(menu).toHaveAttribute("aria-expanded", "false")
  await expect(panel).toBeHidden()
  await link.click({ trial: true })
})

test("narrow mobile menus balance four sections and wrap long labels", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await openSite(page, "/get-started/quick-start/")
  await page.getByRole("button", { name: "Menu", exact: true }).click()
  const sections = page.locator(".docs-mobile-menu-panel .docs-mobile-sections")
  await expect(sections).toBeVisible()
  const rows = await sections.evaluate((node) => {
    node.replaceChildren(
      ...["Guide", "Components", "Docs", "Playground"].map((name) => {
        const a = document.createElement("a")
        a.href = "#"
        a.textContent = name
        return a
      }),
    )
    return [...node.querySelectorAll("a")].map((a) => a.offsetTop)
  })
  expect(rows[0]).toBe(rows[1])
  expect(rows[2]).toBe(rows[3])
  expect(rows[2]).toBeGreaterThan(rows[0]!)
  expect(
    await sections.evaluate((node) => {
      node.lastElementChild!.textContent = "LongUnbrokenSectionName".repeat(3)
      return node.scrollWidth - node.clientWidth
    }),
  ).toBe(0)
})

test("mobile menu hover stays within the current navigation item", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 820 })
  await openSite(page, "/get-started/quick-start/")
  const search = page.locator(".bar .search [data-slot=dialog-trigger]")
  const menu = page.getByRole("button", { name: "Menu", exact: true })
  await search.hover()
  const hoverColor = await search.evaluate(async (node) => {
    await Promise.all(node.getAnimations().map((animation) => animation.finished))
    return getComputedStyle(node).backgroundColor
  })
  expect(hoverColor).not.toBe("rgba(0, 0, 0, 0)")
  await menu.hover()
  await expect(menu).toHaveCSS("background-color", hoverColor)
  await menu.click()

  const panel = page.locator(".docs-mobile-menu-panel")
  const navigation = panel.locator('[data-docs-nav="mobile-sidebar"]')
  const marker = navigation.locator(".islands-hover-indicator[data-visible]")
  const horizontalLayout = () =>
    navigation.evaluate((node) => {
      const drawer = node.closest(".docs-mobile-menu-panel")!.firstElementChild!
      const left = drawer.getBoundingClientRect().left
      return {
        firstTab:
          node.querySelector(".docs-mobile-sections a")!.getBoundingClientRect().left - left,
        language: node.querySelector(".docs-language-picker")!.getBoundingClientRect().left - left,
        groupLabel: node.querySelector(".nav-group p")!.getBoundingClientRect().left - left,
        horizontalOverflow: drawer.scrollWidth - drawer.clientWidth,
      }
    })
  const initial = await horizontalLayout()
  expect(initial).toEqual({ firstTab: 16, language: 16, groupLabel: 16, horizontalOverflow: 0 })
  for (const label of ["Authoring", "Introduction"]) {
    const item = navigation.getByRole("link", { name: label, exact: true })
    await item.hover()
    await expect
      .poll(async () => {
        const [highlight, row] = await Promise.all([marker.boundingBox(), item.boundingBox()])
        return highlight && row ? Math.abs(highlight.height - row.height) : Infinity
      })
      .toBeLessThan(1)
  }
  expect(await horizontalLayout()).toEqual(initial)
  const choice = panel.getByRole("combobox", { name: "Appearance" })
  const settings = panel.getByRole("button", { name: "Appearance", exact: true })
  const [drawer, appearance, launcher] = await Promise.all([
    panel.boundingBox(),
    choice.boundingBox(),
    settings.boundingBox(),
  ])
  expect(drawer!.x + drawer!.width - launcher!.x - launcher!.width).toBeCloseTo(16, 0)
  expect(launcher!.x - appearance!.x - appearance!.width).toBeCloseTo(6, 0)
})

test("mobile menu appearance and search respond on the first interaction", async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  })
  try {
    await openSite(page, "/zh-CN/framework/components/content/table/")
    const drawer = page.locator(".nav-mobile")
    const menu = drawer.getByRole("button", { name: "菜单", exact: true })
    await expect(page.locator(".site-footer")).toBeHidden()
    await expect(drawer.locator(".docs-mobile-menu-trigger")).toBeVisible()
    await drawer.evaluate((node) => {
      node.addEventListener("transitionrun", (event) => {
        if (
          event instanceof TransitionEvent &&
          event.propertyName === "opacity" &&
          event.target instanceof Element &&
          event.target.parentElement?.matches(".docs-mobile-menu-panel[data-open]")
        )
          node.setAttribute("data-test-menu-entrance", "")
      })
    })
    await menu.tap()
    await expect(drawer).toHaveAttribute("data-test-menu-entrance", "")
    const theme = drawer.getByRole("combobox", { name: "外观" })
    await theme.tap()
    await page.getByRole("option", { name: "深色", exact: true }).tap()
    await expect(theme).toHaveText("深色")
    await expect(page.locator("html")).toHaveAttribute("data-docs-theme", "dark")
    await menu.tap()

    const search = page.getByRole("button", { name: "搜索", exact: true })
    expect(
      await search.evaluate((node) => getComputedStyle(node.closest(".bar")!, "::after").content),
    ).toBe("none")
    await search.tap()
    await expect(
      page.locator(".islands-search-dialog [data-slot=command-input]:visible").first(),
    ).toBeFocused()
    const dialog = page.locator(".islands-search-dialog[data-open]")
    const query = dialog.locator("[data-slot=command-input]")
    const height = () =>
      dialog.locator("[data-slot=command]").evaluate((node) => (node as HTMLElement).offsetHeight)
    await expect(query).toBeFocused()
    await expect(search.locator(".search-icon")).toHaveCount(1)
    const fieldBox = (await query.boundingBox())!
    const closeBox = (await dialog.getByRole("button", { name: "关闭搜索" }).boundingBox())!
    expect(closeBox.y + closeBox.height / 2).toBeCloseTo(fieldBox.y + fieldBox.height / 2, 0)
    const emptyHeight = await height()
    await query.fill("table")
    await expect(dialog.locator("[data-slot=command-item]").first()).toBeVisible()
    await expect.poll(height).toBeGreaterThan(emptyHeight)
    await query.fill("")
    await expect.poll(height).toBe(emptyHeight)
    await page.keyboard.press("Escape")
    await expect(search).toBeFocused()
  } finally {
    await page.close()
  }
})

test("the default Islands appearance stays available without a footer", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 850 })
  await openSite(page, "/framework/components/content/table/")
  const footer = page.locator(".site-footer")
  const slot = (location: string) => page.locator(`[data-docs-appearance-location="${location}"]`)
  const appearance = page.getByRole("combobox", { name: "Appearance" })
  await expect(footer).toBeHidden()
  await expect(slot("outline").getByRole("combobox", { name: "Appearance" })).toBeVisible()
  const settings = (location: string) =>
    slot(location).getByRole("button", { name: "Appearance", exact: true })
  await expect(settings("outline")).toBeVisible()
  await appearance.click()
  await page.getByRole("option", { name: "Dark", exact: true }).click()
  await expect(appearance).toHaveText("Dark")
  const control = await appearance.elementHandle()
  await page
    .locator(".sidebar .nav-desktop")
    .getByRole("link", { name: "Type Table", exact: true })
    .click()
  await expect(page.getByRole("heading", { level: 1, name: "Type Table" })).toBeVisible()
  await expect(appearance).toHaveText("Dark")
  await expect(settings("outline")).toBeVisible()
  expect(await appearance.evaluate((node, original) => node === original, control)).toBe(true)

  await page.setViewportSize({ width: 900, height: 850 })
  await expect(slot("article-end").getByRole("combobox", { name: "Appearance" })).toBeVisible()
  await expect(settings("article-end")).toBeVisible()
  await page.setViewportSize({ width: 1440, height: 850 })
  await expect(slot("outline").getByRole("combobox", { name: "Appearance" })).toBeVisible()
  await expect(settings("outline")).toBeVisible()
  await page.goto(origin + "/404.html")
  await expect(slot("article-end").getByRole("combobox", { name: "Appearance" })).toBeVisible()
  await expect(footer).toBeHidden()
})

test("an explicit product choice updates the documentation brand link", async ({ page }) => {
  await openSite(page, "/get-started/introduction/")
  await page.getByRole("combobox", { name: "Docs Site product" }).click()
  await page
    .locator(".docs-product-brand")
    .getByRole("option", { name: /Docs Framework/ })
    .click()
  await expect(page).toHaveURL(/\/framework\/overview\/$/)
  await page.goto(origin + "/get-started/introduction/")
  await expect(page.locator("[data-docs-resume-product]")).toHaveAttribute(
    "href",
    "/framework/overview/",
  )
  await page.goto(origin + "/sdk/overview/")
  await expect(page.getByRole("combobox", { name: "Docs SDK product" })).toBeVisible()
  await page.goto(origin + "/get-started/introduction/")
  await expect(page.locator("[data-docs-resume-product]")).toHaveAttribute(
    "href",
    "/framework/overview/",
  )
})

test("package installation shares remembered choices without saving an incoming URL", async ({
  page,
}) => {
  const path = "/framework/hosts/"
  await openSite(page, path)
  const commands = page
    .locator("main .docs-tabs[data-docs-package-install]")
    .first()
    .getByRole("tablist")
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

test("package installation keeps the desktop command frame in place across all managers", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openSite(page, "/framework/hosts/?pm=npm#quick-start")
  const install = page.locator("main .docs-tabs[data-docs-package-install]").first()
  await expect(install.locator("[data-docs-install-motion-panel]")).toHaveCount(4)
  await install.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }))
  const frame = install.locator('[role="tabpanel"][data-selected] pre')
  const position = () => frame.evaluate((node) => node.getBoundingClientRect().top)
  const top = await position()
  for (const name of ["pnpm", "Yarn", "Bun", "npm"]) {
    const tab = install.getByRole("tab", { name, exact: true })
    await tab.click()
    await expect(tab).toHaveAttribute("aria-selected", "true")
    expect(Math.abs((await position()) - top)).toBeLessThanOrEqual(0.5)
  }
})

test("a language choice is remembered without overriding an explicit edition link", async ({
  page,
}) => {
  await openSite(page, "/site/development/")
  const header = page.getByRole("banner")
  await header.getByRole("combobox", { name: "Language", exact: true }).click()
  await header.locator(".docs-language-picker").getByRole("option", { name: /中文/ }).click()
  await expect(page).toHaveURL(/\/zh-CN\/site\/development\/$/)
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN")

  await page.goto(origin + "/get-started/installation/")
  await expect(page.locator("html")).toHaveAttribute("lang", "en")
  await page.goto(origin + "/get-started/introduction/")
  const brand = header.locator("[data-docs-resume-product]")
  await expect(brand).toHaveAttribute("href", "/zh-CN/get-started/introduction/")
  // The combined product trigger visually replaces the standalone brand.
  await expect(brand).toBeHidden()
  await header.getByRole("combobox", { name: "Language", exact: true }).click()
  await header.locator(".docs-language-picker").getByRole("option", { name: /中文/ }).click()
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN")

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(origin + "/get-started/introduction/")
  const mobileBrand = header.locator("[data-docs-mobile-resume-product]")
  await expect(mobileBrand).toHaveAttribute("href", "/zh-CN/get-started/introduction/")
  await expect(header.getByRole("combobox", { name: "Docs Site product" })).toBeVisible()
})

test("component references keep the page introduction and omit the duplicate live preview text", async ({
  page,
  browser,
}) => {
  const route = "/framework/components/content/callout/"
  for (const prefix of ["", "/zh-CN"]) {
    await openSite(page, prefix + route + "?ctx.framework=solid#interactive-preview")
    const description = page.locator("#main > .article-lead")
    const preview = page.locator("#interactive-preview[data-docs-example-frame]")
    await expect(description).toBeVisible()
    await expect(description).toHaveText(/\S/)
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /\S/)
    await expect(page.locator("#main h1")).toHaveText("Callout")
    await preview.scrollIntoViewIfNeeded()
    await expect(preview.locator("[data-docs-example-ready]").first()).toBeVisible()
    await expect(preview.locator(":scope > [data-docs-example-fallback]")).toHaveCount(0)
  }
  await openSite(page, "/framework/hosts/")
  await expect(page.locator("#main > .article-lead")).toBeVisible()

  const noScripts = await browser.newContext({ javaScriptEnabled: false })
  try {
    const staticPage = await noScripts.newPage()
    await openSite(staticPage, route)
    await expect(staticPage.locator("#main > .article-lead")).toBeVisible()
    await expect(
      staticPage.locator("#interactive-preview > [data-docs-example-prerender]"),
    ).toBeVisible()
  } finally {
    await noScripts.close()
  }
})

test("the Simplified Chinese landing page opens its Quick Start", async ({ page }) => {
  await openSite(page, "/zh-CN/")
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN")
  await expect(page.locator(".landing > *")).toHaveCount(1)
  await expect(page.locator(".landing > .landing-hero")).toBeVisible()
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
    "href",
    "https://docs-sdk.dev/",
  )
  await page.getByRole("link", { name: "阅读文档", exact: true }).click()
  await expect(page).toHaveURL(origin + "/zh-CN/get-started/quick-start/")
})

for (const path of ["/get-started/quick-start/", "/framework/agent-quick-start/"]) {
  test(`saved dimension grouping keeps the document navigation in place on ${path}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.emulateMedia({ reducedMotion: "reduce" })
    await openSite(page, path)
    const launcher = page.getByRole("button", { name: "Appearance", exact: true })
    await launcher.click()
    await page
      .getByRole("dialog", { name: "Reading settings" })
      .getByRole("switch", { name: "Group dimension selectors" })
      .click()
    let releaseModules!: () => void
    const modulesReady = new Promise<void>((resolve) => {
      releaseModules = resolve
    })
    await page.route("**/*.js", async (route) => {
      await modulesReady
      await route.fallback()
    })
    const link = page.locator(".nav-desktop a:visible").first()
    let firstY: number
    try {
      await page.reload({ waitUntil: "commit" })
      await expect(page.locator("html")).toHaveAttribute("data-docs-selector-style", "group")
      await expect(page.locator(".docs-header-dimensions")).toHaveCSS("display", "grid")
      await expect
        .poll(() =>
          page.evaluate(() => performance.getEntriesByName("first-contentful-paint").length),
        )
        .toBe(1)
      await expect(launcher).toHaveCount(0)
      firstY = (await link.boundingBox())!.y
    } finally {
      releaseModules()
    }
    await expect(launcher).toBeVisible()
    await expect
      .poll(() =>
        page
          .locator("[data-docs-layout]")
          .evaluate((layout) => layout.style.getPropertyValue("--islands-sidebar-header-space")),
      )
      .not.toBe("")
    expect((await link.boundingBox())!.y).toBe(firstY)
  })
}

for (const [width, colorScheme] of [
  [1440, "light"],
  [390, "dark"],
] as const) {
  test(`Reading Settings shares the color selector's appearance and motion at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ colorScheme, reducedMotion: "no-preference" })
    await openSite(page, "/framework/agent-quick-start/")
    if (width === 390) await page.getByRole("button", { name: "Menu", exact: true }).click()
    const theme = page.getByRole("combobox", { name: "Appearance", exact: true })
    const settings = page.getByRole("button", { name: "Appearance", exact: true })
    const themePopup = page.locator(".docs-control-menu--appearance")
    const settingsPopup = page.getByRole("dialog", { name: "Reading settings", exact: true })
    const paint = (locator: Locator, properties: string[]) =>
      locator.evaluate((node, names) => {
        const style = getComputedStyle(node)
        return names.map((name) => style.getPropertyValue(name))
      }, properties)
    const triggerPaint = [
      "background-color",
      "color",
      "border-radius",
      "box-shadow",
      "font",
      "gap",
      "padding",
      "height",
    ]
    const popupPaint = [
      "background-color",
      "color",
      "border-radius",
      "box-shadow",
      "font",
      "padding",
      "transition-property",
      "transition-duration",
      "transition-timing-function",
    ]
    await expect.poll(() => paint(settings, triggerPaint)).toEqual(await paint(theme, triggerPaint))
    await page.evaluate(() => {
      document.addEventListener("transitionrun", (event) => {
        const popup = event.target
        if (
          !(popup instanceof HTMLElement) ||
          !popup.matches(".docs-control-menu--appearance, .reader-settings-panel") ||
          event.propertyName !== "opacity"
        )
          return
        popup.dataset.testTransition = popup.hasAttribute("data-ending-style") ? "close" : "open"
      })
    })

    await theme.click()
    await expect(themePopup).toHaveAttribute("data-test-transition", "open")
    await expect(themePopup).toHaveCSS("opacity", "1")
    const palette = await paint(themePopup, popupPaint)
    await page.keyboard.press("Escape")
    await expect(themePopup).toHaveAttribute("data-test-transition", "close")
    await expect(themePopup).toBeHidden()

    await settings.click()
    await expect(settingsPopup).toHaveAttribute("data-test-transition", "open")
    await expect(settingsPopup).toHaveCSS("opacity", "1")
    expect(await paint(settingsPopup, popupPaint)).toEqual(palette)
    const form = settingsPopup.locator(".reader-settings-theme")
    await expect(form).toHaveCSS("border-radius", "9px")
    await expect(form).not.toHaveCSS("background-color", palette[0]!)
    await expect(form.locator(".reader-settings-row").last()).toHaveCSS("border-top-width", "1px")
    await page.keyboard.press("Escape")
    await expect(settingsPopup).toHaveAttribute("data-test-transition", "close")
    await expect(settingsPopup).toBeHidden()
    await expect(settings).toBeFocused()
  })
}

test("official reading settings change the existing chrome without changing dimension values", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" })
  await openSite(page, "/framework/agent-quick-start/")
  const root = page.locator("html")
  const launcher = page.getByRole("button", { name: "Appearance", exact: true })
  const settings = page.getByRole("dialog", { name: "Reading settings", exact: true })
  const dimensions = page.locator(".docs-header-dimensions")
  const values = () => dimensions.locator('[data-slot="select-value"]').allTextContents()
  await expect(
    dimensions.locator('[data-slot="select-value"]').filter({ hasText: "SolidJS" }),
  ).toBeVisible()
  const originalValues = await values()

  await launcher.click()
  await expect(settings).toBeVisible()
  await settings.getByRole("switch", { name: "Group dimension selectors" }).click()
  await expect(root).toHaveAttribute("data-docs-selector-style", "group")
  await expect(dimensions).toHaveCSS("border-top-left-radius", "10px")
  expect(await values()).toEqual(originalValues)
  await settings.getByRole("radio", { name: "Vertical", exact: true }).click()
  await expect(root).toHaveAttribute("data-docs-sections", "vertical")
  await expect(page.locator("header.bar > .docs-product-sections")).toBeHidden()
  const sectionNavigation = page.locator(".nav-desktop .docs-sidebar-sections")
  await expect(sectionNavigation.getByRole("link").last()).toBeInViewport()
  const sectionBox = (await sectionNavigation.boundingBox())!
  const groupBox = (await dimensions.boundingBox())!
  const searchBox = (await page.locator("header.bar .search").boundingBox())!
  expect(groupBox.y + groupBox.height).toBeLessThanOrEqual(searchBox.y)
  expect(searchBox.y + searchBox.height).toBeLessThanOrEqual(sectionBox.y)

  const header = settings.getByRole("switch", { name: "Page header", exact: true })
  const bar = page.locator("header.bar")
  const rail = page.locator(".layout > .ui-sidebar-rail")
  await expect(header).not.toBeChecked()
  const railHeader = (await bar.boundingBox())!
  await header.click()
  await expect(root).toHaveAttribute("data-docs-header", "top")
  await expect.poll(async () => (await bar.boundingBox())!.width).toBeGreaterThan(1200)
  expect((await bar.boundingBox())!.y + (await bar.boundingBox())!.height).toBeLessThanOrEqual(
    (await rail.boundingBox())!.y,
  )
  await expect(sectionNavigation).toBeVisible()
  await expect(page.locator("header.bar .search")).toBeVisible()
  await header.click()
  await expect(root).not.toHaveAttribute("data-docs-header")
  await expect.poll(async () => (await bar.boundingBox())!.width).toBeCloseTo(railHeader.width)
  await expect(page.locator("header.bar .search")).toBeVisible()
  await settings.getByRole("switch", { name: "Footer", exact: true }).click()
  const footer = page.locator("footer.site-footer")
  await expect(footer).toBeVisible()
  await expect(footer.locator("[data-docs-appearance]:visible")).toHaveCount(0)
  await expect(footer.getByRole("radio", { name: "UI SDK", exact: true })).toHaveCount(0)
  const nativeAppearance = page
    .locator('[data-docs-appearance-location="outline"]')
    .locator("[data-docs-appearance]:visible")
  await expect(nativeAppearance).toHaveCount(1)
  await settings.getByRole("radio", { name: "UI SDK", exact: true }).click()
  await expect(root).toHaveAttribute("data-docs-reader-theme", "uisdk")
  await expect(root).toHaveCSS("--docs-color-canvas", "#f6f6f6")
  await settings.getByRole("radio", { name: "Dark", exact: true }).click()
  await expect(root).toHaveAttribute("data-docs-theme", "dark")
  await expect(nativeAppearance.locator('[data-slot="select-value"]')).toHaveText("Dark")
  await header.click()
  await expect(root).toHaveAttribute("data-docs-header", "top")
  await page.keyboard.press("Escape")
  await expect(settings).toBeHidden()
  await expect(launcher).toBeFocused()

  await page.reload()
  await expect(root).toHaveAttribute("data-docs-header", "top")
  await expect.poll(async () => (await bar.boundingBox())!.width).toBeGreaterThan(1200)
  await expect(root).toHaveAttribute("data-docs-selector-style", "group")
  await expect(root).toHaveAttribute("data-docs-reader-theme", "uisdk")
  await expect(root).toHaveAttribute("data-docs-sections", "vertical")
  await expect(root).toHaveAttribute("data-docs-theme", "dark")
  await launcher.click()
  await expect(settings.getByRole("radio", { name: "Dark", exact: true })).toBeChecked()
  await settings.getByRole("button", { name: "Reset", exact: true }).click()
  await expect(settings.getByRole("radio", { name: "System", exact: true })).toBeChecked()
  await expect(root).toHaveAttribute("data-docs-selector-style", "separate")
  await expect(page.locator("footer.site-footer")).toBeHidden()
  await expect(root).not.toHaveAttribute("data-docs-reader-theme")
  await expect(root).not.toHaveAttribute("data-docs-header")
  await expect.poll(async () => (await bar.boundingBox())!.width).toBeCloseTo(railHeader.width)
})

for (const width of [820, 1440]) {
  test(`the full-width header separates and fills its controls at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" })
    await openSite(page, "/framework/agent-quick-start/")
    const settings = page.getByRole("dialog", { name: "Reading settings" })
    const launcher = page.getByRole("button", { name: "Appearance", exact: true })
    const bar = page.locator("header.bar")
    const language = bar.getByRole("combobox", { name: "Language", exact: true })
    const framework = bar.getByRole("combobox", { name: "Framework", exact: true })
    const integration = bar.getByRole("combobox", { name: "Integration", exact: true })
    const search = bar.locator('.search [data-slot="dialog-trigger"]')
    await launcher.click()
    await settings.getByRole("switch", { name: "Page header", exact: true }).click()
    await page.keyboard.press("Escape")
    await expect(page.locator("html")).toHaveAttribute("data-docs-header", "top")
    await framework.click()
    await page.getByRole("option", { name: "React", exact: true }).click()
    await expect(integration).toBeVisible()

    const check = async (react: boolean) => {
      const controls = react
        ? [language, framework, integration, search]
        : [language, framework, search]
      const headerBackground = await bar.evaluate((node) => getComputedStyle(node).backgroundColor)
      const style = await language.evaluate((node) => {
        const s = getComputedStyle(node)
        return {
          backgroundColor: s.backgroundColor,
          borderRadius: s.borderRadius,
          height: s.height,
        }
      })
      expect(style.backgroundColor).not.toBe(headerBackground)
      expect(style.backgroundColor).not.toBe("rgba(0, 0, 0, 0)")
      let previousRight = 0
      for (const control of controls) {
        await expect(control).toBeInViewport({ ratio: 1 })
        const bounds = (await control.boundingBox())!
        expect(bounds.x - previousRight).toBeGreaterThanOrEqual(7)
        previousRight = bounds.x + bounds.width
        await expect(control).toHaveCSS("background-color", style.backgroundColor)
        await expect(control).toHaveCSS("border-radius", style.borderRadius)
        await expect(control).toHaveCSS("height", style.height)
      }
      await search.hover()
      await expect(search).not.toHaveCSS("background-color", style.backgroundColor)
      await language.hover()
      await page.keyboard.press("Tab")
      await search.focus()
      await expect(search).toBeFocused()
      await expect(search).not.toHaveCSS("outline-style", "none")
      await search.blur()
      await page.mouse.move(0, 0)
    }

    await page.mouse.move(0, 0)
    await check(true)
    await launcher.click()
    await settings.getByRole("radio", { name: "Dark", exact: true }).click()
    await page.keyboard.press("Escape")
    await expect(page.locator("html")).toHaveAttribute("data-docs-theme", "dark")
    await framework.click()
    await page.getByRole("option", { name: "SolidJS", exact: true }).click()
    await expect(integration).toBeHidden()
    await page.mouse.move(0, 0)
    await check(false)
  })
}

for (const [width, colorScheme] of [
  [1440, "light"],
  [390, "dark"],
] as const) {
  test(`dimension popup paint follows the active reader preset at ${width}px`, async ({ page }) => {
    const mobile = width === 390
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" })
    await openSite(page, "/framework/agent-quick-start/")
    const drawer = page.locator(".docs-mobile-menu-panel")
    const menu = page.getByRole("button", { name: "Menu", exact: true })
    const launcher = (mobile ? drawer : page).getByRole("button", {
      name: "Appearance",
      exact: true,
    })
    const settings = page.getByRole("dialog", { name: "Reading settings", exact: true })
    const framework = page
      .locator(mobile ? ".docs-drawer-dimensions" : ".docs-header-dimensions")
      .getByRole("combobox", { name: "Framework", exact: true })
    const popup = page.locator('[data-slot="select-content"].docs-control-menu--dimension:visible')
    const expectPaint = async (panelRadius: string, optionRadius: string) => {
      if (mobile && !(await drawer.isVisible())) await menu.click()
      await framework.click()
      await expect(popup).toHaveCSS("border-radius", panelRadius)
      await expect(popup.getByRole("option", { name: "React", exact: true })).toHaveCSS(
        "border-radius",
        optionRadius,
      )
      await page.keyboard.press("Escape")
      await expect(popup).toBeHidden()
      await expect(framework).toBeFocused()
    }
    const selectPreset = async (name: string) => {
      if (mobile && !(await drawer.isVisible())) await menu.click()
      await launcher.click()
      await settings.getByRole("radio", { name, exact: true }).click()
      await page.keyboard.press("Escape")
      await expect(settings).toBeHidden()
    }

    await expectPaint("15px", "10px")
    await selectPreset("UI SDK")
    await expectPaint("8px", "5px")
    await selectPreset("Islands")
    await expectPaint("15px", "10px")
  })
}

test("phone reading settings group the drawer selectors without hiding access to the menu", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
  await openSite(page, "/framework/agent-quick-start/")
  const menu = page.getByRole("button", { name: "Menu", exact: true })
  const drawer = page.locator(".docs-mobile-menu-panel")
  const launcher = drawer.getByRole("button", { name: "Appearance", exact: true })
  await expect(launcher).toBeHidden()
  await menu.click()
  await launcher.click()
  const settings = page.getByRole("dialog", { name: "Reading settings", exact: true })
  await expect(settings).toBeVisible()
  await settings.getByRole("switch", { name: "Footer", exact: true }).click()
  await expect(page.locator("footer.site-footer")).toBeVisible()
  await settings.getByRole("radio", { name: "Light", exact: true }).click()
  await expect(page.locator("html")).toHaveAttribute("data-docs-theme", "light")
  await expect(settings.getByRole("radio", { name: "System", exact: true })).toBeVisible()
  await settings.getByRole("switch", { name: "Group dimension selectors" }).click()
  await settings.getByRole("radio", { name: "Vertical", exact: true }).click()
  await page.keyboard.press("Escape")
  await expect(settings).toBeHidden()
  await expect(launcher).toBeFocused()
  await expect(drawer.locator(".docs-drawer-dimensions")).toHaveCSS("display", "grid")
  await expect(drawer.locator(".docs-mobile-sections")).toBeHidden()
  await expect(drawer.locator(".docs-sidebar-sections")).toBeVisible()
  await launcher.click()
  await expect(settings.getByRole("switch", { name: "Page header", exact: true })).toHaveCount(0)
  await page.keyboard.press("Escape")
  await expect(drawer).toBeVisible()
  await menu.click()
  await expect(drawer).toBeHidden()
  await expect(page.locator("header.bar .search [data-slot=dialog-trigger]")).toBeVisible()
})

for (const width of [1440, 390]) {
  test(
    "grouped dimension controls reflow when Integration changes at " + width + "px",
    async ({ page }) => {
      const mobile = width === 390
      await page.setViewportSize({ width, height: 900 })
      await page.emulateMedia({ reducedMotion: "reduce" })
      await openSite(page, "/get-started/quick-start/")
      const settings = page.getByRole("dialog", { name: "Reading settings", exact: true })
      const launcher = page.getByRole("button", { name: "Appearance", exact: true })
      const menu = page.getByRole("button", { name: "Menu", exact: true })
      if (mobile) await menu.click()
      await launcher.click()
      await settings.getByRole("switch", { name: "Group dimension selectors" }).click()
      await expect(page.locator("html")).toHaveAttribute("data-docs-selector-style", "group")
      await page.keyboard.press("Escape")
      if (mobile) await menu.click()
      const product = page.getByRole("combobox", { name: "Docs Site product" })
      await product.click()
      await page.getByRole("option", { name: /Docs Framework/ }).click()
      await expect(page).toHaveURL(/\/framework\//)
      const ensureDrawer = async () => {
        if (mobile && (await menu.getAttribute("aria-expanded")) !== "true") await menu.click()
      }
      await ensureDrawer()
      const controls = page.locator(mobile ? ".docs-drawer-dimensions" : ".docs-header-dimensions")
      const language = controls.getByRole("combobox", { name: "Language", exact: true })
      const framework = controls.getByRole("combobox", { name: "Framework", exact: true })
      const integration = controls.getByRole("combobox", { name: "Integration", exact: true })
      const next = page
        .locator(
          mobile ? ".docs-mobile-menu-panel .nav-group" : ".bar .search [data-slot=dialog-trigger]",
        )
        .first()
      const check = async (withIntegration: boolean) => {
        await expect(language).toBeVisible()
        await expect(framework).toBeVisible()
        if (withIntegration) await expect(integration).toBeVisible()
        else await expect(integration).toBeHidden()
        await expect
          .poll(async () => {
            const rows = [await language.boundingBox(), await framework.boundingBox()]
            if (withIntegration) rows.push(await integration.boundingBox())
            const box = await next.boundingBox()
            if (!box || rows.some((row) => !row)) return false
            for (let i = 1; i < rows.length; i++) {
              const gap = rows[i]!.y - (rows[i - 1]!.y + rows[i - 1]!.height)
              if (gap < -1 || gap > 4) return false
            }
            const last = rows.at(-1)!
            const gap = box.y - (last.y + last.height)
            return gap >= (mobile ? 4 : 6) && gap <= 23
          })
          .toBe(true)
        return (await next.boundingBox())!.y
      }
      const solid = await check(false)
      const frameworkRow = controls.locator('[data-docs-switcher="framework"]:visible')
      await framework.hover()
      await expect(framework).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
      expect(
        await frameworkRow.evaluate((node) => {
          const divider = getComputedStyle(node, "::after")
          return [divider.content, divider.height, divider.zIndex, divider.pointerEvents]
        }),
      ).toEqual(['""', "1px", "1", "none"])
      await framework.click()
      await page.getByRole("option", { name: "React", exact: true }).click()
      await ensureDrawer()
      const react = await check(true)
      expect(react - solid).toBeCloseTo((await integration.boundingBox())!.height, 0)
      await framework.click()
      await page.getByRole("option", { name: "SolidJS", exact: true }).click()
      await ensureDrawer()
      const back = await check(false)
      expect(back).toBeCloseTo(solid, 0)

      const before = mobile ? undefined : (await language.boundingBox())?.y
      await launcher.click()
      await settings.getByRole("radio", { name: "Vertical", exact: true }).click()
      await page.keyboard.press("Escape")
      await ensureDrawer()
      const vertical = page.locator(
        mobile
          ? ".docs-mobile-menu-panel .docs-sidebar-sections"
          : ".nav-desktop .docs-sidebar-sections",
      )
      await expect(vertical).toBeVisible()
      if (!mobile) {
        expect(before! - (await language.boundingBox())!.y).toBeGreaterThanOrEqual(40)
        await expect
          .poll(async () => {
            const search = await next.boundingBox()
            const list = await vertical.boundingBox()
            return (
              !!search &&
              !!list &&
              list.y - (search.y + search.height) <= 20 &&
              list.y >= search.y + search.height
            )
          })
          .toBe(true)
      }
    },
  )
}

test("section links in the full-width header have a rounded hover and focus surface", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" })
  await openSite(page, "/get-started/quick-start/")
  const settings = page.getByRole("dialog", { name: "Reading settings" })
  await page.getByRole("button", { name: "Appearance", exact: true }).click()
  await settings.getByRole("switch", { name: "Page header", exact: true }).click()
  await page.keyboard.press("Escape")

  const section = page.locator("header.bar .docs-product-sections > a:not([aria-current])").first()
  const rest = await section.evaluate((node) => getComputedStyle(node).backgroundColor)
  await section.hover()
  await expect(section).not.toHaveCSS("background-color", rest)
  const radius = await section.evaluate((node) => getComputedStyle(node).borderTopLeftRadius)
  expect(Number.parseFloat(radius)).toBeGreaterThan(0)
  await expect(section).toHaveCSS("border-bottom-right-radius", radius)

  await page.mouse.move(0, 0)
  await page.keyboard.press("Tab")
  await section.focus()
  await expect(section).toBeFocused()
  await expect(section).not.toHaveCSS("background-color", rest)

  await page.emulateMedia({ reducedMotion: "no-preference" })
  await section.hover()
  const indicator = page.locator("header.bar .docs-product-sections > .islands-hover-indicator")
  await expect(indicator).toHaveAttribute("data-visible", "")
  await expect(indicator).toHaveCSS("border-radius", radius)
})

for (const width of [1440, 390]) {
  test(`a single visible grouped dimension keeps its surface at ${width}px`, async ({ page }) => {
    const mobile = width === 390
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
    await openSite(page, "/get-started/quick-start/")
    const menu = page.getByRole("button", { name: "Menu", exact: true })
    if (mobile) await menu.click()
    const launcher = page.getByRole("button", { name: "Appearance", exact: true })
    await launcher.click()
    await page
      .getByRole("dialog", { name: "Reading settings" })
      .getByRole("switch", { name: "Group dimension selectors" })
      .click()
    await page.keyboard.press("Escape")

    const group = page.locator(mobile ? ".docs-drawer-dimensions" : ".docs-header-dimensions")
    const language = group.getByRole("combobox", { name: "Language", exact: true })
    await expect(group.getByRole("combobox")).toHaveCount(1)
    await expect(language).toBeVisible()
    await expect(group).toHaveCSS("display", "grid")
    await expect(group).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    await expect(language).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")

    const shape = (node: Element) => {
      const css = getComputedStyle(node)
      return {
        radius: Number.parseFloat(css.borderTopLeftRadius),
        padding: Number.parseFloat(css.paddingLeft),
      }
    }
    const [outer, inner] = await Promise.all([group.evaluate(shape), language.evaluate(shape)])
    expect(outer.padding).toBeGreaterThan(0)
    expect(inner.radius).toBeGreaterThan(0)
    expect(inner.radius + outer.padding).toBe(outer.radius)
  })
}

test("mobile menu group labels align with the text of their links", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await openSite(page, "/get-started/quick-start/")
  await page.getByRole("button", { name: "Menu", exact: true }).click()
  const groups = page.locator(".nav-mobile .nav-group:visible")
  await expect(groups).toHaveCount(3)
  const offsets = await groups.evaluateAll((nodes) => {
    const textStart = (element: Element) => {
      const range = document.createRange()
      range.selectNodeContents(element)
      return range.getBoundingClientRect().left
    }
    return nodes.map((group) => {
      const title = group.querySelector(":scope > p")!
      const links = group.querySelectorAll(":scope > ul > li > a")
      return Array.from(links, (link) => textStart(link) - textStart(title))
    })
  })
  for (const group of offsets) {
    expect(group.length).toBeGreaterThan(0)
    for (const difference of group) expect(Math.abs(difference)).toBeLessThan(1)
  }
})

test("the playground compiles locally and switches the live framework, template and portable output", async ({
  page,
}) => {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  await openSite(page, "/playground/")
  const editor = page.getByRole("textbox", { name: "Source text" })
  const output = page.getByRole("region", { name: "Compiler output" })
  const choose = (name: string) => page.getByRole("radio", { name, exact: true }).click()
  await expect(output).toContainText("createSignal")
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          document.body.dataset.copied = text
        },
      },
    })
  })
  await output.getByRole("button", { name: "Copy Markdown" }).click()
  await expect(page.locator("body")).toHaveAttribute("data-copied", /createSignal/)
  await choose("React")
  await expect(output).toContainText("useState")
  await output.getByRole("button", { name: /React/ }).click()
  await expect(output.getByRole("button", { name: /React/ })).toHaveText("React · +1 · 1")
  await choose("bun")
  await expect(output).toContainText("bun add @ui-sdk/react")
  await choose("Template")
  await editor.fill("## {{framework}} guide\n\n{{data.purpose}}")
  await expect(output.getByRole("heading", { name: "React guide" })).toHaveCount(2)
  await choose("Agent")
  await expect(output).toContainText("## React guide")
  await choose("Semantic")
  await expect(output).toContainText("section:guide/toggle#usage")
  await choose("JSON")
  await editor.fill("{")
  await expect(output.getByRole("alert")).toBeVisible()
  await page.getByRole("button", { name: "Reset" }).click()
  await expect(output).toContainText("document:guide/counter")
  await choose("Preview")
  await expect(output).toContainText("useState")
  await choose("Markdown")
  await editor.fill(
    "# Local\n\nHello **{{framework}}**.\n\n![private](https://external.invalid/private)",
  )
  await expect(output).toContainText("Hello React.")
  await expect(output.locator("img,script,iframe")).toHaveCount(0)
  const chooser = page.waitForEvent("filechooser")
  await page.getByRole("button", { name: "Import package.json" }).click()
  await (
    await chooser
  ).setFiles({
    name: "package.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        name: "private-project",
        dependencies: { "solid-js": "2.0.5" },
        packageManager: "pnpm@10.0.0",
      }),
    ),
  })
  await expect(output).toContainText("Hello Solid.")
  await expect(page.getByRole("radio", { name: "pnpm", exact: true })).toBeChecked()
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true }),
  )
  await page.getByRole("button", { name: "Share draft" }).click()
  const link = await page.getByRole("textbox", { name: "Share link" }).inputValue()
  expect(link).not.toContain("private-project")
  await page.goto(link)
  await page.reload()
  await expect(output).toContainText("Hello Solid.")
  await expect(editor).toHaveValue(/\*\*\{\{framework\}\}\*\*/)
  await expect(page.getByRole("radio", { name: "pnpm", exact: true })).toBeChecked()
  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download starter" }).click()
  expect((await download).suggestedFilename()).toBe("docs-playground.zip")
  expect(errors).toEqual([])
})

for (const [path, region, heading, semantic] of [
  ["/playground/", "Compiler output", "Install for React", "Semantic"],
  ["/zh-CN/playground/", "编译结果", "在 React 中安装", "语义"],
] as const) {
  test(`the playground keeps its controls stable on desktop and mobile at ${path}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
    await openSite(page, path + "?source=template&framework=react")
    const output = page.getByRole("region", { name: region })
    const radio = (name: string) => page.getByRole("radio", { name, exact: true })
    const controls = page.locator(".pg-source, .pg-output").getByRole("radio")
    const positions = () =>
      controls.evaluateAll((items: HTMLElement[]) =>
        items.map((item) => [item.offsetLeft, item.offsetTop, item.offsetWidth, item.offsetHeight]),
      )
    const fits = () =>
      page
        .locator("html, .pg-source, .pg-output")
        .evaluateAll((nodes) => nodes.every((node) => node.scrollWidth <= node.clientWidth))

    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: 820 })
      if (width === 1440) await page.reload()
      await expect(output.getByRole("heading", { name: heading })).toHaveCount(2)
      await page.evaluate(() => document.fonts.ready)
      expect(await fits()).toBe(true)
      const before = await positions()
      await radio("JSON").click()
      await radio(semantic).click()
      await expect(output).toContainText("document:guide/counter")
      expect(await positions()).toEqual(before)
      expect(await fits()).toBe(true)

      const editor = page.locator(".pg-source textarea")
      await editor.fill(
        JSON.stringify({ title: "Guide", blocks: Array(60).fill("{{framework}}") }, null, 2),
      )
      await editor.evaluate((field) => {
        field.scrollTop = field.scrollHeight
      })
      const scroll = await editor.evaluate((field) => field.scrollTop)
      expect(scroll).toBeGreaterThan(0)
      await expect
        .poll(() => page.locator(".pg-editor pre").evaluate((layer) => layer.scrollTop))
        .toBe(scroll)
    }

    const darkInk = await output.evaluate((node) => getComputedStyle(node).color)
    await page.emulateMedia({ colorScheme: "light" })
    await expect(output).not.toHaveCSS("color", darkInk)
  })
}

test("the official playground edits an isolated document and discards it without a write", async ({
  page,
}) => {
  const writes: string[] = []
  const editorAssets: string[] = []
  page.on("request", (request) => {
    if (/playground-editor-.*\.js$/.test(request.url())) editorAssets.push(request.url())
    if (!["GET", "HEAD"].includes(request.method())) writes.push(request.url())
  })
  await openSite(page, "/playground/")
  const launch = page.getByRole("button", { name: "Try the editor" })
  const article = page.getByRole("region", { name: "Editor playground" }).locator("article")
  await expect(article).toHaveCount(0)
  expect(editorAssets).toEqual([])
  const source = page.getByRole("textbox", { name: "Source text" })
  const sourceValue = await source.inputValue()
  const output = page.getByRole("region", { name: "Compiler output" })
  const panels = page.locator(".docs-playground > :is(aside, section)")
  const panelBounds = () =>
    panels.evaluateAll((nodes) =>
      nodes.map((node) => {
        const { x, y, width, height } = node.getBoundingClientRect()
        return { x, y, width, height }
      }),
    )
  const bounds = await panelBounds()
  await launch.click()
  await expect(article).toHaveAttribute("contenteditable", "true")
  expect(editorAssets.length).toBeGreaterThan(0)
  await expect(source).toBeVisible()
  await expect(output).toBeVisible()
  expect(await panelBounds()).toEqual(bounds)
  await expect(article.getByRole("heading", { name: "Counter guide" })).toBeVisible()

  const last = article.getByText("Keep writing here.", { exact: true })
  await last.click()
  await page.keyboard.press("End")
  await page.keyboard.press("Enter")
  await page.keyboard.type("## A new stop")
  await expect(article.getByRole("heading", { name: "A new stop" })).toBeVisible()

  await article.getByText("Add a click handler", { exact: true }).click()
  await page.keyboard.press("Tab")
  await expect(article.locator("ul ul li")).toHaveText("Add a click handler")
  await page.keyboard.press("Shift+Tab")
  await expect(article.locator("ul ul li")).toHaveCount(0)

  const paragraph = article.getByText("Start with a button", { exact: false })
  await paragraph.click()
  await paragraph.evaluate((node) =>
    getSelection()!.setBaseAndExtent(node.firstChild!, 0, node.firstChild!, 5),
  )
  const bold = page.getByRole("button", { name: "Bold selection" })
  await bold.click()
  await expect(bold).toHaveAttribute("aria-pressed", "true")
  expect(
    await bold.evaluate((node) => parseFloat(getComputedStyle(node).borderTopLeftRadius)),
  ).toBeGreaterThan(0)
  await expect(source).toHaveValue(sourceValue)
  await expect(paragraph.locator("strong, b")).toHaveText("Start")

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(article).toBeVisible()
  await page.getByRole("button", { name: "Reset example" }).click()
  await expect(article.getByRole("heading", { name: "A new stop" })).toHaveCount(0)
  await page.getByRole("button", { name: "Back to preview" }).click()
  await expect(article).toHaveCount(0)
  await expect(page.getByRole("textbox", { name: "Source text" })).toBeVisible()
  expect(writes).toEqual([])
})
