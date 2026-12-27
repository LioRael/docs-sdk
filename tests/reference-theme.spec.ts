import { test, expect } from "@playwright/test"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { servePreview } from "../packages/cli/src/dev.ts"

for (const renderer of ["solid", "react"]) {
  test(`Reference keeps the article and its index in sync on ${renderer} Site`, async ({
    page,
    browser,
  }) => {
    test.setTimeout(100_000)
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/reference-"))
    const scoped = renderer === "react"
    let server: Awaited<ReturnType<typeof servePreview>> | undefined
    try {
      await mkdir(resolve(root, "content/pages/api/client"), { recursive: true })
      await mkdir(resolve(root, "content/pages/apiary"), { recursive: true })
      await mkdir(resolve(root, "site"))
      await writeFile(
        resolve(root, "docs.config.ts"),
        "export default " +
          JSON.stringify({
            site: {
              title: "Library",
              renderer,
              theme: scoped ? { referenceScopes: ["api"] } : { preset: "reference" },
            },
          }),
      )
      await writeFile(
        resolve(root, "site/theme.tsx"),
        'export default {referenceEntry: ({anchor})=>anchor==="item-72"?{detail:"function"}:undefined}',
      )
      await writeFile(
        resolve(root, "content/pages/apiary/start.md"),
        "# Start\n\n[Text](/api/client/text/)\n",
      )
      await writeFile(
        resolve(root, "content/pages/api/client/text.md"),
        "# std.text\n\n" +
          Array.from(
            { length: 80 },
            (_, i) => `## std.text.item${i} [#item-${i}]\n\nRead a value from the text.\n\n`,
          ).join(""),
      )
      execFileSync(process.execPath, [resolve("packages/cli/dist/cli.js"), "build", "--root", root])
      server = await servePreview(root, { port: 0 })
      const url = new URL("/api/client/text/", server.url).href
      const outside = new URL("/apiary/start/", server.url).href
      await page.setViewportSize({ width: 1280, height: 740 })
      await page.goto(outside)
      if (scoped) {
        await expect(page.locator("[data-docs-reference]")).toHaveCount(0)
        await expect(page.locator('link[data-docs-page-style="reference"]')).toHaveCount(0)
      }
      await page.locator('main a[href="/api/client/text/"]').first().click()
      const filter = page.locator("[data-reference-filter] input")
      const panel = page.locator("[data-reference-index] nav")
      const active = panel.locator('[aria-current="location"]')
      await expect(filter).toBeVisible()
      await expect(panel.locator("a")).toHaveCount(80)
      await filter.fill("not in this module")
      await expect(panel.getByRole("status")).toContainText("not in this module")
      await filter.fill("function")
      await expect(panel.getByRole("link")).toHaveCount(1)
      await filter.fill("STD.TEXT.item72")
      await filter.press("ArrowDown")
      await expect(panel.locator('a[href="#item-72"]')).toBeFocused()
      await page.keyboard.press("Enter")
      await expect(page).toHaveURL(url + "#item-72")
      await expect(active).toHaveAttribute("href", "#item-72")
      await filter.fill("")
      await expect(active).toBeInViewport()
      await page.reload()
      await expect(active).toHaveAttribute("href", "#item-72")
      await expect(active).toBeInViewport()
      await page.locator("main").evaluate((main) => (main.scrollTop = main.scrollHeight * 0.35))
      await expect(active).not.toHaveAttribute("href", "#item-72")
      await expect(active).toBeInViewport()
      expect(await page.evaluate(() => window.scrollY)).toBe(0)
      await page.setViewportSize({ width: 390, height: 820 })
      await expect(filter).not.toBeVisible()
      await page.locator("[data-reference-index]>summary").click()
      await expect(active).toBeInViewport()
      await filter.fill("item79")
      await filter.press("Enter")
      await expect(page).toHaveURL(url + "#item-79")
      await expect(page.locator("#item-79")).toBeInViewport()
      await expect(filter).not.toBeVisible()
      await page.locator("[data-reference-nav]>summary").click()
      await expect(
        page.locator('[data-reference-nav] a[href="/apiary/start/"]:visible').first(),
      ).toBeVisible()
      await page.keyboard.press("Escape")
      await expect(page.locator("[data-reference-nav]>summary")).toBeFocused()
      await page.setViewportSize({ width: 1280, height: 740 })
      await expect(filter).toBeVisible()
      const plain = await browser.newPage({ javaScriptEnabled: false })
      try {
        await plain.goto(url + "#item-72")
        await expect(plain.locator("#item-72")).toBeInViewport()
        await expect(plain.locator('[data-reference-index] a[href="#item-72"]')).toBeVisible()
        await expect(plain.locator("[data-reference-filter]")).toBeHidden()
      } finally {
        await plain.close()
      }
    } finally {
      await server?.close()
      await rm(root, { recursive: true, force: true })
    }
  })
}
