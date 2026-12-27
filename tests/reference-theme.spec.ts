import { test, expect } from "@playwright/test"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { servePreview } from "../packages/cli/src/dev.ts"

for (const [renderer, scoped] of [
  ["solid", false],
  ["solid", true],
  ["react", true],
] as const) {
  test(`Reference keeps the article and its index in sync on ${renderer} Site (${scoped ? "mixed" : "all"})`, async ({
    page,
    browser,
  }) => {
    test.setTimeout(100_000)
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/reference-"))
    let server: Awaited<ReturnType<typeof servePreview>> | undefined
    try {
      await mkdir(resolve(root, "content/pages/api/client"), { recursive: true })
      await mkdir(resolve(root, "content/pages/apiary"), { recursive: true })
      await mkdir(resolve(root, "site"))
      await writeFile(
        resolve(root, "docs.config.ts"),
        "export default " +
          JSON.stringify({
            site: {
              title: "Library",
              renderer,
              theme: scoped ? { referenceScopes: ["api"] } : { preset: "reference" },
            },
          }),
      )
      await writeFile(
        resolve(root, "site/theme.tsx"),
        'export default {referenceEntry: ({anchor})=>anchor==="item-72"?{detail:"function"}:undefined}',
      )
      await writeFile(
        resolve(root, "content/pages/apiary/start.md"),
        "# Start\n\n[Text](/api/client/text/)\n",
      )
      if (scoped) {
        await mkdir(resolve(root, "content/pages/apiary/workflows"))
        await writeFile(resolve(root, "content/pages/apiary/workflows/setup.md"), "# Setup\n")
      }
      await writeFile(
        resolve(root, "content/pages/api/client/text.md"),
        "# std.text\n\n" +
          Array.from(
            { length: 80 },
            (_, i) => `## std.text.item${i} [#item-${i}]\n\nRead a value from the text.\n\n`,
          ).join("") +
          "\n| Header | Value |\n| --- | --- |\n| Authorization | Token |\n",
      )
      execFileSync(process.execPath, [resolve("packages/cli/dist/cli.js"), "build", "--root", root])
      server = await servePreview(root, { port: 0 })
      const url = new URL("/api/client/text/", server.url).href
      const outside = new URL("/apiary/start/", server.url).href
      await page.setViewportSize({ width: 1280, height: 740 })
      await page.goto(outside)
      if (scoped) {
        await expect(page.locator("[data-docs-reference]")).toHaveCount(0)
        await expect(page.locator('link[data-docs-page-style="reference"]')).toHaveCount(0)
      }
      const tabs = page.locator("[data-reference-switch]")
      if (scoped) {
        await expect(tabs).toHaveCSS("border-radius", "11px")
        await expect(tabs.locator("[aria-current]")).toHaveText("Guides")
        const header = page.locator("header.bar")
        const sidebar = page.locator(".nav-desktop")
        await expect(sidebar.locator('a[href="/apiary/start/"]')).toBeVisible()
        await expect(sidebar.locator('a[href="/apiary/workflows/setup/"]')).toHaveCount(1)
        await expect(sidebar.locator('a[href^="/api/"]')).toHaveCount(0)
        const geometry = await header.boundingBox()
        await tabs.getByText("API").click()
        await expect(tabs.locator("[aria-current]")).toHaveText("API")
        await expect.poll(() => header.boundingBox()).toEqual(geometry)
        await expect(header.locator(".search button")).toHaveCSS("border-width", "0px")
        await expect(tabs).toHaveCSS("border-radius", "11px")
        await expect(page.locator("main .table-scroll").last()).toHaveCSS("border-radius", "8px")
        await page.setViewportSize({ width: 390, height: 820 })
        await tabs.getByText("Guides").click()
        await expect(page).toHaveURL(outside)
        await expect(page.locator("[data-docs-reference]")).toHaveCount(0)
        await expect(tabs).toBeInViewport()
        const drawer = page
          .locator(".nav-mobile > summary:visible, .docs-mobile-menu-trigger:visible")
          .first()
        await drawer.click()
        await expect(page.locator('nav.sidebar a[href="/apiary/start/"]:visible')).toBeVisible()
        await drawer.click()
        await page.setViewportSize({ width: 710, height: 820 })
        await expect(header.locator(".search .search-icon")).toBeVisible()
        await expect(header.locator(".search .search-label")).toBeHidden()
        await page.setViewportSize({ width: 1280, height: 740 })
      } else await expect(tabs).toHaveCount(0)
      await page.locator('main a[href="/api/client/text/"]').first().click()
      const filter = page.locator("[data-reference-filter] input")
      const panel = page.locator("[data-reference-index] nav")
      const active = panel.locator('[aria-current="location"]')
      await expect(filter).toBeVisible()
      await expect(panel.locator("a")).toHaveCount(80)
      await filter.fill("not in this module")
      await expect(panel.getByRole("status")).toContainText("not in this module")
      await filter.fill("function")
      await expect(panel.getByRole("link")).toHaveCount(1)
      await filter.fill("STD.TEXT.item72")
      await filter.press("ArrowDown")
      await expect(panel.locator('a[href="#item-72"]')).toBeFocused()
      await page.keyboard.press("Enter")
      await expect(page).toHaveURL(url + "#item-72")
      await expect(active).toHaveAttribute("href", "#item-72")
      await filter.fill("")
      await expect(active).toBeInViewport()
      await page.reload()
      await expect(active).toHaveAttribute("href", "#item-72")
      await expect(active).toBeInViewport()
      await page.locator("main").evaluate((main) => (main.scrollTop = main.scrollHeight * 0.35))
      await expect(active).not.toHaveAttribute("href", "#item-72")
      await expect(active).toBeInViewport()
      expect(await page.evaluate(() => window.scrollY)).toBe(0)
      await page.setViewportSize({ width: 390, height: 820 })
      await expect(filter).not.toBeVisible()
      await page.locator("[data-reference-index]>summary").click()
      await expect(active).toBeInViewport()
      await filter.fill("item79")
      await filter.press("Enter")
      await expect(page).toHaveURL(url + "#item-79")
      await expect(page.locator("#item-79")).toBeInViewport()
      await expect(filter).not.toBeVisible()
      await page.locator("[data-reference-nav]>summary").click()
      await expect(
        page.locator('[data-reference-nav] a[href="/apiary/start/"]:visible').first(),
      ).toBeVisible()
      await page.keyboard.press("Escape")
      await expect(page.locator("[data-reference-nav]>summary")).toBeFocused()
      await page.setViewportSize({ width: 1280, height: 740 })
      await expect(filter).toBeVisible()
      const plain = await browser.newPage({ javaScriptEnabled: false })
      try {
        await plain.goto(url + "#item-72")
        await expect(plain.locator("#item-72")).toBeInViewport()
        await expect(plain.locator('[data-reference-index] a[href="#item-72"]')).toBeVisible()
        await expect(plain.locator("[data-reference-filter]")).toBeHidden()
      } finally {
        await plain.close()
      }
    } finally {
      await server?.close()
      await rm(root, { recursive: true, force: true })
    }
  })
}

