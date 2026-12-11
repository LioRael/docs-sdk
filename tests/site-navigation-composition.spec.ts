import { expect, test } from "@playwright/test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { buildSite } from "@docs-sdk-dev/site/build"
import { servePreview } from "@docs-sdk-dev/site/dev"

test("a Site author composes navigation views and editions independently of their sources", async ({
  browser,
  page,
}) => {
  test.setTimeout(90_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/navigation-composition-"))
  const config = `export default {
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
    await expect(page.locator('[data-docs-nav="primary"], [data-slot="docs-sidebar"]')).toHaveCount(
      0,
    )
    await expect(page.locator('[data-docs-switcher], [data-slot="edition-list"]')).toHaveCount(0)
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
        "export default {",
        `export default {
        site: { theme: { preset: "custom", presets: [{ id: "custom", title: "Custom", tokens: {} }] } },`,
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
        `import { defineTheme } from "@docs-sdk-dev/solid/theme"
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
    await expect(page.getByRole("banner").getByRole("combobox", { name: "Version" })).toBeVisible()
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
      page.getByRole("navigation", { name: "Contents" }).getByRole("link", { name: "Install v2" }),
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
})
