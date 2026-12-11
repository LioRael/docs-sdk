import { expect, test } from "@playwright/test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { serveDev } from "../packages/cli/src/dev.ts"

test("scoped sites retain localized fallback and version entry links with and without scripts", async ({
  browser,
}) => {
  const root = await mkdtemp(resolve(".docs-sdk/scoped-edition-links-"))
  let server: Awaited<ReturnType<typeof serveDev>> | undefined
  try {
    await writeFile(
      resolve(root, "docs.config.ts"),
      `export default {
      site: { theme: { navigationPreset: "sidebar" } },
      editions: { defaultVersion: "v2", defaultLocale: "en", locales: ["en", "fr", "de"], fallbackToDefaultLocale: true },
      scopes: { tool: { dimensions: { mode: { kind: "preference", values: ["basic", "advanced"] } } } }
    }`,
    )
    for (const [edition, title] of [
      ["v2/@locale=fr/configure", "Configurer"],
      ["v2/@locale=en/configure", "Configure"],
      ["v1/@locale=fr/index", "Accueil v1"],
    ]) {
      const path = resolve(root, "content/pages/tool/@version=" + edition + ".md")
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, "# " + title + "\n")
    }
    await mkdir(resolve(root, "site"))
    await writeFile(
      resolve(root, "site/theme.tsx"),
      `export default { slots: { "navigation.filters": ({ dimensionControls }) =>
        dimensionControls?.("navigation.filters")
      }}`,
    )
    server = await serveDev(root, { port: 0, log() {} })
    const source = new URL("/tool/version/v2/locale/fr/configure/", server.url).href
    for (const javaScriptEnabled of [true, false]) {
      const page = await browser.newPage({ javaScriptEnabled })
      try {
        await page.goto(source)
        if (javaScriptEnabled)
          await expect(page.locator('[data-docs-switcher="locale"] [role="status"]')).toBeAttached()
        await page.getByRole("link", { name: "Deutsch (en English)" }).click()
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Configure")
        if (javaScriptEnabled) expect(new URL(page.url()).searchParams.get("ctx.locale")).toBe("de")
        await page.goto(source)
        if (javaScriptEnabled)
          await expect(
            page.locator('[data-docs-switcher="version"] [role="status"]'),
          ).toBeAttached()
        await page
          .getByRole("navigation", { name: "Version", exact: true })
          .getByRole("link", { name: "v1", exact: true })
          .click()
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Accueil v1")
        const landing = new URL("/version/v1/locale/fr/tool/", server.url)
        expect(new URL(page.url()).pathname).toBe(landing.pathname)
        await page.goto(new URL("/tool/version/v1/locale/fr/index/", server.url).href)
        await expect(page).toHaveURL(landing.href)
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Accueil v1")
      } finally {
        await page.close()
      }
    }
  } finally {
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})
