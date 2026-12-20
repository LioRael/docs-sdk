import { expect, test, type Locator } from "@playwright/test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { buildSite } from "@docs-sdk-dev/site/build"
import { servePreview } from "@docs-sdk-dev/site/dev"

for (const renderer of ["solid", "react"] as const)
  test(
    "a " +
      renderer +
      " Site author composes navigation views and editions independently of their sources",
    async ({ browser, page }) => {
      test.setTimeout(90_000)
      await mkdir(".docs-sdk", { recursive: true })
      const root = await mkdtemp(resolve(".docs-sdk/navigation-composition-"))
      const config = `export default {
    site: { renderer: "${renderer}" },
    editions: { defaultLocale: "en", locales: ["en", "zh-CN"], defaultVersion: "v2" },
    urls: { editions: "values", omitDefaults: true },
  }`
      const write = async (path: string, text: string) => {
        const target = join(root, path)
        await mkdir(dirname(target), { recursive: true })
        await writeFile(target, text)
      }
      const servers: Awaited<ReturnType<typeof servePreview>>[] = []
      const publish = async () => {
        await buildSite(root)
        const server = await servePreview(root, { host: "127.0.0.1", port: 0 })
        servers.push(server)
        return server.url.replace(/\/$/, "")
      }
      try {
        await Promise.all([
          write("docs.config.ts", config),
          write(
            "content/pages/guide/@locale=en/@version=v2/install.md",
            "# Install v2\n\n## Requirements\n\nInstall a JDK.",
          ),
          write("content/pages/guide/@locale=en/@version=v1/install.md", "# Install v1"),
          write("content/pages/guide/@locale=zh-CN/@version=v2/install.md", "# 安装 v2"),
          write("content/pages/reference/overview.md", "# Reference"),
        ])
        const route = "/guide/install/"
        const unconfigured = await publish()
        await page.goto(unconfigured + route)
        await expect(
          page.locator('[data-docs-nav="primary"], [data-slot="docs-sidebar"]'),
        ).toHaveCount(0)
        await expect(page.locator('[data-docs-switcher], [data-slot="edition-list"]')).toHaveCount(
          0,
        )
        const assertArticleWidth = async () => {
          const article = page.getByRole("main")
          for (const width of [1440, 960, 390]) {
            await page.setViewportSize({ width, height: 844 })
            await expect
              .poll(async () => (await article.boundingBox())?.width)
              .toBeGreaterThan(Math.min(700, width * 0.65))
          }
        }
        await assertArticleWidth()

        await servers.pop()?.close()
        await write(
          "docs.config.ts",
          config.replace(
            `site: { renderer: "${renderer}" },`,
            `site: { renderer: "${renderer}", theme: { preset: "custom", presets: [{ id: "custom", title: "Custom", tokens: {} }] } },`,
          ),
        )
        const custom = await publish()
        await page.goto(custom + route)
        await assertArticleWidth()
        await page.setViewportSize({ width: 1280, height: 720 })
        await write("docs.config.ts", config)

        await Promise.all([
          write(
            "content/navigation/sections.navigation.ts",
            `import { defineNavigation, nav } from "@docs-sdk-dev/core"
        export default defineNavigation([nav.directory("guide"), nav.directory("reference")])`,
          ),
          write(
            "site/theme.tsx",
            `import { defineTheme } from "@docs-sdk-dev/${renderer}/theme"
        export default defineTheme({ slots: {
          "header.navigation": ({ navigationView }) =>
            navigationView?.("sections", { presentation: "picker", label: "Sections" }),
          "navigation.desktop": ({ navigationView }) =>
            navigationView?.("sections", { presentation: "links", label: "Desktop sections" }),
          "navigation.mobile": ({ navigationView }) =>
            navigationView?.("sections", { presentation: "tree", label: "Contents" }),
          "header.dimensions": ({ dimensionControls }) =>
            dimensionControls?.("header", "version", { presentation: "picker", unavailable: "disable" }),
          "article.before": ({ dimensionControls }) =>
            dimensionControls?.("article", "locale", { presentation: "links" }),
        }})`,
          ),
        ])
        await servers.pop()?.close()
        const composed = await publish()
        await page.goto(composed + route)
        await page.getByRole("combobox", { name: "Sections" }).click()
        await page.getByRole("option", { name: "Reference" }).click()
        await expect(page).toHaveURL((url) => url.pathname === "/reference/overview/")
        await page.goto(composed + route)
        await expect(page.locator("[data-docs-nav=primary]")).toHaveCount(0)
        await expect(
          page.getByRole("banner").getByRole("combobox", { name: "Version" }),
        ).toBeVisible()
        await expect(
          page
            .getByRole("navigation", { name: "Desktop sections" })
            .getByRole("link", { name: "Reference" }),
        ).toBeVisible()
        await page.getByRole("main").getByRole("link", { name: "简体中文", exact: true }).click()
        await expect(page).toHaveURL(composed + "/zh-CN" + route)
        await expect(page.getByRole("heading", { name: "安装 v2" })).toBeVisible()
        await page.getByRole("combobox", { name: "版本" }).click()
        await expect(page.getByRole("option", { name: /v1/ })).toBeDisabled()
        await page.keyboard.press("Escape")

        await page.setViewportSize({ width: 390, height: 844 })
        await page.goto(composed + route)
        await page.getByRole("button", { name: "Menu", exact: true }).click()
        await expect(
          page
            .getByRole("navigation", { name: "Contents" })
            .getByRole("link", { name: "Install v2" }),
        ).toBeVisible()

        const staticPage = await browser.newPage({ javaScriptEnabled: false })
        try {
          await staticPage.goto(composed + route)
          await staticPage.locator(".bar details[data-docs-edition-picker] > summary").click()
          await staticPage
            .getByRole("link", { name: "v1", exact: true })
            .filter({ visible: true })
            .click()
          await expect(staticPage).toHaveURL(composed + "/v1" + route)
        } finally {
          await staticPage.close()
        }
      } finally {
        await Promise.all(servers.map((server) => server.close()))
        await rm(root, { recursive: true, force: true })
      }
    },
  )

