import { test, expect } from "@playwright/test"
import { cp, mkdtemp, readFile, rm } from "node:fs/promises"
import { execFileSync } from "node:child_process"
import { resolve } from "node:path"
import { serveDev } from "../packages/cli/src/dev.ts"

test("project components read as their projection without scripts and mount as islands with them", async ({ browser, page }) => {
  test.setTimeout(90_000)
  const root = await mkdtemp(resolve(".docs-sdk/components-"))
  let server: Awaited<ReturnType<typeof serveDev>> | undefined
  const staticContext = await browser.newContext({ javaScriptEnabled: false })
  try {
    await cp(resolve("tests/fixtures/components-site"), root, { recursive: true })
    execFileSync(process.execPath, [resolve("packages/cli/dist/cli.js"), "build", "--root", root])
    const markdown = await readFile(resolve(root, "dist/site/content/guide/start/index.md"), "utf8")
    expect(markdown).toContain("## Retry window *Since 0.4*")
    expect(markdown).toContain("Each click counts one **retry**.\n\nRetries: 3.")
    expect(markdown).not.toContain("<Counter")
    expect(await readFile(resolve(root, "dist/site/llms-full.txt"), "utf8")).toContain("Retries: 3.")
    server = await serveDev(root, { port: 0, log() {} })
    const url = new URL("/guide/start/", server.url).href

    const staticPage = await staticContext.newPage()
    await staticPage.goto(url)
    await expect(staticPage.locator('[data-docs-component="Since"]')).toHaveText("Since 0.4")
    await expect(staticPage.locator('[data-docs-component="Counter"]')).toContainText("Retries: 3.")
    await expect(staticPage.locator("[data-docs-children]")).toBeHidden()

    const errors: string[] = []
    page.on("pageerror", error => errors.push(error.message))
    await page.goto(url)
    const button = page.getByRole("button", { name: "Retries: 3" })
    await expect(button).toBeVisible()
    await expect(page.locator(".counter-note")).toHaveText("Each click counts one retry.")
    await expect(page.locator(".counter-note strong")).toHaveText("retry")
    await button.click()
    await expect(page.getByRole("button", { name: "Retries: 4" })).toBeVisible()
    await expect(page.locator('[data-docs-component="Since"]')).toHaveText("Since 0.4")
    expect(errors).toEqual([])
  } finally {
    await staticContext.close()
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})
