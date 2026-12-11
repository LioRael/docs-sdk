import { expect, test } from "@playwright/test"
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { createServer } from "vite"
import { buildSite } from "@docs-sdk-dev/site/build"
import { servePreview } from "@docs-sdk-dev/site/dev"

const fixture = resolve("examples/reading-themes")
for (const theme of ["archive", "scrub"] as const) {
  test(`${theme} runs from the same theme package in a static Site and an embedded Solid host`, async ({
    page,
    browser,
  }) => {
    test.setTimeout(60_000)
    page.setDefaultTimeout(5_000)
    await mkdir(resolve(".docs-sdk"), { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/reading-layout-"))
    const embedded = await createServer({
      root: fixture,
      server: { host: "127.0.0.1", port: 0, watch: null, ws: false },
      logLevel: "error",
    })
    let site: Awaited<ReturnType<typeof servePreview>> | undefined
    const noscript = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width: 390, height: 844 },
    })
    try {
      await cp(resolve(fixture, "content"), resolve(root, "content"), { recursive: true })
      await writeFile(
        resolve(root, "docs.config.ts"),
        `import { ${theme} } from "@docs-sdk-dev/example-reading-themes/config"
export default { site: { title: "Delivery handbook", theme: ${theme} } }`,
      )
      site = await test.step("Build and serve the static publication", async () => {
        await buildSite(root)
        return servePreview(root, { port: 0 })
      })
      const address = new URL("/guide/recovery/", site.url).href
      const staticPage = await noscript.newPage()
      staticPage.setDefaultTimeout(5_000)
      await staticPage.goto(address)
      const staticLayout = staticPage.locator(".reading-" + theme)
      await expect(staticLayout.getByRole("heading", { name: "Recovery handbook" })).toBeVisible()
      if (theme === "archive") {
        await expect(
          staticLayout.getByRole("link", { name: "Recovery handbook", exact: true }),
        ).toHaveAttribute("aria-current", "page")
        await staticLayout.locator(".archive-index > summary").press("Enter")
      }
      await staticLayout.getByRole("link", { name: "Verify delivery", exact: true }).first().click()
      await expect(staticPage).toHaveURL(/#verify-delivery$/)
      expect(await staticPage.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
      await embedded.listen()
      for (const url of [
        address,
        new URL("?theme=" + theme, embedded.resolvedUrls!.local[0]!).href,
      ]) {
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20_000 })
        const layout = page.locator(".reading-" + theme)
        await expect(layout.getByRole("heading", { level: 1 })).toBeVisible()
        if (theme === "scrub") {
          const slider = layout.getByRole("slider", { name: "Select chapter" })
          await expect(slider).toBeVisible()
          await slider.focus()
          await slider.press("End")
          await expect(page).toHaveURL(/#verify(?:-delivery)?$/)
          const track = await layout.locator('[data-slot="slider-track"]').boundingBox()
          expect(track).toBeTruthy()
          const { x, y, width, height } = track!
          await page.mouse.move(x + width - 1, y + height / 2)
          await page.mouse.down()
          await page.mouse.move(x + 1, y + height / 2, { steps: 8 })
          await page.mouse.up()
          await expect(page).toHaveURL(/#inspect(?:-the-queue)?$/)
        } else {
          const directory = layout.locator(".archive-directory")
          await directory.locator(":scope > summary").press("Enter")
          await expect(directory).toHaveAttribute("open")
          await expect(directory.getByRole("link").first()).toBeVisible()
        }
      }
    } finally {
      await page.close()
      await noscript.close()
      await embedded.close()
      await site?.close()
      await rm(root, { recursive: true, force: true })
    }
  })
}

test("the official shell serves an inherited Site and a responsive embedded panel", async ({
  page,
}) => {
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/official-layout-"))
  const embedded = await createServer({
    root: fixture,
    server: { host: "127.0.0.1", port: 0, watch: null, ws: false },
    logLevel: "error",
  })
  let site: Awaited<ReturnType<typeof servePreview>> | undefined
  try {
    await cp(resolve(fixture, "content"), resolve(root, "content"), { recursive: true })
    await mkdir(resolve(root, "site"))
    await writeFile(
      resolve(root, "site/theme.tsx"),
      `import { defineTheme, uiSdkTheme } from "@docs-sdk-dev/solid/theme"
export default defineTheme({ extends: uiSdkTheme, navigationPreset: "sidebar", Header: p => <div data-custom-header>{p.children}</div> })`,
    )
    site = await test.step("Build and serve the static publication", async () => {
      await buildSite(root)
      return servePreview(root, { port: 0 })
    })
    await page.goto(new URL("/guide/recovery/", site.url).href)
    await expect(page.locator("[data-custom-header] [data-slot=docs-header]")).toBeVisible()
    await expect(page.locator("[data-docs-layout] > main")).toBeVisible()
    await expect(page.locator(".ui-sidebar-rail")).toHaveCount(1)
    await embedded.listen()
    await page.goto(new URL("?theme=default", embedded.resolvedUrls!.local[0]!).href)
    const grid = page.locator(".docs-ui-panel [data-docs-layout]")
    await expect(grid.locator(":scope > article")).toBeVisible()
    const columns = () =>
      grid.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length)
    await page.setViewportSize({ width: 1200, height: 800 })
    await expect.poll(columns).toBe(3)
    await page.setViewportSize({ width: 390, height: 800 })
    await expect.poll(columns).toBe(1)
  } finally {
    await page.close()
    await site?.close()
    await embedded.close()
    await rm(root, { recursive: true, force: true })
  }
})