async function expectFullWidth(control: Locator) {
  await expect
    .poll(() =>
      control.evaluate((trigger) => {
        const container = trigger.closest(
          ".docs-composition, .docs-navigation-filters, .docs-header-preferences, .docs-drawer-dimensions",
        )!
        const row = container.getBoundingClientRect()
        const style = getComputedStyle(container)
        const box = trigger.getBoundingClientRect()
        return Math.max(
          Math.abs(row.left + parseFloat(style.paddingLeft) - box.left),
          Math.abs(row.right - parseFloat(style.paddingRight) - box.right),
        )
      }),
    )
    .toBeLessThan(1)
}

for (const renderer of ["solid", "react"] as const)
  test(
    "a docked " +
      renderer +
      " Site keeps the active branch and conditional preferences in the drawer and sidebar",
    async ({ browser }) => {
      test.setTimeout(90_000)
      await mkdir(".docs-sdk", { recursive: true })
      const root = await mkdtemp(resolve(".docs-sdk/docked-"))
      let server: Awaited<ReturnType<typeof servePreview>> | undefined
      try {
        await mkdir(join(root, "content/pages/guide"), { recursive: true })
        await mkdir(join(root, "site"), { recursive: true })
        await writeFile(
          join(root, "site/theme.tsx"),
          `import {defineTheme} from "@docs-sdk-dev/${renderer}/theme"
      export default defineTheme({chromeComponents:{feedback:()=> <a href="/feedback/">Feedback</a>}})`,
        )
        for (const id of ["start", "api", "local"])
          await writeFile(
            join(root, "content/pages/guide", id + ".md"),
            "# " + id + "\n\n## Setup\n\nInstall.",
          )
        await writeFile(
          join(root, "docs.config.ts"),
          `import { nav } from "@docs-sdk-dev/site/config"
      export default {
        dimensions:{
          platform:{kind:"preference",values:["Desktop","Tablet"],default:"Desktop",persistence:"local"},
          runtime:{kind:"preference",values:["Stable","Nightly"],default:"Stable",when:{platform:"Tablet"}},
          internal:{kind:"preference",values:["Never","Show"],default:"Never"},
          solo:{kind:"preference",values:["One"],default:"One"}
        },
        site:{renderer:"${renderer}",
          navigation:{views:{library:[
            nav.group("Cloud",[nav.document("guide/start"),nav.document("guide/api")]),
            nav.group("Local",[nav.document("guide/local")])
          ]}},
          theme:{palette:"blue",chrome:{header:"hidden",tree:{view:"library",depth:1},regions:{
            brand:[{view:"library",presentation:"picker",label:"Environment"}],
            primary:[{view:"library",presentation:"tabs"}],
            before:[{action:"search"},{dimension:"platform",presentation:"segmented"},{dimension:"runtime"},{dimension:"solo"},{href:"/tablet/",label:"Tablet guide",when:{platform:"Tablet"}}],
            after:[{href:"https://example.com",label:"Community"}],
            actions:[{action:"feedback"}],
            article:[{href:"/guide/api/",label:"API reference"}],
            outline:[{href:"/guide/start/",label:"Start here"}]
          }}}
        }
      }`,
        )
        await buildSite(root)
        server = await servePreview(root, { host: "127.0.0.1", port: 0 })
        for (const width of [1280, 390]) {
          const page = await browser.newPage({ viewport: { width, height: 820 } })
          await page.goto(new URL("/guide/start/", server.url).href)
          if (width === 1280) {
            await expect(page.getByRole("link", { name: "Feedback" })).toBeVisible()
            for (const region of [
              "brand",
              "primary",
              "actions",
              "before",
              "after",
              "article",
              "outline",
            ])
              await expect(
                page.locator('[data-region="' + region + '"]:visible').first(),
              ).toBeVisible()
          }
          if (width === 390)
            await page
              .locator(".nav-mobile > summary, .docs-mobile-menu-trigger")
              .filter({ visible: true })
              .first()
              .click()
          const selected = page.locator('[data-presentation="tabs"] a[aria-current]:visible')
          await expect(selected).toHaveText("Cloud")
          await expect(selected).toHaveCSS("border-radius", "10px")
          await expect(selected).toHaveCSS("box-shadow", "none")
          await expect(page.getByRole("combobox", { name: "Environment" })).toHaveCount(1)
          await expect(page.locator('[data-docs-switcher="internal"]')).toHaveCount(0)
          await expect(
            page.locator(
              '[data-docs-switcher="solo"]:visible,[data-docs-switcher="runtime"]:visible',
            ),
          ).toHaveCount(0)
          const rail = await page.locator(".ui-sidebar-rail").elementHandle()
          const guide = page.getByRole("link", { name: "Tablet guide" })
          await expect(guide).toHaveCount(0)
          await page.getByText("Tablet", { exact: true }).filter({ visible: true }).click()
          const runtime = page
            .locator('[data-docs-switcher="runtime"]:visible')
            .getByRole("combobox")
          const segmented = page.locator("[data-docs-segmented-control]:visible")
          await expect(guide).toBeVisible()
          await expect(runtime).toBeVisible()
          await expect(runtime.locator(".islands-dimension-label")).toHaveText("Runtime")
          await expect(runtime).toHaveCSS("padding-inline-start", "8px")
          await expectFullWidth(runtime)
          await expectFullWidth(segmented)
          await runtime.click()
          await expect(page.getByRole("option", { name: "Nightly" })).toBeVisible()
          await page.keyboard.press("Escape")
          await expect(runtime).toHaveAttribute("aria-expanded", "false")
          await page.getByRole("link", { name: "api", exact: true }).click()
          await expect(page).toHaveURL(/guide\/api\/\?ctx.platform=Tablet/)
          expect(await rail!.evaluate((node) => node.isConnected)).toBe(true)
          const search = page.locator('[data-docs-chrome-action="search"] button:visible')
          for (let attempt = 0; attempt < 2; attempt++) {
            if (width === 390)
              await page
                .locator(".nav-mobile > summary, .docs-mobile-menu-trigger")
                .filter({ visible: true })
                .first()
                .click()
            await expect(search).toHaveCSS("box-shadow", "none")
            if (width === 390) await expect(search).toHaveCSS("width", "32px")
            await search.click()
            await expect(page.locator("[data-docs-search-loading]")).toHaveCount(0)
            const field = page.locator('[data-slot="command-input"]:visible')
            await expect(field).toBeFocused()
            if (attempt === 0) await field.fill("Settings")
            await page.keyboard.press("Escape")
            await expect(field).toHaveCount(0)
          }
          await page.close()
        }
      } finally {
        await server?.close()
        await rm(root, { recursive: true, force: true })
      }
    },
  )

