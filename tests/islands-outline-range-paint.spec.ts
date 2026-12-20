import { readFile } from "node:fs/promises"
import { expect, test } from "@playwright/test"

test("the Islands outline paints one shared gradient for visible headings", async ({ page }) => {
  await page.setContent(`
    <html data-docs-islands-site data-docs-preset="default" style="--docs-color-accent: green">
      <body>
        <div class="layout">
          <aside class="outline">
            <nav data-docs-toc data-docs-outline-range data-range-active>
              <div class="islands-outline-range" style="top: 0; bottom: 0"></div>
              <a href="#first" aria-current="location" data-viewport-active>Copy the task</a>
              <a href="#second" data-viewport-active>Set up manually</a>
            </nav>
          </aside>
        </div>
      </body>
    </html>
  `)
  await page.addStyleTag({
    content: await readFile("packages/web/styles/islands.css", "utf8"),
  })
  await page.mouse.move(0, 0)

  const range = page.locator(".islands-outline-range")
  await expect(range).toHaveCSS("background-image", /linear-gradient/)
  for (const name of ["Copy the task", "Set up manually"]) {
    const item = page.getByRole("link", { name })
    await expect(item).toHaveCSS("background-image", "none")
    await expect(item).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    await expect(item).toHaveCSS("color", "rgb(0, 128, 0)")
  }
})