for (const [renderer, referenceStyle] of [
  ["solid", "classic"],
  ["react", "classic"],
  ["solid", "islands"],
  ["react", "islands"],
] as const) {
  const islands = referenceStyle === "islands"
  test(
    "Reference renders a module catalog and searches symbols on " + renderer + " " + referenceStyle,
    async ({ page }) => {
      test.setTimeout(100_000)
      await mkdir(".docs-sdk", { recursive: true })
      const root = await mkdtemp(resolve(".docs-sdk/catalog-"))
      let server: Awaited<ReturnType<typeof servePreview>> | undefined
      try {
        for (const directory of ["content/pages", "site", "public"])
          await mkdir(resolve(root, directory), { recursive: true })
        const put = (file: string, content: string) => writeFile(resolve(root, file), content)
        await put(
          "docs.config.ts",
          "export default " +
            JSON.stringify({
              site: { renderer, title: "Library", theme: { preset: "reference", referenceStyle } },
            }),
        )
        await put(
          "site/theme.tsx",
          'export default {reference:({route})=>({brand:"Library",caption:"API",version:"0.8",home:"/text/",modules:[{group:"Data",label:"std.text",href:"/text/",count:2}],links:[{label:"Changes",href:"/changes/"}],searchIndex:{url:"/symbols.json",suggestions:["std.text.trim"]},keywords:["fn"],...(route==="/changes/"?{kind:"changes",entries:[{label:"join",anchor:"join",detail:"added",tone:"added"}]}:{kind:"module"})})}',
        )
        await put(
          "content/pages/text.md",
          "# std.text\n\nString utilities.\n\n## std.text.trim [#trim]\n\n~~~text\nfn trim()\n~~~\n\n## std.text.join [#join]\n\nJoin text.\n",
        )
        await put("content/pages/changes.md", "# Changes\n\n## Added [#join]\n\nJoin text.\n")
        await put(
          "public/symbols.json",
          JSON.stringify([
            ["std.text.trim", "fn", "/text/#trim"],
            ["std.text.join", "fn", "/text/#join", "Concatenate strings"],
            ["invalid", "fn", "javascript:alert(0)"],
          ]),
        )
        execFileSync(process.execPath, [
          resolve("packages/cli/dist/cli.js"),
          "build",
          "--root",
          root,
        ])
        server = await servePreview(root, { port: 0 })
        const url = new URL("/text/", server.url).href
        await page.goto(url)
        await expect(page.locator("[data-reference-header] [data-reference-version]")).toHaveText(
          "0.8",
        )
        const reader = page.locator("[data-reference-grid] main")
        await expect(reader).toHaveCSS("border-radius", islands ? "14px" : "20px")
        if (islands) {
          const fill = await reader.evaluate((el) => getComputedStyle(el).backgroundColor)
          expect(fill).not.toEqual("rgba(0, 0, 0, 0)")
          const panels = page.locator(
            "[data-reference-header], [data-reference-nav] > div, [data-reference-index] > div",
          )
          await expect(panels).toHaveCount(3)
          for (const panel of await panels.all()) {
            await expect(panel).toHaveCSS("border-radius", "14px")
            await expect(panel).toHaveCSS("background-color", fill)
          }
          await expect(page.locator("[data-reference-nav] section a")).toHaveCSS(
            "font-family",
            /DocsInter/,
          )
          await expect(page.locator("header .search .search-icon")).toBeVisible()
        }
        await expect(
          page.locator("[data-reference-grid] main [data-docs-code-frame]").first(),
        ).toHaveCSS("border-radius", islands ? "16px" : "14px")
        if (!islands)
          await expect(page.locator("[data-reference-grid] .islands-scroll-edges")).toHaveCount(0)
        await expect(page.locator("[data-reference-nav] small")).toHaveText("2")
        await expect(page.locator("main pre b")).toHaveText("fn")
        await page.keyboard.press("/")
        const search = page.getByRole("combobox")
        await expect(page.getByRole("option")).toContainText("std.text.trim")
        await expect(search).toHaveCSS("outline-width", "0px")
        await expect(search).toHaveCSS("font-family", /DocsInter/)
        await search.fill("invalid")
        await expect(page.getByRole("option")).toHaveCount(0)
        await search.fill("concatenate")
        await expect(page.locator(".ui-search-dialog [role=option]")).toContainText("std.text.join")
        await search.press("Enter")
        await expect(page).toHaveURL(url + "#join")
        await expect(page.locator("[data-reference-index] [aria-current]")).toHaveAttribute(
          "href",
          "#join",
        )
        await page.setViewportSize({ width: 850, height: 820 })
        await expect(page.locator("[data-reference-picker]")).toBeVisible()
        await expect(page.locator("[data-reference-filter] input")).toBeVisible()
        await page.locator("[data-reference-header] nav a").click()
        await expect(page.locator("[data-reference-tone=added]")).toHaveText("joinadded")
        await expect(page.locator("[data-reference-header] nav a")).toHaveAttribute(
          "aria-current",
          "page",
        )
        await page.setViewportSize({ width: 390, height: 820 })
        await page.locator("[data-reference-picker]").selectOption({ label: "std.text" })
        await expect(page).toHaveURL(url)
        await expect(page.locator("[data-reference-index] nav")).toBeHidden()
        if (islands) {
          const picker = page.locator("[data-reference-picker]")
          const symbols = page.locator("[data-reference-index] summary")
          for (const control of [picker, symbols]) {
            await expect(control).toHaveCSS("border-radius", "14px")
            await expect(control).toHaveCSS("height", "44px")
          }
        }
        await page.locator("[data-reference-index] summary").click()
        await expect(page.locator("[data-reference-filter] input")).toBeVisible()
      } finally {
        await server?.close()
        await rm(root, { recursive: true, force: true })
      }
    },
  )
}

