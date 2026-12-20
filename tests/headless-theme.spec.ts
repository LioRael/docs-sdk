import { expect, test } from "@playwright/test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { buildSite } from "@docs-sdk-dev/site/build"
import { servePreview } from "@docs-sdk-dev/site/dev"

for (const renderer of ["solid", "react"] as const) {
  test(
    renderer + " Site has the same working components with and without a theme",
    async ({ page }) => {
      test.setTimeout(180_000)
      await mkdir(".docs-sdk", { recursive: true })
      const root = await mkdtemp(resolve(".docs-sdk/headless-theme-"))
      const fixture = join(root, "content")
      await mkdir(fixture)
      await mkdir(join(root, "public"))
      await writeFile(join(root, "legacy.mdx"), "A local hosted page\n")
      await writeFile(join(root, "portable.md"), "Portable page text.\n")
      await writeFile(
        join(root, "api.json"),
        JSON.stringify({
          openapi: "3.1.0",
          info: { title: "Local contract", version: "1" },
          servers: [{ url: "https://example.test" }],
          paths: {
            "/ping": {
              get: { operationId: "ping", responses: { "200": { description: "Pong" } } },
            },
          },
        }),
      )
      await writeFile(join(root, "public/legacy.html"), "<p>Local iframe content</p>\n")
      await writeFile(
        join(fixture, "start.mdx"),
        `# Start

> [!NOTE]
>
> Headless callout.

<Tabs>
<Tab value="first" title="First">

First panel.

</Tab>
<Tab value="second" title="Second">

Second panel.

</Tab>
</Tabs>
`,
      )
      const cssRequests: string[] = []
      page.on("response", (response) => {
        if (response.url().split("?")[0]?.endsWith(".css")) cssRequests.push(response.url())
      })
      let server: Awaited<ReturnType<typeof servePreview>> | undefined
      try {
        for (const mode of ["none", "authored", "extend"] as const) {
          const cssMode = mode === "extend" ? "extend" : "none"
          const site = join(root, "site")
          if (mode === "authored") {
            await mkdir(site, { recursive: true })
            await writeFile(
              join(site, "style.css"),
              "[data-docs-callout] { border-inline-start: 4px solid currentColor; padding: 12px 16px }",
            )
          } else {
            await rm(site, { recursive: true, force: true })
          }
          await writeFile(
            join(root, "docs.config.ts"),
            `import { hostedPages } from "@docs-sdk-dev/core/sources"
          import { apiReference } from "@docs-sdk-dev/openapi"
          export default {
            site: { renderer: "${renderer}", theme: { cssMode: "${cssMode}" } },
            collections: [apiReference({ id: "api", scope: "reference", spec: "api.json" })],
            sources: [hostedPages({ id: "handbook", pages: [{ id: "terms", title: "Terms", source: "legacy.mdx", url: "/legacy.html", projection: "portable.md" }] })],
          }`,
          )
          await buildSite(root)
          server = await servePreview(root, { host: "127.0.0.1", port: 0 })
          cssRequests.length = 0
          try {
            await page.goto(new URL("/start/", server.url).href)
            const callout = page
              .locator("[data-docs-callout]")
              .filter({ hasText: "Headless callout." })
            await expect(callout).toContainText("Headless callout.")
            if (cssMode === "extend") {
              await expect(callout).not.toHaveCSS("padding-inline-start", "0px")
              await callout.evaluate((node) => {
                const wrapper = document.createElement("div")
                wrapper.setAttribute("data-docs-style-isolate", "")
                wrapper.append(node.cloneNode(true))
                node.after(wrapper)
              })
              const isolated = page.locator("[data-docs-style-isolate] [data-docs-callout]")
              await expect(isolated).toHaveCSS("padding-inline-start", "0px")
              await isolated.evaluate((node) => node.parentElement?.remove())
            }
            await expect(callout).not.toHaveAttribute("style")
            if (cssMode === "none")
              await expect(callout).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
            const styles = page.locator('link[rel="stylesheet"]')
            let authoredStylesheet: string | null = null
            if (mode === "authored") {
              await expect(callout).toHaveCSS("border-inline-start-width", "4px")
              await expect(callout).toHaveCSS("padding-inline-start", "16px")
              await expect(styles).toHaveCount(1)
              authoredStylesheet = await styles.getAttribute("href")
              expect(authoredStylesheet).toBeTruthy()
            }
            const first = page.getByRole("tab", { name: "First" })
            const second = page.getByRole("tab", { name: "Second" })
            await first.focus()
            await first.press("ArrowRight")
            await second.press("Enter")
            await expect(second).toHaveAttribute("aria-selected", "true")
            await expect(
              page.getByRole("tabpanel").filter({ hasText: "Second panel." }),
            ).toBeVisible()
            await page.goto(new URL("/handbook/terms/", server.url).href)
            const open = page.getByRole("button", { name: "Open interactive page" })
            await open.press("Enter")
            const iframe = page.locator("iframe[data-docs-external-page-frame]")
            await expect(iframe).toBeVisible()
            await expect(iframe).not.toHaveAttribute("style")
            const themedHeight = await page
              .locator("html")
              .evaluate((root) => 28 * Number.parseFloat(getComputedStyle(root).fontSize) + "px")
            if (cssMode === "none")
              await expect(iframe).not.toHaveCSS("min-block-size", themedHeight)
            else await expect(iframe).toHaveCSS("min-block-size", themedHeight)
            await page.getByRole("button", { name: "Close interactive page" }).press("Enter")
            await expect(iframe).toHaveCount(0)
            await page.goto(new URL("/reference/ping/", server.url).href)
            await page.getByRole("button", { name: /try it/i }).click()
            await expect(page.getByRole("button", { name: /send request/i })).toBeVisible()
            if (mode === "authored") {
              await expect(styles).toHaveCount(1)
              expect([...new Set(cssRequests)]).toEqual([
                new URL(authoredStylesheet!, server.url).href,
              ])
            } else if (mode === "none") {
              await expect(styles).toHaveCount(0)
              expect(cssRequests).toEqual([])
            } else {
              expect(cssRequests.length).toBeGreaterThan(0)
            }
          } finally {
            await page.goto("about:blank")
            await server.close()
            server = undefined
          }
        }
      } finally {
        await server?.close()
        await rm(root, { recursive: true, force: true })
      }
    },
  )
}
