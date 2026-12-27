import { test, expect } from "@playwright/test"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { execFileSync } from "node:child_process"
import { resolve } from "node:path"
import { serveSite } from "@docs-sdk-dev/site/server"

test("mixed theme styles keep their order while unused component styles stay off plain routes", async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/semantic-style-"))
  try {
    for (const dir of ["content/guide", "site"])
      await mkdir(resolve(root, dir), { recursive: true })
    const files = {
      "docs.config.ts":
        'import { defineConfig } from "@docs-sdk-dev/site/config"\nexport default defineConfig({})',
      "content/guide/start.md":
        "# Plain article\n\n[Open types](/guide/types/)\n\n[Open cards](/guide/cards/)\n",
      "content/guide/cards.mdx":
        '# Cards article\n\n<Cards>\n  <Card title="Plain article" href="/guide/start/">Return to the overview.</Card>\n</Cards>\n',
      "content/guide/types.md":
        "# Annotated article\n\n```ts twoslash\nconst greeting = 'hello'\n//    ^?\n```\n",
      "site/theme.tsx": `
        import "./before.css"
        import "@docs-sdk-dev/solid/twoslash.css"
        import "./after.css"
        import { twoslashTheme } from "@docs-sdk-dev/solid/twoslash"
        export default twoslashTheme()
      `,
      "site/before.css": "main{--fixture-cascade:before} .docs-code-tooltip{color:red}",
      "site/after.css": "main{--fixture-cascade:after} .docs-code-tooltip{color:blue}",
    }
    await Promise.all(
      Object.entries(files).map(([path, contents]) => writeFile(resolve(root, path), contents)),
    )
    execFileSync(process.execPath, [
      resolve("packages/cli/dist/cli.js"),
      "build",
      "--ssr",
      "--root",
      root,
    ])
    const html = (route: string) =>
      readFile(resolve(root, "dist/site/guide", route, "index.html"), "utf8")
    const ordinary = await html("start")
    expect(ordinary).not.toContain('data-docs-page-style="twoslash"')
    expect(ordinary.indexOf('rel="stylesheet"')).toBeLessThan(ordinary.indexOf("<title>"))
    expect(ordinary).toMatch(/<script[^>]*data-docs-client[^>]*fetchpriority="low"/)
    const types = await html("types")
    expect(types).toContain('data-docs-page-style="twoslash"')
    expect(types).toMatch(/data-docs-token="3">const\s*<\/span>/)
    expect(await html("cards")).toContain('data-docs-page-style="document-components"')
    expect(ordinary).toContain('data-docs-page-style="theme"')
    expect(ordinary).not.toContain('data-docs-page-style="document-components"')
    const server = await serveSite(root, { host: "127.0.0.1", port: 0 })
    try {
      const staticReading = await browser.newContext({ javaScriptEnabled: false })
      try {
        const codePage = await staticReading.newPage()
        const keyword = codePage
          .locator("pre [data-docs-token]")
          .getByText("const", { exact: true })
        await codePage.emulateMedia({ colorScheme: "light" })
        await codePage.goto(new URL("/guide/types/", server.url).href)
        await expect(keyword).toHaveCSS("color", "rgb(185, 46, 64)")
        await codePage.emulateMedia({ colorScheme: "dark" })
        await expect(keyword).toHaveCSS("color", "rgb(249, 117, 131)")
      } finally {
        await staticReading.close()
      }
      const requests = new Map<string, number>()
      function checkRequests() {
        for (const [url, count] of requests) expect(count, url).toBe(1)
        requests.clear()
      }
      await page.route("**/*.css", async (route) => {
        const url = route.request().url()
        requests.set(url, (requests.get(url) ?? 0) + 1)
        const response = await route.fetch()
        await route.fulfill({
          response,
          headers: { ...response.headers(), "cache-control": "no-store" },
        })
      })
      await page.goto(new URL("/guide/start/", server.url).href)
      expect(
        await page.locator("head [data-docs-page-style]:not([data-docs-page-style=theme])").count(),
      ).toBe(0)
      await expect(page.locator("main")).toHaveCSS("--fixture-cascade", "after")
      await page.evaluate(() => {
        document.documentElement.setAttribute("data-test-visit", "original")
        const observer = new MutationObserver(() => {
          const annotated = document.querySelector("pre [data-docs-type]")
          if (!annotated) return
          // Inspect the commit itself. A later frame can hide a flash of unstyled content.
          document.documentElement.dataset.testAnnotationCursor = getComputedStyle(annotated).cursor
          observer.disconnect()
        })
        observer.observe(document.querySelector("[data-docs-layout]")!, {
          childList: true,
          subtree: true,
        })
      })
      await page.getByRole("link", { name: "Open types" }).click()
      await expect(page.getByRole("heading", { name: "Annotated article" })).toBeVisible()
      await expect(page.locator("html")).toHaveAttribute("data-test-visit", "original")
      const featureStyle = page.locator('head [data-docs-page-style="twoslash"]').first()
      const href = await featureStyle.getAttribute("href")
      expect(href).toMatch(/^\/assets\/style-/)
      const response = await page.request.head(new URL(href!, server.url).href)
      expect(response.headers()["cache-control"]).toBe("public, max-age=31536000, immutable")
      await expect(page.locator("html")).toHaveAttribute("data-test-annotation-cursor", "help")
      await expect(page.locator("pre [data-docs-type]").first()).toHaveCSS("cursor", "help")
      await expect(
        page.locator('pre [data-docs-token="3"]').filter({ hasText: /^const\s*$/ }),
      ).toBeVisible()
      await expect(page.locator("main")).toHaveCSS("--fixture-cascade", "after")
      checkRequests()
      await page.goBack()
      await expect(page.getByRole("heading", { name: "Plain article" })).toBeVisible()
      await expect(
        page.locator("head [data-docs-page-style]:not([data-docs-page-style=theme])"),
      ).toHaveCount(0)
      await expect(page.locator("main")).toHaveCSS("--fixture-cascade", "after")
      checkRequests()
      await page.getByRole("link", { name: "Open cards" }).click()
      await expect(page.getByRole("heading", { name: "Cards article" })).toBeVisible()
      await expect(page.locator("html")).toHaveAttribute("data-test-visit", "original")
      await expect(page.locator("[data-docs-cards]")).toHaveCSS("display", "grid")
      await expect(page.locator('head [data-docs-page-style="document-components"]')).toHaveCount(1)
      await expect(page.locator('head [data-docs-page-style="theme"]')).toHaveCount(0)
      checkRequests()
    } finally {
      await server.close()
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