test("Mixed sites can opt into Islands and override the guide directory", async ({ page }) => {
  test.setTimeout(60_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/reference-sidebar-"))
  try {
    await mkdir(resolve(root, "content/pages/api"), { recursive: true })
    await mkdir(resolve(root, "content/pages/guides"))
    await writeFile(resolve(root, "content/pages/api/list.md"), "# List\n\n## Parameters\n")
    await writeFile(resolve(root, "content/pages/guides/start.md"), "# Start\n")
    for (const guideSidebar of [true, false]) {
      if (!guideSidebar)
        await writeFile(resolve(root, "content/pages/guides/setup.md"), "# Setup\n")
      const theme = { referenceScopes: ["api"], referenceStyle: "islands", guideSidebar }
      await writeFile(
        resolve(root, "docs.config.ts"),
        "export default " +
          JSON.stringify({ site: { title: "Library", renderer: "react", theme } }),
      )
      execFileSync(process.execPath, [resolve("packages/cli/dist/cli.js"), "build", "--root", root])
      const server = await servePreview(root, { port: 0 })
      try {
        await page.goto(new URL("/guides/start/", server.url).href)
        await expect(page.locator(".ui-sidebar-rail")).toHaveCount(guideSidebar ? 1 : 0)
        const header = page.locator("header.bar")
        await expect(header).toHaveCSS("height", "64px")
        const bounds = await header.boundingBox()
        await page.locator("[data-reference-switch]").getByText("API").click()
        await expect(page.locator("[data-docs-reference]")).toBeVisible()
        await expect.poll(() => header.boundingBox()).toEqual(bounds)
      } finally {
        await server.close()
      }
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
