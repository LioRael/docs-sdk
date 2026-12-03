import { test, expect } from "@playwright/test"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { extname, join, resolve } from "node:path"
import { buildSite } from "../packages/cli/src/operations.ts"

test("multiple authored answers retain independent expansion, focus and static keyboard access", async ({
  browser,
}) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/multiple-accordion-"))
  try {
    await mkdir(join(root, "content/pages/help"), { recursive: true })
    await writeFile(
      join(root, "content/pages/help/answers.mdx"),
      [
        "# Answers",
        "",
        '<Accordions type="multiple">',
        '<Accordion title="Install">Use the installer.</Accordion>',
        '<Accordion title="Remove">Use the uninstaller.</Accordion>',
        "</Accordions>",
      ].join("\n"),
    )
    const site = await buildSite(root)
    for (const javaScriptEnabled of [true, false]) {
      const context = await browser.newContext({ javaScriptEnabled })
      try {
        const page = await context.newPage()
        await page.route("http://localhost/**", async (route) => {
          const url = new URL(route.request().url())
          const path = join(
            root,
            site.directory,
            url.pathname,
            url.pathname.endsWith("/") ? "index.html" : "",
          )
          const contentType = {
            ".html": "text/html",
            ".js": "text/javascript",
            ".css": "text/css",
          }[extname(path)]
          const bytes = await readFile(path).catch(() => undefined)
          await route.fulfill(bytes ? { body: bytes, contentType } : { status: 404 })
        })
        await page.goto("http://localhost/help/answers/")
        const trigger = (name: string) =>
          javaScriptEnabled
            ? page.getByRole("button", { name, exact: true })
            : page.locator("summary", { hasText: name })
        const first = trigger("Install"),
          second = trigger("Remove")
        await first.focus()
        await first.press("Enter")
        await first.press("Tab")
        await expect(second).toBeFocused()
        await second.press("Space")
        await expect(page.getByText("Use the installer.", { exact: true })).toBeVisible()
        await expect(page.getByText("Use the uninstaller.", { exact: true })).toBeVisible()
        await second.press("Enter")
        await expect(page.getByText("Use the uninstaller.", { exact: true })).toBeHidden()
        await expect(page.getByText("Use the installer.", { exact: true })).toBeVisible()
      } finally {
        await context.close()
      }
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
