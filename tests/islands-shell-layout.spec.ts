import { expect, test, type Page } from "@playwright/test"
import { execFile } from "node:child_process"
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { promisify } from "node:util"
import { createProject } from "../packages/create/src/index.ts"
import { servePreview } from "../packages/site/src/dev.ts"

const box = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!

for (const renderer of ["solid", "react"] as const) {
  test(`the ${renderer} Islands Site fills a home page and docks its header below the banner`, async ({
    page,
  }) => {
    test.setTimeout(150_000)
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/islands-shell-layout-"))
    let preview: Awaited<ReturnType<typeof servePreview>> | undefined
    try {
      await createProject(root, { renderer })
      await symlink(resolve("node_modules"), resolve(root, "node_modules"), "dir")
      await writeFile(
        resolve(root, "content/guide/home.md"),
        "---\nlayout: home\n---\n\n# Home\n\nStart here.\n\n## Next steps\n\nKeep reading.\n",
      )
      await mkdir(resolve(root, "site"), { recursive: true })
      await writeFile(
        resolve(root, "site/theme.tsx"),
        `import { bannerTheme } from "@docs-sdk-dev/${renderer}/banner"
import { composeThemes } from "@docs-sdk-dev/${renderer}/theme"
import "@docs-sdk-dev/${renderer}/banner.css"
export default composeThemes(
  { navigationPreset: "sidebar" },
  bannerTheme({ id: "layout", message: "Version 2 is out." }),
)
`,
      )
      await promisify(execFile)(process.execPath, [
        resolve("packages/cli/dist/cli.js"),
        "build",
        "--root",
        root,
      ])
      preview = await servePreview(root, { port: 0 })

      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme })
        await page.setViewportSize({ width: 1280, height: 800 })
        await page.goto(new URL("/guide/home/", preview.url).href)
        const layout = page.locator(".layout")
        await expect(layout).toHaveAttribute("data-layout", "home")
        await expect(page.locator(".docs-banner")).toBeVisible()

        // A home page has no outline column: the article reaches the layout's inline end.
        expect(
          (await layout.evaluate((node) => getComputedStyle(node).gridTemplateColumns)).split(" "),
        ).toHaveLength(2)
        const article = await box(page, ".layout > main")
        const grid = await box(page, ".layout")
        expect(article.x + article.width).toBeCloseTo(grid.x + grid.width, 0)

        // The docked header follows the sidebar below the banner, so the brand stays in the panel.
        for (const path of ["/guide/home/", "/guide/introduction/"]) {
          await page.goto(new URL(path, preview.url).href)
          const banner = await box(page, ".docs-banner")
          const sidebar = await box(page, ".layout > .ui-sidebar-rail")
          const header = await box(page, ".bar")
          expect(sidebar.y).toBeGreaterThan(banner.y + banner.height)
          expect(header.y).toBeCloseTo(sidebar.y, 0)
          expect((await box(page, ".bar .brand")).y).toBeGreaterThan(sidebar.y)
        }

        await page.setViewportSize({ width: 390, height: 844 })
        await page.goto(new URL("/guide/home/", preview.url).href)
        const banner = await box(page, ".docs-banner")
        expect((await box(page, ".bar")).y).toBeGreaterThanOrEqual(banner.y + banner.height)
        expect((await box(page, ".layout > main")).width).toBeCloseTo(
          (await box(page, ".layout")).width,
          0,
        )
      }
    } finally {
      await preview?.close()
      await rm(root, { recursive: true, force: true })
    }
  })
}
