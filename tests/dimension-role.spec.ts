import { expect, test } from "@playwright/test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { buildSite } from "../packages/site/src/build.ts"
import { serveSite } from "../packages/site/src/site-server.ts"

test("a renamed locale dimension selects the active language and search results", async ({
  page,
}) => {
  test.setTimeout(60_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/locale-browser-"))
  let server: Awaited<ReturnType<typeof serveSite>> | undefined
  try {
    const files = {
      "package.json": '{"type":"module","name":"locale-browser"}',
      "docs.config.ts": `import { defineConfig } from "@docs-sdk-dev/site/config"
export default defineConfig({
  dimensions: { language: { role: "locale", values: ["en", "fr"], default: "en" } },
  urls: { editions: "values", omitDefaults: true },
})`,
      "site/theme.tsx": `import { defineTheme } from "@docs-sdk-dev/solid/theme"
export default defineTheme({ slots: {
  "header.dimensions": ({ dimensionControls }) =>
    dimensionControls?.("header", "language", { presentation: "picker" })
}})`,
      "content/pages/guide/access.md":
        "# Access settings\n\nConfigure the console for your account.",
      "content/pages/guide/@language=fr/access.md":
        "# Configuration des accès\n\nConfigurez la console pour votre compte.",
    }
    await Promise.all(
      Object.entries(files).map(async ([path, contents]) => {
        const target = join(root, path)
        await mkdir(dirname(target), { recursive: true })
        await writeFile(target, contents)
      }),
    )
    await buildSite(root, { ssr: true })
    server = await serveSite(root, { host: "127.0.0.1", port: 0 })
    await page.goto(new URL("/guide/access/", server.url).href)
    await page.getByRole("combobox", { name: "Language" }).click()
    await page.getByRole("option", { name: "Français" }).click()
    await expect(page).toHaveURL(/\/fr\/guide\/access\/$/)
    await expect(page.locator("html")).toHaveAttribute("lang", "fr")
    await expect(
      page.getByRole("combobox", { name: "Langue" }).locator('[data-slot="select-value"]'),
    ).toHaveText("Français")
    await expect(
      page.getByRole("banner").locator('[data-docs-switcher="language"] a[href="/guide/access/"]'),
    ).toHaveAttribute("hreflang", "en")
    await page.getByRole("button", { name: /^Rechercher/ }).click()
    const input = page.getByRole("combobox", { name: "Requête de recherche" })
    await input.fill("console")
    await expect(page.getByRole("option").first()).toContainText("Configuration des accès")
    await expect(page.getByRole("option").filter({ hasText: "Access settings" })).toHaveCount(0)
  } finally {
    await page.close()
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})
