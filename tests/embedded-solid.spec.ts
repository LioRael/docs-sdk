import { expect, test } from "@playwright/test"
import { createServer } from "vite"
import { readFile } from "node:fs/promises"
import { resolve } from "node:path"

test("a Solid app owns the help route and reads the selected publication without the Site shell", async ({ page }) => {
  const server = await createServer({ root: resolve("examples/embedded-solid"), server: { host: "127.0.0.1", port: 0 }, logLevel: "error" })
  try {
    await server.listen()
    const { renderHelp } = await server.ssrLoadModule("/src/server.tsx")
    const readText = (path: string) => readFile(resolve("dist/site", path), "utf8")
    const rendered = await renderHelp(JSON.parse(await readText("manifest.json")), readText, { scope: "guide", id: "getting-started" })
    expect(rendered).toContain("Start locally")
    expect(rendered).toContain("Product help")
    await page.goto(server.resolvedUrls!.local[0]!)
    const help = page.getByRole("complementary", { name: "Product help" })
    await expect(help.locator("pre")).toContainText("Start locally")
    await page.getByRole("link", { name: "Configuration", exact: true }).click()
    await expect(help.getByRole("heading")).toHaveText("Configuration")
    await expect(help.locator("pre")).toContainText("docs.config.ts")
    await expect(help.getByRole("navigation", { name: "Related sections" }).getByRole("link").first()).toBeVisible()
    const search = help.getByRole("combobox", { name: "Search help" })
    await search.fill("configuration")
    await expect(help.getByRole("option").first()).toBeVisible()
    await search.press("ArrowDown")
    await expect(search).toHaveAttribute("aria-activedescendant", /.+/)
    await page.getByRole("link", { name: "Sign in", exact: true }).click()
    await expect(page.locator("article pre")).toContainText("POST /session")
    await page.getByRole("link", { name: "登录" }).click()
    await expect(page.locator("article pre")).toContainText("帐户令牌")
    await page.goto(server.resolvedUrls!.local[0]! + "#missing")
    await expect(help).toHaveText("Help unavailable for this edition.")
  } finally { await server.close() }
})