for (const renderer of ["solid", "react"] as const)
  test(`${renderer} Site does not reserve navigation space for unavailable selectors`, async ({
    page,
  }) => {
    test.setTimeout(90_000)
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/selector-slots-"))
    let server: Awaited<ReturnType<typeof servePreview>> | undefined
    try {
      await mkdir(join(root, "content"), { recursive: true })
      await writeFile(join(root, "content/start.md"), "# Start\n\n## Read\n\nFirst paragraph.")
      await writeFile(join(root, "content/next.md"), "# Next\n\nAnother page.")
      await writeFile(
        join(root, "docs.config.ts"),
        `export default {
          dimensions: {
            mode: { kind: "preference", values: ["Basic", "Expert"], default: "Basic" },
            output: { kind: "preference", values: ["Reports", "Events"], default: "Reports", when: {mode: "Expert"} },
            solo: { kind: "preference", values: ["One"], default: "One" }
          },
          site: {
            renderer: "${renderer}",
            theme: { navigationPreset: "sidebar", chrome: { selectors: ["unregistered", "output", "solo"] } }
          }
        }`,
      )
      await buildSite(root)
      server = await servePreview(root, { host: "127.0.0.1", port: 0 })
      const url = new URL("/start/", server.url)
      for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 820 })
        for (const active of [false, true]) {
          url.search = active ? "?ctx.mode=Expert" : ""
          await page.goto(url.href)
          if (width === 390)
            await page
              .locator(".nav-mobile > summary, .docs-mobile-menu-trigger")
              .filter({ visible: true })
              .first()
              .click()
          const output = page.locator('[data-docs-switcher="output"]:visible')
          await expect(output).toHaveCount(active ? 1 : 0)
          await expect(
            page.locator('[data-docs-switcher="unregistered"], [data-docs-switcher="mode"]'),
          ).toHaveCount(0)
          await expect(page.locator('[data-docs-switcher="solo"]:visible')).toHaveCount(0)
          if (width === 390) {
            const stack = page.locator(".docs-mobile-switchers")
            if (active) await expect(stack).toBeVisible()
            else await expect(stack).toBeHidden()
          }
        }
      }
    } finally {
      await server?.close()
      await rm(root, { recursive: true, force: true })
    }
  })

