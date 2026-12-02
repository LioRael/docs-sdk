import { test, expect } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { extname, resolve } from "node:path"

test("Quick Start copies the task for each layer and starting point", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: "http://localhost" })
  await page.route("http://localhost/**", async request => {
    const { pathname } = new URL(request.request().url())
    const file = resolve("apps/web/dist/site", "." + pathname, pathname.endsWith("/") ? "index.html" : "")
    const types: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" }
    try { await request.fulfill({ body: await readFile(file), contentType: types[extname(file)] }) }
    catch { await request.fulfill({ status: 404 }) }
  })
  await page.goto("http://localhost/get-started/quick-start/")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Quick Start")
  for (const [layer, task] of [["Site", "Publish a static"], ["Framework", "Render one documentation"], ["SDK", "Read one section"]]) {
    await page.getByRole("tab", { name: layer, exact: true }).click()
    for (const kind of ["Existing project", "New project"]) {
      await page.getByRole("tab", { name: kind, exact: true }).click()
      const code = page.locator("main pre:visible")
      await expect(code).toHaveCount(1)
      const expected = (await code.locator("code").innerText()).trimEnd()
      expect(expected.startsWith(task)).toBeTruthy()
      expect(expected).toContain(kind === "New project" ? "new directory" : "Inspect this repository")
      await page.getByRole("button", { name: /Copy( code)?$/i }).click()
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(expected)
    }
  }
  await page.getByRole("main").getByRole("link", { name: "Installation", exact: true }).click()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Installation")
})
