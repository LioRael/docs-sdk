import { expect, test } from "@playwright/test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { buildSite } from "@docs-sdk-dev/site/build"
import { servePreview } from "@docs-sdk-dev/site/dev"

for (const renderer of ["solid", "react"] as const) {
  test(
    renderer + " Islands Site contains wide Markdown tables and hidden type table parts",
    async ({ page }) => {
      test.setTimeout(60000)
      await mkdir(".docs-sdk", { recursive: true })
      const root = await mkdtemp(resolve(".docs-sdk/islands-overflow-"))
      let server: Awaited<ReturnType<typeof servePreview>> | undefined
      try {
        await mkdir(join(root, "content/guide"), { recursive: true })
        await writeFile(
          join(root, "docs.config.ts"),
          `export default { site:{renderer:"${renderer}"} }`,
        )
        await writeFile(
          join(root, "content/guide/options.mdx"),
          `# Options

| Task | Previous | Current | Notes |
| --- | --- | --- | --- |
| Edit a Markdown draft | Use \`@docs-sdk-dev/core/edit\` | Use \`@docs-sdk-dev/reader\` | Review your changes. |
| 阅读已发布的文档 | Check the reference | Read the guide | Save changes. |

| Name | Value |
| --- | --- |
| Page | 1 |

${"Configure the client before the first request.\n\n".repeat(40)}
<TypeTable
  type={{
    signal: { type: "AbortSignal", description: "Cancels a pending request." },
    query: { type: "string", required: true, description: "Search terms." },
  }}
/>
`,
        )
        await buildSite(root)
        server = await servePreview(root, { host: "127.0.0.1", port: 0 })
        for (const viewport of [
          { width: 1280, height: 800 },
          { width: 390, height: 800 },
        ]) {
          await page.setViewportSize(viewport)
          await page.goto(new URL("/guide/options/", server.url).href)
          const boxes = page.getByRole("region", { name: "Table", exact: true })
          const wide = boxes.first()
          await expect(wide.locator("th").first()).toHaveText("Task")
          const task = wide.locator("tbody tr").first().locator("td").first()
          expect(
            await task.evaluate((cell) => {
              const word = document.createRange()
              const start = cell.textContent!.indexOf("Markdown")
              word.setStart(cell.firstChild!, start)
              word.setEnd(cell.firstChild!, start + "Markdown".length)
              return word.getClientRects().length
            }),
          ).toBe(1)
          expect(await boxes.nth(1).evaluate((box) => box.scrollWidth === box.clientWidth)).toBe(
            true,
          )
          if (viewport.width === 390) {
            await wide.press("ArrowRight", { delay: 100 })
            await expect.poll(() => wide.evaluate((box) => box.scrollLeft)).toBeGreaterThan(0)
          }
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
            viewport.width,
          )
          const table = page.locator("main [data-docs-type-table]")
          await expect(table.locator("thead")).toHaveCSS("position", "absolute")
          const metrics = await page.evaluate(() => {
            const main = document.querySelector<HTMLElement>(".layout > main")!
            const head = main.querySelector("[data-docs-type-table] thead")!
            const article = main.scrollHeight > main.clientHeight
            main.scrollTop = main.scrollHeight
            return {
              document: document.documentElement.scrollHeight,
              viewport: innerHeight,
              article,
              headBottom: head.getBoundingClientRect().bottom,
              mainBottom: main.getBoundingClientRect().bottom,
            }
          })
          expect(metrics.article).toBe(true)
          expect(metrics.document).toBe(metrics.viewport)
          expect(metrics.headBottom).toBeLessThanOrEqual(metrics.mainBottom)
        }
      } finally {
        await server?.close()
        await rm(root, { recursive: true, force: true })
      }
    },
  )
}
