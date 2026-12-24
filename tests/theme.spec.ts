import { test, expect, type Page } from "@playwright/test"
import { resolveTheme } from "@docs-sdk-dev/core/theme"
import { cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises"
import { execFileSync } from "node:child_process"
import { resolve } from "node:path"
import { createServer } from "vite"
import { serveDev, servePreview } from "../packages/cli/src/dev.ts"
import { createProject } from "../packages/create/src/index.ts"

test("the default starter sidebar only reserves rows for visible controls", async ({
  browser,
  page,
}) => {
  test.setTimeout(90_000)
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/theme-starter-"))
  const plain = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 1440, height: 900 },
  })
  let server: Awaited<ReturnType<typeof servePreview>> | undefined
  try {
    await createProject(root)
    execFileSync(process.execPath, [resolve("packages/cli/dist/cli.js"), "build", "--root", root])
    server = await servePreview(root, { port: 0 })
    await plain.goto(new URL("/guide/introduction/", server.url).href)
    const slate = resolveTheme({ palette: "slate" })
    for (const colorScheme of ["light", "dark"] as const) {
      await plain.emulateMedia({ colorScheme })
      const accent = await plain
        .locator("html")
        .evaluate((html) => getComputedStyle(html).getPropertyValue("--docs-color-accent").trim())
      expect(accent).toBe(slate[colorScheme].colors.accent)
    }
    await plain.emulateMedia({ colorScheme: "light" })
    const header = plain.getByRole("banner")
    await expect(header.getByRole("link", { name: "Guide", exact: true })).toHaveCount(0)
    const brand = await header.getByRole("link", { name: "Documentation" }).boundingBox()
    const sidebar = plain.locator(".nav-desktop")
    await expect(sidebar.getByRole("link", { name: "Introduction" })).toBeVisible()
    const links = await sidebar.boundingBox()
    expect(links!.y - brand!.y - brand!.height).toBeCloseTo(64)
    const textStart = (element: ReturnType<typeof plain.locator>) =>
      element.evaluate((node) => {
        const range = document.createRange()
        range.selectNodeContents(node)
        return range.getBoundingClientRect().left
      })
    expect(await textStart(header.getByRole("link", { name: "Documentation" }))).toBeCloseTo(
      await textStart(sidebar.getByRole("link", { name: "Introduction" })),
      0,
    )
    await sidebar.getByRole("link", { name: "Writing pages" }).click()
    await expect(plain.getByRole("heading", { level: 1 })).toHaveText("Writing pages")

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(new URL("/guide/introduction/", server.url).href)
    await expect(
      page.locator('[data-docs-plugin="reader-appearance"], [data-official-reader-settings]'),
    ).toHaveCount(0)
    const search = page.getByRole("button", { name: "Search", exact: true })
    const title = page.getByRole("banner").getByRole("link", { name: "Documentation" })
    await expect(search).toBeVisible()
    const titleBox = (await title.boundingBox())!
    expect((await search.boundingBox())!.y - titleBox.y - titleBox.height).toBeCloseTo(16)

    const markdown = page.locator(".outline").getByRole("link", { name: "Open as Markdown" })
    await markdown.hover()
    await expect(markdown).toHaveCSS("text-decoration-line", "none")
    const markdownBox = (await markdown.boundingBox())!
    const iconBox = (await markdown.locator("svg").boundingBox())!
    expect(markdownBox.x + markdownBox.width - iconBox.x - iconBox.width).toBeLessThan(16)

    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(new URL("/guide/introduction/", server.url).href)
    await page.getByRole("button", { name: "Menu", exact: true }).click()
    await page.locator(".nav-mobile").getByRole("link", { name: "Writing pages" }).click()
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Writing pages")
  } finally {
    await plain.close()
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("the shared Solid dimension control restores its server fallback after disposal", async ({
  page,
}) => {
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/dimension-control-"))
  const server = await createServer({
    root,
    configFile: false,
    server: { host: "127.0.0.1", port: 0, watch: null },
    logLevel: "error",
  })
  try {
    await writeFile(
      resolve(root, "index.html"),
      '<nav aria-label="Preference"><ul><li>Static choice</li></ul></nav>' +
        '<button id="toggle">Toggle choices</button><button id="dispose">Dispose</button>' +
        '<script type="module" src="/main.ts"></script>',
    )
    await writeFile(
      resolve(root, "main.ts"),
      `
        import { createComponent } from "solid-js"
        import { mountDimensionControl } from "@docs-sdk-dev/solid/internal/dimension-control"
        import { DimensionSelect } from "@docs-sdk-dev/solid/dimension-picker"
        const host = document.querySelector("nav")
        const controller = new AbortController()
        let enabled = true
        const refresh = mountDimensionControl(host, {
          choices: () => enabled ? [
            {value: "one", label: "One", available: true, current: true},
            {value: "two", label: "Two", available: true, current: false},
          ] : [],
          subscribe: () => {},
          control: (choices) => createComponent(DimensionSelect, {
            label: "Choice",
            get choices() { return choices() },
            select() {},
          }),
        }, controller.signal)
        document.querySelector("#toggle").onclick = () => { enabled = !enabled; refresh() }
        document.querySelector("#dispose").onclick = () => controller.abort()
      `,
    )
    await server.listen()
    await page.goto(server.resolvedUrls!.local[0]!)
    const list = page.getByRole("navigation", { name: "Preference" })
    await expect(list.getByRole("combobox", { name: "Choice" })).toHaveText("One")
    await expect(page.getByText("Static choice")).toBeHidden()
    await page.getByRole("button", { name: "Toggle choices" }).click()
    await expect(list).toBeHidden()
    await page.getByRole("button", { name: "Dispose" }).click()
    await expect(page.getByText("Static choice")).toBeVisible()
    await expect(list.getByRole("combobox")).toHaveCount(0)
    await page.getByRole("button", { name: "Toggle choices" }).click()
    await expect(page.getByText("Static choice")).toBeVisible()
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("a theme places standalone preferences in the header and drawer", async ({ browser }) => {
  test.setTimeout(90_000)
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/theme-preferences-"))
  let server: Awaited<ReturnType<typeof servePreview>> | undefined
  try {
    await createProject(root)
    await writeFile(
      resolve(root, "docs.config.ts"),
      `import { defineDimension } from "@docs-sdk-dev/core"
import { defineConfig } from "@docs-sdk-dev/site/config"

const preference = (label: string, values: string[]) =>
  defineDimension({ kind: "preference", values, default: values[0], persistence: "local", label })

export default defineConfig({
  site: { theme: { navigationPreset: "sidebar" } },
  dimensions: {
    framework: preference("Framework", ["react", "solid"]),
    styling: preference("Styling", ["css", "tailwind"]),
  },
})
`,
    )
    await writeFile(
      resolve(root, "site/theme.tsx"),
      `const selectors = (region, render) => ({ dimensionControls }) => render([
        dimensionControls?.(region, "framework"),
        dimensionControls?.(region, "styling"),
      ])
      export default { slots: {
        "header.dimensions": selectors("header", children => children),
        "navigation.drawer": selectors("drawer", children =>
          <div class="docs-drawer-dimensions" style="display:var(--docs-dimension-stack-display,contents)">{children}</div>),
      }}`,
    )
    execFileSync(process.execPath, [resolve("packages/cli/dist/cli.js"), "build", "--root", root])
    server = await servePreview(root, { port: 0 })
    const textStart = (element: ReturnType<Page["locator"]>) =>
      element.evaluate((node) => {
        const range = document.createRange()
        range.selectNodeContents(node)
        return range.getBoundingClientRect().left
      })
    const contentStart = (element: ReturnType<Page["locator"]>) =>
      element.evaluate(
        (node) =>
          node.getBoundingClientRect().left + parseFloat(getComputedStyle(node).paddingInlineStart),
      )
    const expectStacked = async (
      container: ReturnType<Page["locator"]>,
      groupLabel: ReturnType<Page["locator"]>,
      tolerance: number,
    ) => {
      const selectors = ["Framework", "Styling"].map((name) =>
        container
          .getByRole("navigation", { name, exact: true })
          .locator(':is([data-slot="select-trigger"], .docs-preference-fallback):visible'),
      )
      const boxes = []
      for (const selector of selectors) {
        await expect(selector).toHaveCSS("border-radius", "10px")
        await expect(selector).toHaveCSS("border-top-width", "0px")
        await expect(selector).toHaveCSS("background-color", /^rgb\(/)
        await expect
          .poll(async () =>
            Math.abs((await contentStart(selector)) - (await textStart(groupLabel))),
          )
          .toBeLessThanOrEqual(tolerance)
        boxes.push((await selector.boundingBox())!)
      }
      expect(boxes[0]!.width).toBeCloseTo(boxes[1]!.width, 0)
      expect(boxes[1]!.y - boxes[0]!.y - boxes[0]!.height).toBeCloseTo(4, 0)
      return boxes
    }

    for (const javaScriptEnabled of [true, false]) {
      for (const colorScheme of ["light", "dark"] as const) {
        const page = await browser.newPage({
          javaScriptEnabled,
          colorScheme,
          viewport: { width: 1440, height: 900 },
        })
        try {
          await page.goto(new URL("/guide/introduction/", server.url).href)
          const header = page.getByRole("banner")
          await expect(page.locator('[data-docs-nav="reading-filters"]')).toBeHidden()
          const groupLabel = page.locator(".nav-desktop .nav-group > p").first()
          const [, styling] = await expectStacked(header, groupLabel, 0.5)
          const title = header.getByRole("link", { name: "Documentation" })
          expect(await textStart(title)).toBeCloseTo(await textStart(groupLabel), 0)
          const backgrounds = await header
            .locator(':is([data-slot="select-trigger"], .docs-preference-fallback):visible')
            .evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).backgroundColor))
          expect(new Set(backgrounds).size).toBe(1)
          expect(backgrounds[0]).not.toBe("rgba(0, 0, 0, 0)")
          const sidebar = (await page.locator(".nav-desktop").boundingBox())!
          expect(sidebar.y).toBeGreaterThan(styling!.y + styling!.height)
          if (javaScriptEnabled) {
            const search = header.locator('.search [data-slot="dialog-trigger"]')
            await expect(search).toHaveCSS("background-color", backgrounds[0]!)
            const searchBox = (await search.boundingBox())!
            expect(searchBox.y).toBeGreaterThan(styling!.y + styling!.height)
            expect(styling!.width).toBeCloseTo(searchBox.width, 0)
            const framework = header.getByRole("combobox", { name: "Framework", exact: true })
            await framework.click()
            const popup = page.locator('[data-slot="select-content"].docs-control-menu:visible')
            await expect(popup).toHaveCSS("border-radius", "15px")
            await expect(popup.getByRole("option").first()).toHaveCSS("border-radius", "10px")
            await page.keyboard.press("Escape")
            await expect(framework).toBeFocused()
          }
        } finally {
          await page.close()
        }
      }
    }

    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } })
    try {
      await mobile.goto(new URL("/guide/introduction/", server.url).href)
      await mobile.getByRole("button", { name: "Menu", exact: true }).click()
      const drawer = mobile.locator(".nav-mobile")
      await expect(drawer.locator(".nav-group > p").first()).toBeVisible()
      await mobile.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
            .map((animation) => animation.finished),
        ),
      )
      // The drawer keeps the product Site's 8px selector inset beside its 9px navigation inset.
      await expectStacked(drawer, drawer.locator(".nav-group > p").first(), 1)
      // Only the drawer copy shows on a phone.
      await expect(mobile.getByRole("combobox", { name: "Framework" })).toHaveCount(1)
      const styling = drawer.getByRole("navigation", { name: "Styling", exact: true })
      await styling.locator('[data-slot="select-trigger"]').click()
      await mobile.getByRole("option", { name: "tailwind" }).click()
      await expect(styling.locator('[data-slot="select-trigger"]')).toContainText("tailwind")
    } finally {
      await mobile.close()
    }
  } finally {
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("a consumer's theme survives SSG, dev reloads, storage changes and disabled scripts", async ({
  browser,
  page,
  context,
}) => {
  test.setTimeout(90_000)
  const root = await mkdtemp(resolve(".docs-sdk/theme-consumer-"))
  const staticContext = await browser.newContext({ javaScriptEnabled: false, colorScheme: "light" })
  let server: Awaited<ReturnType<typeof serveDev>> | undefined
  try {
    await cp(resolve("tests/fixtures/theme-site"), root, { recursive: true })
    execFileSync(process.execPath, [resolve("packages/cli/dist/cli.js"), "build", "--root", root])
    const html = await readFile(resolve(root, "dist/site/guide/start/index.html"), "utf8")
    server = await serveDev(root, { port: 0, log() {} })
    const url = new URL("/guide/start/", server.url).href
    const setup = new URL("/reference/version/v1/locale/en/setup/", server.url).href
    const links = (text: string) =>
      Array.from(text.matchAll(/<link rel="stylesheet" href="([^"]+)"/g), (match) => match[1])
    const stylesheets = links(html)
    expect(stylesheets.length).toBeGreaterThan(0)
    expect(new Set(stylesheets).size).toBe(stylesheets.length)
    expect(links(await (await fetch(url)).text())).toEqual(stylesheets)
    const staticPage = await staticContext.newPage()
    await staticPage.goto(url)
    await expect(staticPage.locator("body")).toHaveCSS("background-color", "rgb(20, 20, 20)")
    await expect(staticPage.locator("main header")).toHaveAttribute("aria-label", "Field manual")
    await expect(staticPage.locator("main header")).toHaveAttribute("data-locale", "en")
    await expect(staticPage.getByRole("heading", { level: 1 })).toHaveText("Start")
    expect(
      (
        await staticPage
          .locator("main header")
          .evaluate((el) => getComputedStyle(el).getPropertyValue("--article-header"))
      ).trim(),
    ).toBe("present")
    await expect(staticPage.locator(".layout")).toHaveCSS("display", "grid")
    await expect(staticPage.locator(".layout")).toHaveCSS(
      "grid-template-columns",
      /^240px [0-9.]+px 180px$/,
    )
    await expect(staticPage.locator("main")).toHaveCSS("--docs-layout-content-width", "700px")
    await expect(staticPage.locator(".prose a")).toHaveCSS("color", "rgb(66, 96, 144)")
    await expect(staticPage.locator("code")).toHaveCSS("font-family", /Courier/)
    await expect(staticPage.locator("html")).toHaveAttribute("data-docs-preset", "manual")
    await expect(staticPage.locator("html")).toHaveAttribute("data-docs-density", "compact")
    await expect(staticPage.locator("html")).toHaveAttribute("data-docs-contrast", "increased")
    await expect(staticPage.locator(".sidebar")).toHaveCSS("--docs-layout-sticky-offset", "24px")
    await expect(staticPage.locator(".sidebar")).toHaveCSS("top", "88px")
    await expect(staticPage.locator(".prose p").first()).toHaveCSS("margin-bottom", "19px")
    await expect(staticPage.locator("a[data-manual-link=en]")).toHaveAttribute("href", "#install")
    await expect(staticPage.locator("h3[data-manual-heading]")).toHaveAttribute("id", "commands")
    await expect(staticPage.locator("main h1")).toHaveCSS("font-size", "33px")
    await expect(staticPage.locator(".prose h3")).toHaveCSS("font-size", "22px")
    await expect(staticPage.locator(".sidebar a").first()).toHaveCSS("font-size", "14px")
    const code = staticPage.locator("pre code")
    await expect(code.locator("[aria-hidden=true][data-docs-line]")).toHaveCount(2)
    expect(await code.textContent()).toBe("npm install\nnpm test\n")
    expect(
      await code
        .locator("[data-docs-line]")
        .last()
        .evaluate((el) => getComputedStyle(el, "::before").content),
    ).toBe('"2"')
    const staticNav = staticPage.getByRole("navigation", { name: "Manual chapters" })
    await expect(staticNav.getByRole("link", { name: "Start" })).toHaveAttribute(
      "aria-current",
      "page",
    )
    await staticPage.setViewportSize({ width: 390, height: 844 })
    const summary = staticNav.locator("details.nav-mobile > summary")
    await summary.focus()
    await summary.press("Enter")
    await staticNav.getByRole("link", { name: "Troubleshooting" }).click()
    await expect(staticPage.getByRole("heading", { level: 1 })).toHaveText("Troubleshooting")
    await staticPage.goto(setup)
    await staticPage
      .getByRole("navigation", { name: "Version", exact: true })
      .getByRole("link", { name: "v2" })
      .click()
    await expect(staticPage).toHaveURL(/\/reference\/version\/v2\/locale\/en\/setup\/$/)
    await staticPage
      .getByRole("navigation", { name: "Language" })
      .getByRole("link", { name: "Français" })
      .click()
    await expect(staticPage).toHaveURL(/\/reference\/version\/v2\/locale\/fr\/setup\/$/)
    await expect(staticPage.getByRole("heading", { level: 1 })).toHaveText("Installation pour v2")
    await staticPage.close()

    await page.goto(url + "?agent=1")
    await page.setViewportSize({ width: 390, height: 844 })
    const customNav = page.getByRole("navigation", { name: "Manual chapters" })
    const chapters = customNav.getByRole("button", { name: "Browse manual chapters" })
    await expect(chapters).toHaveAccessibleDescription("Choose a chapter.")
    await expect(chapters.locator('[aria-hidden="true"]')).toHaveText("☰")
    await page.waitForFunction(() => "docsAgent" in window)
    const action = await page.evaluate(() =>
      (
        window as unknown as { docsAgent: { act(input: unknown): Promise<{ ok: boolean }> } }
      ).docsAgent.act({
        steps: [{ ref: "Browse manual chapters", action: "setOpen", args: [true] }],
      }),
    )
    expect(action.ok).toBe(true)
    await expect(chapters).toHaveAttribute("aria-expanded", "true")
    await chapters.press("Space")
    await expect(chapters).toHaveAttribute("aria-expanded", "false")
    await chapters.press("Enter")
    await expect(customNav.getByRole("link", { name: "Start" })).toHaveAttribute(
      "aria-current",
      "page",
    )
    const help = customNav.locator("details.nav-folder")
    await expect(help.locator("summary").getByRole("link", { name: "installation" })).toBeVisible()
    await help.locator("summary").press("Enter")
    await expect(help.getByRole("link", { name: "Troubleshoot installation" })).toBeVisible()
    await customNav.getByRole("link", { name: "Troubleshooting", exact: true }).click()
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Troubleshooting")
    await page.setViewportSize({ width: 1280, height: 720 })
    await expect(customNav.getByRole("link", { name: "Troubleshooting" })).toHaveAttribute(
      "aria-current",
      "page",
    )
    await customNav.getByRole("link", { name: "Start" }).click()
    const picker = page.getByRole("group", { name: "Appearance" })
    const english = (name: string) => picker.getByRole("button", { name, exact: true })
    await expect(english("Dark")).toHaveAttribute("aria-pressed", "true")
    const other = await context.newPage()
    await other.goto(url)
    await english("System").click()
    await expect(
      other.getByRole("group", { name: "Appearance" }).getByRole("button", { name: "System" }),
    ).toHaveAttribute("aria-pressed", "true")
    await other.emulateMedia({ colorScheme: "light" })
    await expect(other.locator("body")).toHaveCSS("background-color", "rgb(252, 252, 252)")
    await other.route("**/*.js", (route) => route.abort())
    await other.reload()
    await expect(other.locator("body")).toHaveCSS("background-color", "rgb(252, 252, 252)")
    await other.close()

    const pageErrors: string[] = []
    page.on("pageerror", (error) => pageErrors.push(error.message))
    await page.goto(setup)
    await expect(english("System")).toHaveAttribute("aria-pressed", "true")
    await page
      .getByRole("navigation", { name: "Language" })
      .getByRole("link", { name: "Français" })
      .click()
    await expect(page).toHaveURL(/\/reference\/version\/v1\/locale\/fr\/setup\/$/)
    await expect(page.locator("main header")).toHaveAttribute("data-locale", "fr")
    const frenchPicker = page.getByRole("group", { name: "Apparence" })
    await expect(frenchPicker.getByRole("button", { name: "Système" })).toHaveAttribute(
      "aria-pressed",
      "true",
    )
    await frenchPicker.getByRole("button", { name: "Clair", exact: true }).click()
    await page
      .getByRole("navigation", { name: "Version", exact: true })
      .getByRole("link", { name: "v2" })
      .click()
    await expect(page).toHaveURL(/\/reference\/version\/v2\/locale\/fr\/setup\/$/)
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Installation pour v2")
    await expect(frenchPicker.getByRole("button", { name: "Clair" })).toHaveAttribute(
      "aria-pressed",
      "true",
    )
    await expect(customNav.getByRole("link", { name: "Installation pour v2" })).toHaveAttribute(
      "aria-current",
      "page",
    )
    await page
      .getByRole("navigation", { name: "Langue" })
      .getByRole("link", { name: "English" })
      .click()
    await expect(page).toHaveURL(/\/reference\/version\/v2\/locale\/en\/setup\/$/)
    await expect(english("Light")).toHaveAttribute("aria-pressed", "true")
    await expect(page.locator("html")).toHaveAttribute("data-docs-theme", "light")
    expect(pageErrors).toEqual([])

    await page.addInitScript(() =>
      Object.defineProperty(window, "localStorage", {
        get() {
          throw Error("Unavailable")
        },
      }),
    )
    await page.goto(url)
    await expect(english("Dark")).toHaveAttribute("aria-pressed", "true")
    await english("Light").click()
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(252, 252, 252)")

    const file = resolve(root, "docs.config.ts")
    const config = await readFile(file, "utf8")
    const pendingConfig = resolve(root, ".docs-sdk/theme-test-config.ts")
    for (const cssMode of ["replace-skin", "replace"]) {
      const next = server.next()
      await writeFile(
        pendingConfig,
        config.replace('appearance: "dark"', `cssMode: "${cssMode}", appearance: "dark"`),
      )
      await rename(pendingConfig, file)
      const rebuild = await next
      expect(rebuild, rebuild.type === "failed" ? rebuild.message : undefined).toMatchObject({
        type: "built",
      })
      const styles = links(await (await fetch(url)).text())
      const replacement = await staticContext.newPage()
      await replacement.goto(url)
      await expect(replacement.locator(".layout")).toHaveCSS("display", "block")
      await expect(replacement.locator("html")).toHaveCSS("--docs-color-accent", "#426090")
      if (cssMode === "replace-skin") {
        expect(styles).toHaveLength(3)
        await expect(replacement.locator("html")).toHaveCSS("--docs-layout-content-width", "700px")
      } else {
        expect(styles).toHaveLength(2)
        await expect(replacement.locator("html")).toHaveCSS("--docs-layout-content-width", "")
      }
      await replacement.close()
    }
  } finally {
    // Close live-reload connections before waiting for the dev server to drain.
    await Promise.all([context.close(), staticContext.close()])
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("embedded Docs themes scope controls and an island portal to each instance", async ({
  page,
}) => {
  const root = await mkdtemp(resolve(".docs-sdk/theme-embedded-"))
  const server = await createServer({
    root,
    configFile: false,
    server: { host: "127.0.0.1", port: 0, watch: null },
    logLevel: "error",
  })
  try {
    await writeFile(
      resolve(root, "index.html"),
      `
        <button data-slot="button">Host action</button>
        <main><h2>Host heading</h2></main>
        <section id="north" data-docs-page data-docs-theme-scope data-docs-theme="light">
          <div data-docs-island data-docs-component="Popup" data-docs-props="{}" data-docs-activation="eager"></div>
        </section>
        <section id="south" data-docs-page data-docs-theme-scope data-docs-theme="dark">
          <div data-docs-island data-docs-component="Popup" data-docs-props="{}" data-docs-activation="eager"></div>
        </section>
        <script type="module" src="/main.ts"></script>
      `,
    )
    await writeFile(
      resolve(root, "main.ts"),
      `
        import "@docs-sdk-dev/web/site.css"
        import "@docs-sdk-dev/web/default-theme.css"
        import "@docs-sdk-dev/web/ui-sdk-layout.css"
        import { mountContentIslands } from "@docs-sdk-dev/web/islands"
        import { resolveTheme } from "@docs-sdk-dev/core/theme"
        import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"

        const tokens = document.createElement("style")
        tokens.textContent = themeTokenStyles(resolveTheme({ tokens: { colors: {
          elevated: "#ffefd5", focus: "#000080",
        }, shape: { panelRadius: "12px" } } }), "#north")
        tokens.textContent += themeTokenStyles(resolveTheme({ tokens: { colors: {
          elevated: "#203450", focus: "#eca721",
        }, shape: { panelRadius: "4px" } } }), "#south")
        document.head.append(tokens)

        mountContentIslands(document, {
          Popup: async () => ({ host, portalRoot }) => {
            const popup = document.createElement("div")
            popup.dataset.slot = "popover-content"
            popup.popover = "auto"
            popup.textContent = "Scoped popup"
            portalRoot.append(popup)
            const name = portalRoot.id
            popup.id = name + "-popup"
            const trigger = document.createElement("button")
            trigger.dataset.slot = "button"
            trigger.setAttribute("popovertarget", popup.id)
            trigger.textContent = "Open " + name
            host.append(trigger)
            return () => popup.remove()
          },
        }, { signal: new AbortController().signal }, () => () => {})
      `,
    )
    await server.listen()
    await page.goto(server.resolvedUrls!.local[0]!)
    const host = page.getByRole("button", { name: "Host action" })
    await expect(host).toHaveCSS("display", "inline-block")
    const hostHeading = page.getByRole("heading", { name: "Host heading" })
    expect(
      await hostHeading.evaluate((heading) => getComputedStyle(heading, "::after").content),
    ).toBe("none")
    for (const [id, color, radius] of [
      ["north", "rgb(255, 239, 213)", "12px"],
      ["south", "rgb(32, 52, 80)", "4px"],
    ]) {
      const trigger = page.getByRole("button", { name: "Open " + id })
      const popup = page.locator(`#${id} > [popover]`)
      await expect(trigger).toHaveCSS("display", "inline-flex")
      await trigger.click()
      await expect(popup).toBeVisible()
      await expect(popup).toHaveCSS("background-color", color!)
      await expect(popup).toHaveCSS("border-radius", radius!)
      await page.keyboard.press("Escape")
      await expect(popup).toBeHidden()
    }
  } finally {
    await server.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("Fumadocs builds a desktop rail and a keyboard-accessible mobile outline", async ({
  browser,
  page,
}) => {
  test.setTimeout(90_000)
  page.setDefaultTimeout(8_000)
  const root = await mkdtemp(resolve(".docs-sdk/theme-fumadocs-"))
  const staticContext = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  })
  let server: Awaited<ReturnType<typeof serveDev>> | undefined
  try {
    await cp(resolve("tests/fixtures/theme-site/content"), resolve(root, "content"), {
      recursive: true,
    })
    await mkdir(resolve(root, "site/examples"), { recursive: true })
    await cp(resolve("apps/playground/site/card.tsx"), resolve(root, "site/card.tsx"))
    await cp(
      resolve("apps/playground/site/examples/callout.tsx"),
      resolve(root, "site/examples/callout.tsx"),
    )
    await mkdir(resolve(root, "content/pages/reference"), { recursive: true })
    await writeFile(
      resolve(root, "content/pages/reference/options.md"),
      "# Options\n\nReference options to Install.\n",
    )
    await mkdir(resolve(root, "content/pages/guide/tools"), { recursive: true })
    await writeFile(
      resolve(root, "content/pages/guide/tools/notes.md"),
      "# Tool notes\n\nNotes about tools.\n",
    )
    await writeFile(
      resolve(root, "content/pages/guide/tools/setup.md"),
      "# Tool setup\n\nSet up the tool.\n",
    )
    const longTitle = "ZConfigureAnExtremelyLongCustomIdentifierWithoutBreakingSidebarNavigation"
    await writeFile(
      resolve(root, "content/pages/guide/tools/z-overflow.md"),
      `# ${longTitle}\n\nLong title.\n`,
    )
    const article = resolve(root, "content/pages/guide/start.md")
    const paragraphs =
      "Keep the setup notes visible while verifying the current section.\n\n".repeat(30)
    await writeFile(
      article,
      `${await readFile(article, "utf8")}\n${paragraphs}#### Verify\n\n${paragraphs}## Complete\n\n${paragraphs}` +
        '\n```sh title="Verification command"\nbun run check\n```\n',
    )
    await writeFile(
      resolve(root, "docs.config.ts"),
      `import { componentReference } from "@docs-sdk-dev/solid/component-reference"
export default {
  site: { title: "Field manual", theme: { preset: "fumadocs", skin: "fumadocs", appearance: "dark" } },
  collections: [componentReference({ id: "components", scope: "components", entries: [{
    id: "callout", title: "Callout", data: { source: "site/card.tsx", export: "Callout", example: "site/examples/callout.tsx",
      summary: "Highlight a prerequisite.", accessibility: "Read the title and description in order." },
  }] })],
}`,
    )
    server = await serveDev(root, { port: 0, log() {} })
    const url = new URL("/guide/start/", server.url).href
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(url)
    await expect(page.locator("html")).toHaveAttribute("data-docs-preset", "fumadocs")
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(18, 18, 18)")
    await expect(page.getByRole("link", { name: "View as Markdown" })).toHaveAttribute(
      "href",
      "/content/guide/start/index.md",
    )
    await expect(page.getByRole("link", { name: "View as Markdown" })).toHaveCSS(
      "text-decoration-line",
      "underline",
    )
    await expect(page.getByRole("link", { name: "Agent index" })).toHaveAttribute(
      "href",
      "/llms.txt",
    )
    await expect(page.locator("footer.site-footer")).toHaveCount(0)
    const codeFigure = page
      .locator("figure")
      .filter({ has: page.locator("figcaption", { hasText: "Verification command" }) })
    const codeBlock = codeFigure.locator(".fumadocs-code > pre")
    const copy = codeFigure.getByRole("button", { name: "Copy" })
    await expect(copy).toBeVisible()
    const [codeBox, copyBox] = await Promise.all([codeBlock.boundingBox(), copy.boundingBox()])
    expect(copyBox!.y).toBeGreaterThan(codeBox!.y)
    const desktopLink = page
      .locator(".sidebar-desktop")
      .getByRole("link", { name: "Start", exact: true })
    await expect(desktopLink).toHaveAttribute("aria-current", "page")
    const desktopSections = page.locator(".topbar .section-picker")
    await desktopSections.locator("summary").press("Enter")
    await expect(desktopSections.getByRole("link", { name: "Reference" })).toBeVisible()
    await desktopSections.locator("summary").press("Escape")
    await expect(desktopSections).not.toHaveAttribute("open", "")
    const railToggle = page.getByRole("button", { name: "Toggle sidebar" })
    await expect(railToggle).toHaveAttribute("aria-expanded", "true")
    await railToggle.press("Enter")
    await expect(page.locator("#docs-sidebar")).toBeHidden()
    await page.reload()
    await expect(railToggle).toHaveAttribute("aria-expanded", "false")
    await railToggle.press("Space")
    await expect(page.locator("#docs-sidebar")).toBeVisible()
    await page.getByRole("button", { name: "Dark" }).click()
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(245, 245, 245)")
    await page.getByRole("button", { name: /^Search/ }).click()
    await expect(page.getByRole("dialog")).toBeVisible()
    const query = page.getByRole("combobox", { name: "Search query" })
    await expect(query).toBeFocused()
    await query.fill("Install")
    await expect(page.getByRole("dialog").locator("mark").first()).toBeVisible()
    await expect(page.getByRole("option", { name: "Options" })).toBeVisible()
    const currentContext = page.getByRole("button", { name: "Current context" })
    await currentContext.click()
    await expect(currentContext).toHaveAttribute("aria-pressed", "true")
    await expect(page.getByRole("option", { name: "Options" })).toHaveCount(0)
    await expect(page.getByRole("dialog").locator("mark").first()).toBeVisible()
    await page.getByRole("button", { name: "Clear search" }).click()
    await expect(query).toBeFocused()
    await expect(query).toHaveValue("")
    await expect(page.getByRole("option")).toHaveCount(0)
    await query.press("Escape")
    await expect(page.getByRole("dialog")).toBeHidden()
    await expect(page.getByRole("button", { name: "Search", exact: true })).toBeFocused()
    await page.getByRole("button", { name: "Search", exact: true }).click()
    await page.getByRole("button", { name: "Close search" }).click()
    await expect(page.getByRole("dialog")).toBeHidden()
    const desktopToc = page.locator(".outline").getByRole("navigation", { name: "On this page" })
    const verify = desktopToc.getByRole("link", { name: "Verify" })
    await expect(verify).toHaveAttribute("data-depth", "4")
    await expect(desktopToc.locator(".fumadocs-toc-track path").first()).toHaveAttribute("d", /C/)
    const thumb = desktopToc.locator(".fumadocs-toc-thumb")
    await expect(thumb).toHaveCSS("transition-property", "offset-distance, opacity")
    await page.locator("#verify").evaluate((element) => element.scrollIntoView())
    await expect(verify).toHaveAttribute("aria-current", "location")
    await expect(thumb).toHaveCSS("opacity", "1")
    await expect(desktopToc.locator(".fumadocs-toc-highlight")).not.toHaveCSS(
      "clip-path",
      "polygon(0px 0px, 100% 0px, 100% 0px, 0px 0px)",
    )

    const staticPage = await staticContext.newPage()
    await staticPage.goto(url)
    const menu = staticPage.locator(".nav-mobile > summary")
    await menu.press("Enter")
    await expect(
      staticPage.getByRole("link", { name: "Troubleshooting", exact: true }),
    ).toBeVisible()
    await menu.press("Enter")
    await staticPage.locator(".fumadocs-toc-popover summary").press("Enter")
    await staticPage
      .getByRole("navigation", { name: "On this page" })
      .getByRole("link", { name: "Install" })
      .click()
    await expect(staticPage).toHaveURL(url + "#install")

    await page.setViewportSize({ width: 390, height: 844 })
    const drawerTrigger = page.getByRole("button", { name: "Menu", exact: true })
    await drawerTrigger.press("Enter")
    const drawer = page.getByRole("dialog", { name: "Documentation" })
    await expect(drawer).toBeVisible()
    await expect(drawer).toHaveCSS("transition-property", "translate, overlay, display")
    await expect(drawer.getByRole("link", { name: "Troubleshooting", exact: true })).toBeVisible()
    await expect(drawer.getByRole("button", { name: "Dark" })).toHaveAttribute(
      "aria-pressed",
      "false",
    )
    const mobileSections = drawer.locator(".section-picker")
    await mobileSections.locator("summary").press("Enter")
    await expect(mobileSections.getByRole("link", { name: "Reference" })).toBeVisible()
    await mobileSections.locator("summary").press("Escape")
    await expect(mobileSections).not.toHaveAttribute("open", "")
    await expect(drawer).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(drawer).toBeHidden()
    await expect(drawerTrigger).toBeFocused()
    const summary = page.locator(".fumadocs-toc-popover summary")
    const panel = page.locator("#docs-toc-panel")
    await expect(desktopToc).toBeHidden()
    await expect(summary).toHaveAttribute("aria-controls", "docs-toc-panel")
    await expect(panel).toHaveCSS("transition-duration", "0.15s, 0.15s, 0.15s")
    await panel.evaluate((element) =>
      element.addEventListener("transitionrun", (event) => {
        if (
          event instanceof TransitionEvent &&
          event.target === element &&
          ["height", "block-size"].includes(event.propertyName)
        )
          element.setAttribute("data-test-size-transition", "")
      }),
    )
    await summary.press("Enter")
    await expect(panel).toHaveAttribute("data-panel-open", "")
    await expect(panel).toHaveAttribute("data-test-size-transition", "")
    await page.keyboard.press("Escape")
    await expect(summary).toHaveAttribute("aria-expanded", "false")
    await expect(summary).toBeFocused()
    await expect(panel).toBeHidden()
    await page.emulateMedia({ reducedMotion: "reduce" })
    await expect(panel).toHaveCSS("transition-duration", "0s")
    await summary.press("Enter")
    await page
      .getByRole("navigation", { name: "On this page" })
      .getByRole("link", { name: "Install" })
      .click()
    await expect(page).toHaveURL(url + "#install")
    await expect(summary).toHaveAttribute("aria-expanded", "false")
    await expect(page.locator("#install")).toBeFocused()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)

    await page.goto(new URL("/components/callout/", server.url).href)
    await expect(page.getByRole("navigation", { name: "Pages" })).toHaveCount(0)
    const preview = page.locator(".doc-preview-surface")
    await expect(preview.getByText("Before publishing", { exact: true })).toBeVisible()
    await preview.getByRole("button", { name: "Props", exact: true }).click()
    await preview.getByRole("textbox", { name: "title", exact: true }).fill("Check publication")
    await expect(preview.getByText("Check publication", { exact: true })).toBeVisible()
    await preview.getByRole("button", { name: "Reset props" }).click()
    await expect(preview.getByText("Before publishing", { exact: true })).toBeVisible()
    await staticPage.goto(new URL("/components/callout/", server.url).href)
    await expect(staticPage.getByText("Enable JavaScript to try this example.")).toBeVisible()
    const calloutLink = page
      .locator(".sidebar-desktop")
      .getByRole("link", { name: "Callout", exact: true })
    for (const width of [834, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await expect(calloutLink).toBeVisible()
      const hit = await calloutLink.evaluate((link) => {
        const rail = link.closest<HTMLElement>(".fumadocs-rail")!
        const nav = link.closest("nav")!
        const tr = link.getBoundingClientRect()
        const right =
          rail.getBoundingClientRect().left +
          rail.clientWidth -
          parseFloat(getComputedStyle(nav).paddingInlineEnd)
        return document.elementFromPoint(right - 2, tr.top + tr.height / 2) === link
      })
      expect(hit, "a one-item section reaches the rail's right gutter").toBe(true)
    }
    await page.goto(new URL("/guide/tools/notes/", server.url).href)
    const nestedLink = page.locator(".sidebar-desktop").getByRole("link", { name: "Tool notes" })
    expect(
      await nestedLink.evaluate(
        (link) => getComputedStyle(link, "::before").borderInlineStartWidth,
      ),
    ).toBe("1px")
    const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" })
    await expect(breadcrumb).toHaveText("Tools")
    await expect(breadcrumb.getByRole("link")).toHaveCount(0)
    const sidebar = page.locator(".sidebar-desktop")
    const folder = sidebar.locator("details.sidebar-folder")
    const start = sidebar.getByRole("link", { name: "Start", exact: true })
    const fillsNavigation = async (row: typeof start) => {
      const { rowWidth, listWidth } = await row.evaluate((el) => ({
        rowWidth: el.getBoundingClientRect().width,
        listWidth: el.closest("nav")!.querySelector("ul")!.getBoundingClientRect().width,
      }))
      expect(rowWidth).toBeCloseTo(listWidth, 1)
    }
    for (const width of [1440, 834]) {
      await page.setViewportSize({ width, height: 900 })
      for (const row of [start, nestedLink, folder.locator("summary")]) await fillsNavigation(row)
    }
    const longLink = sidebar.getByRole("link", { name: longTitle, exact: true })
    expect(await longLink.evaluate((el) => el.scrollWidth === el.clientWidth)).toBe(true)
    await folder.locator("summary").click()
    await expect(nestedLink).toBeHidden()
    await page.locator("main .fumadocs-adjacent a[rel=next]").click()
    await expect(page.getByRole("heading", { name: "Tool setup", level: 1 })).toBeVisible()
    await expect(folder).toHaveAttribute("open", "")
    await expect(sidebar.getByRole("link", { name: "Tool setup", exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    )
    const shell = await page.evaluateHandle(() => ({
      sidebar: document.querySelector(".sidebar-desktop"),
      drawer: document.querySelector(".fumadocs-drawer"),
      folder: document.querySelector(".sidebar-desktop .sidebar-folder"),
      search: document.querySelector(".search-trigger"),
    }))
    await start.click()
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Start")
    await expect(start).toHaveAttribute("aria-current", "page")
    await expect(folder).toHaveAttribute("open", "")
    expect(
      await shell.evaluate((nodes) => Object.values(nodes).every((node) => node?.isConnected)),
    ).toBe(true)
    await page.setViewportSize({ width: 390, height: 844 })
    await drawerTrigger.click()
    const drawerFolder = drawer.locator("details.sidebar-folder")
    const drawerSummary = drawerFolder.locator("summary")
    if (!(await drawerFolder.evaluate((details: HTMLDetailsElement) => details.open)))
      await drawerSummary.click()
    const drawerLongLink = drawer.getByRole("link", { name: longTitle, exact: true })
    await expect(drawerLongLink).toBeVisible()
    expect(await drawerLongLink.evaluate((el) => el.scrollWidth === el.clientWidth)).toBe(true)
    await drawerSummary.click()
    await expect(drawerLongLink).toBeHidden()
    const mobileLink = drawer.getByRole("link", { name: "Troubleshooting", exact: true })
    await fillsNavigation(mobileLink)
    await mobileLink.click()
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Troubleshooting")
    await expect(drawer).toBeHidden()
    await expect(page.locator("main")).toBeFocused()
    expect(
      await shell.evaluate((nodes) => Object.values(nodes).every((node) => node?.isConnected)),
    ).toBe(true)
  } finally {
    await Promise.all([page.close(), staticContext.close()])
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("a Site layout places the page regions independently and keeps a single working search", async ({
  browser,
  page,
}) => {
  test.setTimeout(90_000)
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/layout-site-"))
  const plain = await browser.newPage({ javaScriptEnabled: false })
  let dev: Awaited<ReturnType<typeof serveDev>> | undefined
  try {
    await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
    await mkdir(resolve(root, "site"))
    await mkdir(resolve(root, "content/pages/guide/@version=v2"))
    await writeFile(
      resolve(root, "docs.config.ts"),
      'export default { site: { theme: { navigationPreset: "sidebar" } } }',
    )
    await writeFile(
      resolve(root, "content/pages/guide/start.md"),
      "# Start\n\n## Begin\n\nStart the server.\n",
    )
    await writeFile(
      resolve(root, "content/pages/guide/@version=v2/recovery.md"),
      "---\nreaderLayout: chapters\n---\n# Recovery\n\n## Retry window\n\nWait forty seconds.\n",
    )
    await writeFile(
      resolve(root, "site/theme.tsx"),
      `
      import type { SolidDocsTheme } from "@docs-sdk-dev/solid/theme"
      export default {
        Header: ({ children }) => <div data-custom-header>{children}</div>,
        OutlineActions: ({ children, document }) => <>{children}<a href="#main">Back to {document.title}</a></>,
        Layout: ({ regions, document, siteTitle, locale }) => (
          <div data-manual={document.route} lang={locale} aria-label={siteTitle}>
            <section data-area="find">{regions.search()}</section>
            <div data-area="brand">{regions.header()}</div>
            {document.meta?.readerLayout === "chapters" ? <>
              <div data-area="title">{regions.articleHeader()}</div>
              <main id="main" tabindex="-1" data-area="body">{regions.content()}</main>
              <div data-area="neighbors">{regions.pagination()}</div>
            </> : <div data-area="read">{regions.article()}</div>}
            <div data-area="contents">{regions.outline()}</div>
            <div data-area="chapters">{regions.navigation()}</div>
            <div data-area="links">{regions.footer()}</div>
          </div>
        ),
      } satisfies SolidDocsTheme
    `,
    )
    dev = await serveDev(root, { port: 0, log() {} })
    const start = new URL("/guide/start/", dev.url).href
    const html = await readFile(resolve(root, "dist/site/guide/start/index.html"), "utf8")
    expect(html).toContain('data-manual="/guide/start/"')
    await plain.goto(start)
    const reading = plain.locator('[data-area="read"]')
    await expect(reading.getByRole("heading", { name: "Start", exact: true })).toBeVisible()
    await expect(plain.locator('[data-area="brand"] [data-custom-header] header')).toHaveCount(1)
    await expect(plain.locator('[data-area="chapters"] [data-slot="docs-sidebar"]')).toHaveCount(1)
    const contents = plain
      .locator('[data-area="contents"]')
      .getByRole("navigation", { name: "On this page" })
    const begin = contents.getByRole("link", { name: "Begin" })
    await expect(begin).toHaveCount(1)
    await expect(contents.getByRole("list")).toHaveCount(1)
    await expect(contents.locator("summary")).toHaveCount(0)
    await expect(
      plain.locator('[data-area="contents"]').getByRole("link", { name: "Back to Start" }),
    ).toHaveAttribute("href", "#main")
    const chapter = plain
      .locator('[data-area="chapters"]')
      .getByRole("link", { name: "Recovery", exact: true })
    await expect(chapter).toHaveCount(1)
    await begin.hover()
    await begin.focus()
    await begin.press("Enter")
    await expect(plain.locator("h2:target")).toHaveText("Begin")
    await expect(reading.locator(".ui-mobile-outline")).toHaveCount(0)
    await expect(plain.locator('[data-area="links"] footer')).toHaveCount(1)
    const skip = plain.getByRole("link", { name: "Skip to content" })
    await skip.focus()
    await skip.press("Enter")
    await expect(plain.locator("main:target")).toHaveAttribute("id", "main")
    await page.goto(start)
    await expect(page.locator("[data-docs-search]")).toHaveCount(1)
    await page
      .locator('[data-area="find"]')
      .getByRole("button", { name: /^Search/ })
      .click()
    const query = page.getByRole("combobox", { name: "Search query" })
    await query.fill("retry window")
    await page.getByRole("option").filter({ hasText: "Recovery" }).first().click()
    await expect(page.getByRole("heading", { name: "Recovery", exact: true })).toBeVisible()
    await expect(page.locator("[data-manual]")).toHaveAttribute(
      "data-manual",
      "/guide/version/v2/recovery/",
    )
    await expect(page.locator('[data-area="title"] h1')).toHaveText("Recovery")
    await expect(page.locator("main")).toHaveCount(1)
    await expect(page.locator("main")).toContainText("Wait forty seconds.")
    await expect(page.locator("main h1")).toHaveCount(0)
    await expect(page.locator('[data-area="neighbors"] nav')).toHaveCount(1)
    const selected = new URL(page.url())
    selected.searchParams.set("agent", "1")
    await page.goto(selected.href)
    await expect
      .poll(() =>
        page.evaluate(() =>
          (
            window as unknown as {
              docsAgent?: { context(): { markdown: string; dimensions: Record<string, string> } }
            }
          ).docsAgent?.context(),
        ),
      )
      .toMatchObject({
        markdown: "/content/guide/version/v2/recovery/index.md",
        dimensions: { version: "v2" },
      })
    const skipToBody = page.getByRole("link", { name: "Skip to content" })
    await skipToBody.focus()
    await skipToBody.press("Enter")
    await expect(page.locator("main")).toBeFocused()

    const next = dev.next()
    const pendingTheme = resolve(root, ".docs-sdk/theme-test.tsx")
    await writeFile(
      pendingTheme,
      "export default { EmbeddedLayout: () => <aside>Embedded only</aside> }",
    )
    await rename(pendingTheme, resolve(root, "site/theme.tsx"))
    const rebuild = await next
    expect(rebuild, rebuild.type === "failed" ? rebuild.message : undefined).toMatchObject({
      type: "built",
    })
    await expect(page.locator("html")).toHaveAttribute("data-docs-soft-navigation", "")
    await expect(page.getByRole("banner").getByRole("button", { name: /^Search/ })).toBeVisible()
    await expect(page.getByText("Embedded only")).toHaveCount(0)
  } finally {
    await plain.close()
    await page.close()
    await dev?.close()
    await rm(root, { recursive: true, force: true })
  }
})
