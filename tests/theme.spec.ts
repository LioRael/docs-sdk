import { test, expect } from "@playwright/test"
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { execFileSync } from "node:child_process"
import { resolve } from "node:path"
import { serveDev } from "../packages/cli/src/dev.ts"

test("a consumer's theme survives SSG, dev reloads, storage changes and disabled scripts", async ({ browser, page, context }) => {
  test.setTimeout(90_000)
  const root = await mkdtemp(resolve(".docs-sdk/theme-consumer-"))
  const staticContext = await browser.newContext({ javaScriptEnabled: false, colorScheme: "light" })
  let server: Awaited<ReturnType<typeof serveDev>> | undefined
  try {
    await cp(resolve("tests/fixtures/theme-site"), root, { recursive: true })
    execFileSync(process.execPath, [resolve("packages/cli/dist/cli.js"), "build", "--root", root])
    const html = await readFile(resolve(root, "dist/site/guide/start/index.html"), "utf8")
    server = await serveDev(root, { port: 0, log() {} })
    const url = new URL("/guide/start/", server.url).href
    const links = (text: string) => Array.from(text.matchAll(/<link rel="stylesheet" href="([^"]+)"/g), match => match[1])
    expect(links(html)).toHaveLength(3)
    expect(links(await (await fetch(url)).text())).toEqual(links(html))
    const staticPage = await staticContext.newPage()
    await staticPage.goto(url)
    await expect(staticPage.locator("body")).toHaveCSS("background-color", "rgb(20, 20, 20)")
    await expect(staticPage.locator("main header")).toHaveAttribute("aria-label", "Field manual")
    await expect(staticPage.locator("main header")).toHaveAttribute("data-locale", "en")
    await expect(staticPage.getByRole("heading", { level: 1 })).toHaveText("Start")
    expect((await staticPage.locator("main header").evaluate(el => getComputedStyle(el).getPropertyValue("--article-header"))).trim()).toBe("present")
    await expect(staticPage.locator(".layout")).toHaveCSS("display", "grid")
    await expect(staticPage.locator(".layout")).toHaveCSS("grid-template-columns", /240px 700px/)
    await expect(staticPage.locator(".prose a")).toHaveCSS("color", "rgb(66, 96, 144)")
    await expect(staticPage.locator("code")).toHaveCSS("font-family", /Courier/)
    await expect(staticPage.locator("html")).toHaveAttribute("data-docs-density", "compact")
    await expect(staticPage.locator("html")).toHaveAttribute("data-docs-contrast", "increased")
    await expect(staticPage.locator(".sidebar")).toHaveCSS("top", "24px")
    await expect(staticPage.locator(".prose p").first()).toHaveCSS("margin-bottom", "19px")
    await expect(staticPage.locator("main h1")).toHaveCSS("font-size", "33px")
    await expect(staticPage.locator(".prose h3")).toHaveCSS("font-size", "22px")
    await expect(staticPage.locator(".sidebar a").first()).toHaveCSS("font-size", "14px")
    const code = staticPage.locator("pre code")
    await expect(code.locator("[aria-hidden=true][data-docs-line]")).toHaveCount(2)
    expect(await code.textContent()).toBe("npm install\nnpm test\n")
    expect(await code.locator("[data-docs-line]").last().evaluate(el => getComputedStyle(el, "::before").content)).toBe('"2"')
    await staticPage.close()

    await page.goto(url)
    const picker = page.getByRole("combobox", { name: "Appearance" })
    await expect(picker).toHaveText("Dark")
    const other = await context.newPage()
    await other.goto(url)
    await picker.focus()
    await picker.press("Enter")
    await page.getByRole("option", { name: "System" }).click()
    await expect(other.getByRole("combobox", { name: "Appearance" })).toHaveText("System")
    await other.emulateMedia({ colorScheme: "light" })
    await expect(other.locator("body")).toHaveCSS("background-color", "rgb(252, 252, 252)")
    await other.route("**/*.js", route => route.abort())
    await other.reload()
    await expect(other.locator("body")).toHaveCSS("background-color", "rgb(252, 252, 252)")
    await other.close()
    await page.addInitScript(() => Object.defineProperty(window, "localStorage", { get() { throw Error("Unavailable") } }))
    await page.reload()
    await expect(picker).toHaveText("Dark")
    await picker.press("Enter")
    await page.getByRole("option", { name: "Light", exact: true }).click()
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(252, 252, 252)")

    const next = server.next()
    const file = resolve(root, "docs.config.ts")
    await writeFile(file, (await readFile(file, "utf8")).replace('appearance: "dark"', 'cssMode: "replace", appearance: "dark"'))
    const rebuilt = await next
    expect(rebuilt).toMatchObject({ type: "built" })
    const replaced = links(await (await fetch(url)).text())
    expect(replaced).toEqual([links(html)[2], links(html)[1]])
  } finally {
    // Close live-reload connections before waiting for the dev server to drain.
    await Promise.all([context.close(), staticContext.close()])
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})