test("React Site shares Islands controls across desktop, mobile and lazy search", async ({
  page,
}) => {
  test.setTimeout(90_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/react-islands-"))
  let server: Awaited<ReturnType<typeof servePreview>> | undefined
  try {
    await mkdir(join(root, "content"), { recursive: true })
    await writeFile(join(root, "content/start.md"), "# Welcome\n\n## Read\n\nFirst paragraph.")
    await writeFile(
      join(root, "docs.config.ts"),
      `export default {
      dimensions:{
        platform:{kind:"preference",values:["Web","App"],default:"Web"},
        renderer:{kind:"preference",values:["X","Y"],default:"X"}, solo:{kind:"preference",values:["One"],default:"One"}
      },
      site:{renderer:"react",theme:{chrome:{selectors:["platform","solo"]}}}
    }`,
    )
    await buildSite(root)
    server = await servePreview(root, { host: "127.0.0.1", port: 0 })
    await page.goto(new URL("/start/", server.url).href)
    const search = page.locator("[data-docs-react-search] button").first()
    const selector = page.getByRole("combobox", { name: "Platform" })
    const menu = page.locator(".nav-mobile > summary")
    await expect(page.locator('[data-docs-react-dimension="solo"]:visible')).toHaveCount(0)
    await expect(page.locator('[data-docs-react-dimension="renderer"]')).toHaveCount(0)
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 820 })
      if (width === 390) {
        await expect(selector).toHaveCount(0)
        const toc = page.locator(".islands-compact-outline")
        await expect(toc).toBeVisible()
        await toc.locator("summary").click()
        await expect(toc.getByRole("link", { name: "Read" })).toBeVisible()
        await toc.locator("summary").click()
        await menu.click()
        await expect(
          page.locator(".nav-mobile").getByRole("combobox", { name: "Platform" }),
        ).toBeVisible()
      }
      await expect(selector.locator(".islands-dimension-label")).toBeVisible()
      await expect(selector.locator(".islands-dimension-label")).toHaveText("Platform")
      await expectFullWidth(selector)
      for (const control of [search, selector]) {
        await expect(control).toHaveCSS("border-radius", "10px")
        await expect(control).toHaveCSS("border-top-width", "0px")
      }
      if (width === 390) await menu.click()
      await expect(page.locator("main")).toBeInViewport()
      expect((await page.locator("main").boundingBox())!.height).toBeGreaterThan(450)
    }
    await expect(page.locator("link[data-docs-search-style]")).not.toHaveAttribute(
      "rel",
      "stylesheet",
    )
    await search.click()
    await expect(page.getByRole("dialog")).toBeVisible()
    await expect(page.locator("link[data-docs-search-style]")).toHaveAttribute("rel", "stylesheet")
    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog")).toBeHidden()
  } finally {
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})

