import { test, expect } from "@playwright/test"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { serveSite } from "@docs-sdk-dev/site/server"

test("Solid Site keeps the shell while document-aware header and drawer slots update", async ({
  page,
}) => {
  test.setTimeout(90_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/site-shell-"))
  try {
    for (const dir of ["site", "content/guide"]) await mkdir(join(root, dir), { recursive: true })
    const files = {
      "docs.config.ts": `
        import { defineConfig } from "@docs-sdk-dev/site/config"
        export default defineConfig({ site: { title: "Shell navigation", theme: { navigationPreset: "sidebar" } } })
      `,
      "site/theme.tsx": `
        import { defineTheme, staticRegion } from "@docs-sdk-dev/solid/theme"
        export default defineTheme({
          slots: {
            "brand.before": staticRegion(() => <a data-test-brand href="/">Brand</a>),
            "header.dimensions": ({ document }) => <span data-test-header>{document.title}</span>,
            "navigation.drawer": ({ document }) => <span data-test-drawer>{document.title}</span>,
          },
        })
      `,
      "content/guide/start.md": "# First page\n\n[Continue](/guide/next/)\n",
      "content/guide/next.md": "# Second page\n",
    }
    await Promise.all(
      Object.entries(files).map(([name, contents]) => writeFile(join(root, name), contents)),
    )
    execFileSync(process.execPath, [
      resolve("packages/cli/dist/cli.js"),
      "build",
      "--ssr",
      "--root",
      root,
    ])
    const site = await serveSite(root, { host: "127.0.0.1", port: 0 })
    try {
      await page.goto(new URL("/guide/start/", site.url).href)
      await expect(page.locator("html")).toHaveAttribute("data-docs-soft-navigation", "")
      await page.waitForFunction(() => typeof history.state?.docsSdkEntry === "string")
      await expect(page.locator("[data-test-header]")).toHaveText("First page")
      await expect(page.locator("[data-test-drawer]")).toHaveText("First page")
      const shell =
        'header[data-slot="docs-header"], nav[data-slot="docs-sidebar"], [data-test-brand]'
      await page.locator(shell).evaluateAll((nodes) => {
        for (const node of nodes) Object.defineProperty(node, "__originalShell", { value: true })
      })
      await page.getByRole("main").getByRole("link", { name: "Continue" }).click()
      await expect(page.getByRole("heading", { name: "Second page" })).toBeVisible()
      await expect(page.locator("[data-test-header]")).toHaveText("Second page")
      await expect(page.locator("[data-test-drawer]")).toHaveText("Second page")
      expect(
        await page
          .locator(shell)
          .evaluateAll((nodes) => nodes.map((node) => Object.hasOwn(node, "__originalShell"))),
      ).toEqual([true, true, true])
      await expect(
        page
          .getByRole("navigation", { name: "Documentation", exact: true })
          .locator('a[aria-current="page"]')
          .first(),
      ).toHaveText("Second page")
      await page.goBack()
      await expect(page.locator("[data-test-header]")).toHaveText("First page")
      await expect(page.locator("[data-test-drawer]")).toHaveText("First page")
    } finally {
      await site.close()
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
