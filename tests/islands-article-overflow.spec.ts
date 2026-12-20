import { expect, test } from "@playwright/test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { buildSite } from "@docs-sdk-dev/site/build"
import { servePreview } from "@docs-sdk-dev/site/dev"

for (const renderer of ["solid", "react"] as const) {
  test(
    renderer + " Islands Site keeps visually hidden type table parts inside the article",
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
