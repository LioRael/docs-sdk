import { expect, test } from "@playwright/test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { buildSite } from "@docs-sdk-dev/site/build"
import { servePreview } from "@docs-sdk-dev/site/dev"

for (const renderer of ["solid", "react"] as const) {
  test(
    renderer + " Site keeps outline actions and appearance usable across reading layouts",
    async ({ page }) => {
      test.setTimeout(60000)
      await mkdir(".docs-sdk", { recursive: true })
      const root = await mkdtemp(resolve(".docs-sdk/site-outline-"))
      let server: Awaited<ReturnType<typeof servePreview>> | undefined
      try {
        await mkdir(join(root, "content/guide"), { recursive: true })
        await writeFile(
          join(root, "docs.config.ts"),
          `export default { site:{renderer:"${renderer}", editUrl:"https://example.com/edit/{path}", theme:{ navigationPreset:"sidebar", chrome:{header:"hidden",appearance:"outline",footer:"scroll",footerAgentResources:"on"} } } }`,
        )
        await writeFile(
          join(root, "content/guide/start.md"),
          `# Start

## Installation

${"Install the package.\n\n".repeat(30)}
## Configuration

[Continue to usage](/guide/usage/)`,
        )
        await writeFile(
          join(root, "content/guide/usage.md"),
          "# Usage\n\n## Reading\n\nText.\n\n## Writing\n\nMore.",
        )
        await writeFile(join(root, "content/guide/index.md"), "# Guide catalog")
        await writeFile(
          join(root, "content/guide/long.md"),
          "# Reference\n\n" +
            Array.from(
              { length: 60 },
              (_, i) => `## Item ${i}\n\n${"Description.\n\n".repeat(10)}`,
            ).join("\n"),
        )
        await buildSite(root)
        server = await servePreview(root, { host: "127.0.0.1", port: 0 })
        await page.emulateMedia({ reducedMotion: "reduce" })
        await page.setViewportSize({ width: 1280, height: 800 })
        await page.goto(new URL("/guide/start/", server.url).href)
        await expect(page.locator("main h2#installation a")).toHaveAttribute(
          "href",
          "#installation",
        )
        await expect(
          page.locator(".sidebar [data-docs-group-link]:visible").first(),
        ).toHaveAttribute("href", "/guide/")
        const appearance = page.getByRole("combobox", { name: "Appearance" })
        const location = (name: string) =>
          page.locator(`[data-docs-appearance-location="${name}"] [data-docs-appearance-select]`)
        await expect(location("outline")).toBeVisible()
        const footer = page.locator(".site-footer .footer-agent-links")
        await expect(page.locator(".site-footer")).toHaveAttribute("inert", "")
        await expect(footer.getByText("llms.txt")).toHaveAttribute("href", "/llms.txt")
        await expect(footer.getByText("manifest.json")).toHaveAttribute("href", "/manifest.json")
        await expect(footer.locator("[data-docs-footer-page-link]")).toHaveAttribute(
          "href",
          /start.*\.md/,
        )
        await appearance.press("Enter")
        await page.getByRole("option", { name: "Dark" }).click()
        await expect(page.locator("html")).toHaveAttribute("data-docs-theme", "dark")
        const toc = page.locator(".outline")
        await expect(toc.locator("[data-docs-open-markdown]")).toHaveAttribute(
          "href",
          /start.*\.md/,
        )
        await expect(toc.locator(".edit")).toHaveAttribute("href", /edit\/.*start\.md/)
        const top = toc.locator("[data-docs-scroll-top-action]")
        await expect(top).toHaveAttribute("inert", "")
        await toc.getByText("Configuration").click()
        await expect(top).toHaveAttribute("data-visible", "")
        await expect(page.locator(".site-footer")).not.toHaveAttribute("inert", "")
        const menu = page.locator(".site-footer .footer-agent-menu")
        const trigger = menu.locator("summary")
        await expect(trigger).toHaveCSS("display", "flex")
        await expect(trigger).toHaveCSS("list-style-type", "none")
        await trigger.press("Enter")
        await expect(menu.locator("nav")).toHaveCSS("position", "absolute")
        await expect(menu.getByText("llms.txt")).toBeVisible()
        await trigger.press("Space")
        await expect(menu.locator("nav")).toBeHidden()
        await top.click()
        await expect(top).toHaveAttribute("inert", "")
        await page.getByText("Continue to usage").click()
        await expect(page.locator("h1")).toHaveText("Usage")
        await expect(appearance).toHaveText("Dark")
        await expect(footer.locator("[data-docs-footer-page-link]")).toHaveAttribute(
          "href",
          /usage.*\.md/,
        )
        await expect(footer.locator(".footer-edit")).toHaveAttribute("href", /edit\/.*usage\.md/)
        await expect(location("outline")).toBeVisible()
        await page.setViewportSize({ width: 960, height: 800 })
        await expect(location("article-end")).toBeVisible()
        await page.setViewportSize({ width: 390, height: 800 })
        await expect(location("drawer")).toHaveCount(1)
        await expect(page.locator(".site-footer")).toBeHidden()
        const compact = page.locator("[data-docs-compact-outline]")
        await compact.locator("summary").click()
        await expect(compact.locator("[data-docs-open-markdown]")).toHaveAttribute(
          "href",
          /usage.*\.md/,
        )
        await expect(compact.locator(".edit")).toHaveAttribute("href", /edit\/.*usage\.md/)

        await page.setViewportSize({ width: 1280, height: 650 })
        await page.goto(new URL("/guide/long/", server.url).href)
        const article = page.locator("main")
        const goTo = async (index: number) => {
          const link = toc.locator(`a[href="#item-${index}"]`)
          const position = await article.evaluate((pane, id) => {
            const heading = pane.querySelector(id)!
            pane.scrollTop +=
              heading.getBoundingClientRect().top - pane.getBoundingClientRect().top - 40
            return pane.scrollTop
          }, `#item-${index}`)
          await expect(link).toHaveAttribute("aria-current", "location")
          await expect(link).toBeInViewport({ ratio: 1, timeout: 2500 })
          expect(await article.evaluate((pane) => pane.scrollTop)).toBe(position)
        }
        await goTo(48)
        await goTo(3)
        await goTo(39)
        await page.setViewportSize({ width: 390, height: 800 })
        await compact.locator("summary").click()
        await expect(compact.locator('a[aria-current="location"]')).toBeInViewport({ ratio: 1 })
      } finally {
        await server?.close()
        await rm(root, { recursive: true, force: true })
      }
    },
  )
}
