import { expect, test } from "@playwright/test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { buildSite } from "@docs-sdk-dev/site/build"
import { servePreview } from "@docs-sdk-dev/site/dev"

test("explicit Site edition pickers switch versions and keep the release when changing language", async ({
  browser,
  page,
}) => {
  test.setTimeout(60_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/site-edition-pickers-"))
  let server: Awaited<ReturnType<typeof servePreview>> | undefined
  try {
    await writeFile(
      resolve(root, "docs.config.ts"),
      `export default {
        site: { theme: { navigationPreset: "sidebar" } },
        editions: { defaultLocale: "en", locales: ["en", "zh-CN"], defaultVersion: "v2" },
        urls: { editions: "values", omitDefaults: true },
      }`,
    )
    for (const [locale, version, title] of [
      ["en", "v1", "Install v1"],
      ["en", "v2", "Install v2"],
      ["zh-CN", "v2", "安装 v2"],
    ]) {
      const directory = resolve(
        root,
        "content/pages/guide",
        "@locale=" + locale,
        "@version=" + version,
      )
      await mkdir(directory, { recursive: true })
      await writeFile(resolve(directory, "install.md"), `# ${title}\n\nInstall the package.\n`)
    }
    for (const locale of ["en", "zh-CN"]) {
      const directory = resolve(root, "content/pages/guide", "@locale=" + locale)
      await writeFile(resolve(directory, "overview.md"), "# Overview\n\nRead the guide.\n")
    }
    await mkdir(resolve(root, "site"), { recursive: true })
    await writeFile(
      resolve(root, "site/theme.tsx"),
      `const pickers = region => ({ dimensionControls }) => [
        dimensionControls?.(region, "locale", { presentation: "picker" }),
        dimensionControls?.(region, "version", { presentation: "picker" }),
      ]
      export default { slots: {
        "header.dimensions": pickers("header"),
        "navigation.drawer": pickers("drawer"),
      }}`,
    )
    await buildSite(root)
    server = await servePreview(root, { host: "127.0.0.1", port: 0 })
    const url = server.url.replace(/\/$/, "")
    const original = url + "/guide/install/"
    const old = url + "/v1/guide/install/"

    const fallback = await browser.newPage({ javaScriptEnabled: false })
    try {
      await fallback.goto(url + "/guide/overview/")
      await expect(fallback.locator('[data-slot="edition-list"]')).toHaveCount(0)
      await fallback.locator('.bar details[data-docs-reading-choice="locale"] > summary').click()
      await fallback
        .getByRole("link", { name: "简体中文", exact: true })
        .filter({ visible: true })
        .click()
      await expect(fallback).toHaveURL(url + "/zh-CN/guide/overview/")

      await fallback.goto(original)
      await expect(fallback.locator('[data-slot="edition-list"]')).toHaveCount(0)
      await fallback.locator('.bar details[data-docs-reading-choice="version"] > summary').click()
      await fallback
        .getByRole("link", { name: "v1", exact: true })
        .filter({ visible: true })
        .click()
      await expect(fallback).toHaveURL(old)
    } finally {
      await fallback.close()
    }

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(original)
    const version = page.getByRole("combobox", { name: "Version" })
    await version.click()
    await expect(page.locator("[data-docs-select-options]:visible")).toHaveClass(
      /docs-control-menu--dimension/,
    )
    await page.getByRole("option", { name: "v1", exact: true }).click()
    await expect(page).toHaveURL(old)
    await expect(version.locator('[data-slot="select-value"]')).toHaveText("v1")
    await expect(page.getByRole("combobox", { name: "Language" })).toHaveCount(0)

    await version.click()
    await page.getByRole("option", { name: "v2", exact: true }).click()
    await expect(page).toHaveURL(original)
    const language = page.getByRole("combobox", { name: "Language" })
    await language.click()
    await page.getByRole("option", { name: "简体中文", exact: true }).click()
    await expect(page).toHaveURL(url + "/zh-CN/guide/install/")
    await expect(page.getByRole("heading", { name: "安装 v2", level: 1 })).toBeVisible()
    await expect(page.getByRole("combobox", { name: "版本" })).toHaveCount(0)
    await expect(page.locator('[data-slot="edition-list"]')).toHaveCount(0)

    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(original)
    await page.getByRole("button", { name: "Menu", exact: true }).click()
    const drawerVersion = page.getByRole("combobox", { name: "Version" }).filter({ visible: true })
    await expect(drawerVersion.locator(".islands-dimension-label")).toBeVisible()
    await drawerVersion.click()
    await page.getByRole("option", { name: "v1", exact: true }).click()
    await expect(page).toHaveURL(old)
  } finally {
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})