for (const renderer of ["solid", "react"] as const)
  test(
    renderer +
      " docked Islands aligns mobile actions and uses the site accent throughout the active outline",
    async ({ page }) => {
      test.setTimeout(60_000)
      await mkdir(".docs-sdk", { recursive: true })
      const root = await mkdtemp(resolve(".docs-sdk/docked-actions-"))
      let server: Awaited<ReturnType<typeof servePreview>> | undefined
      try {
        await mkdir(join(root, "content/guide"), { recursive: true })
        await writeFile(join(root, "content/guide/other.md"), "# Other")
        await writeFile(
          join(root, "content/guide/start.md"),
          "# Start\n\n## Setup\n\nInstall.\n\n## Configure\n\nChoose a host.",
        )
        await writeFile(
          join(root, "docs.config.ts"),
          `import {nav} from "@docs-sdk-dev/core"
    export default { site:{renderer:"${renderer}",navigation:{views:{catalog:[nav.group("Cloud",[nav.document("guide/start")]),nav.group("Local",[nav.document("guide/other")])]}},theme:{
      accent:"#753bee",chrome:{header:"hidden",tree:{view:"catalog",depth:1},regions:{brand:[{view:"catalog",presentation:"brand",label:"Environment"}]}}
    }}}`,
        )
        await buildSite(root)
        server = await servePreview(root, { host: "127.0.0.1", port: 0 })
        await page.emulateMedia({ reducedMotion: "reduce" })
        await page.goto(new URL("/guide/start/", server.url).href)
        for (const width of [1280, 390]) {
          await page.setViewportSize({ width, height: 820 })
          await expect(page.getByRole("combobox", { name: "Environment" })).toBeVisible()
          await expect(page.locator("[data-docs-search-product]")).toHaveCount(0)
          const toc = page.locator(width === 390 ? "[data-docs-compact-outline]" : ".outline")
          if (width === 390) await toc.locator("summary").click()
          const links = toc.locator("[data-docs-toc] a[data-viewport-active]")
          await expect(links).toHaveCount(2)
          const accent = await links.first().evaluate((link) => {
            const probe = document.createElement("span")
            probe.style.color = "var(--docs-color-accent)"
            link.append(probe)
            const color = getComputedStyle(probe).color
            probe.remove()
            return color
          })
          for (const link of await links.all()) await expect(link).toHaveCSS("color", accent)
          await expect(toc.locator(".islands-outline-range")).toHaveCSS(
            "background-image",
            /linear-gradient.*0\.1\)/,
          )
          if (width === 390) await toc.locator("summary").click()
        }
        const menu = page
          .locator(".docs-mobile-menu-trigger, .nav-mobile > summary")
          .filter({ visible: true })
          .first()
        const search = page.locator(".docs-docked .search button").first()
        for (const expanded of [false, true]) {
          await expect(menu).toHaveAttribute("aria-expanded", String(expanded))
          await expect(search).toBeVisible()
          const button = await menu.boundingBox()
          const icon = await search.boundingBox()
          expect(button!.y + button!.height / 2).toBeCloseTo(icon!.y + icon!.height / 2, 1)
          await menu.click()
        }
      } finally {
        await server?.close()
        await rm(root, { recursive: true, force: true })
      }
    },
  )
