import { test, expect } from "@playwright/test"
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { serveDev } from "../packages/cli/src/dev.ts"

test("the published site navigates, searches and renders examples beneath its deployment path", async ({ page, request }) => {
  test.setTimeout(60_000)
  const checkout = process.cwd()
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/mounted-site-"))
  try {
    await Promise.all(["content", "site", "package.json", "bun.lock", "packages/cli/src"].map(file =>
      cp(resolve(checkout, file), resolve(root, file), { recursive: true })))
    await symlink(resolve(checkout, "node_modules"), resolve(root, "node_modules"), "dir")
    await mkdir(resolve(root, "public/images"), { recursive: true })
    await writeFile(resolve(root, "public/images/icon.svg"), '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" />')
    await writeFile(resolve(root, "site/theme.tsx"), 'import "./region.css"; export default {}')
    await writeFile(resolve(root, "site/region.css"), 'h1 { color: rgb(13, 47, 83); background-image: url("./tile.svg?no-inline") }')
    const tile = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'
    await writeFile(resolve(root, "site/tile.svg"), tile)
    const guide = resolve(root, "content/pages/guide/getting-started.md")
    await writeFile(guide, (await readFile(guide, "utf8")) + "\n![Mounted icon](/images/icon.svg)\n")
    const config = resolve(root, "content/settings.ts")
    const external = "https://legacy.example/manual?edition=1#start"
    const settings = (await readFile(config, "utf8")).replace("https://docs-sdk.dev", "https://docs.example.com/products/sdk/")
    await writeFile(config, settings + "\nredirects.push(" + JSON.stringify({ from: "/guide/legacy/", to: external }) + ")\n")
    const dev = await serveDev(root, { port: 0, host: "127.0.0.1" })
    try {
      const site = new URL("products/sdk/", dev.url).href
      const themeImage = page.waitForResponse(response => response.url().startsWith(site + "assets/tile-"))
      const geist = page.waitForResponse(response => response.url().startsWith(site + "assets/Geist-") && response.url().endsWith(".woff2"))
      await page.goto(dev.url)
      await expect(page).toHaveURL(site)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Docs SDK")
      await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("color", "rgb(13, 47, 83)")
      const image = await themeImage
      expect(image.ok()).toBe(true)
      expect(await image.text()).toBe(tile)
      expect((await geist).ok()).toBe(true)
      expect(await page.evaluate(async () => {
        await document.fonts.ready
        return [...document.fonts].some(font => font.family === "Geist" && font.status === "loaded")
      })).toBe(true)
      await page.getByRole("link", { name: "Get started", exact: true }).first().click()
      await expect(page).toHaveURL(site + "guide/getting-started/")
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://docs.example.com/products/sdk/guide/getting-started/")
      await expect(page.getByRole("img", { name: "Mounted icon" })).toHaveAttribute("src", "/products/sdk/images/icon.svg")
      expect(await (await request.get(site + "content/guide/getting-started/index.md")).text()).toContain("](/products/sdk/images/icon.svg)")
      const redirectRules = await (await request.get(site + "_redirects")).text()
      expect(redirectRules).toContain("/products/sdk/guide/start/ /products/sdk/guide/getting-started/ 301\n")
      expect(redirectRules).toContain("/products/sdk/guide/legacy/ " + external + " 301\n")
      expect(redirectRules).toContain("/products/sdk/guide/legacy " + external + " 301\n")
      const redirect = await request.get(site + "guide/legacy/")
      expect(redirect.ok()).toBe(true)
      const redirectPage = await redirect.text()
      expect(redirectPage).toContain('<link rel="canonical" href="' + external + '">')
      expect(redirectPage).toContain('content="0; url=' + external + '"')
      const md = await request.get(site + "llms.txt")
      expect(await md.text()).toContain("](/products/sdk/content/")
      expect((await (await request.get(site + "manifest.json")).json()).basePath).toBe("/products/sdk")
      expect((await request.get(dev.url + "manifest.json")).status()).toBe(404)
      await page.goto(site + "guide/start/")
      await expect(page).toHaveURL(site + "guide/getting-started/")
      await page.goto(site + "components/version/v1/locale/en/disclosure/")
      await page.getByRole("button", { name: "Run Disclosure example" }).click()
      await expect(page.locator(".example-body [data-slot=collapsible-trigger]")).toHaveText("Advanced options")
      await page.getByRole("button", { name: /^Search/ }).click()
      await page.getByRole("combobox", { name: "Search query" }).fill("filter components by framework")
      await page.getByRole("dialog").getByRole("option", { name: /List components/ }).first().click()
      await expect(page).toHaveURL(/\/products\/sdk\/[^#]+#.+/)
      await page.getByRole("button", { name: /^Search/ }).click()
      const frenchIndex = page.waitForResponse(response => response.url().startsWith(site + "search/fr/"))
      await page.getByRole("combobox", { name: "Search language" }).click()
      await page.getByRole("option", { name: "Français", exact: true }).click()
      await page.getByRole("combobox", { name: "Search query" }).fill("disclosure")
      await expect(page.locator('[data-slot="command-list"]').getByRole("option").first()).toContainText("Disclosure (français)")
      expect((await frenchIndex).ok()).toBe(true)
    } finally {
      await page.goto("about:blank")
      await dev.close()
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
