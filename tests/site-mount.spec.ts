import { copyPlayground } from "./fixtures/playground.ts"
import { test, expect } from "@playwright/test"
import { cp, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { serveDev } from "../packages/cli/src/dev.ts"

test("the published site navigates, searches and renders examples beneath its deployment path", async ({
  page,
  request,
}) => {
  test.setTimeout(60_000)
  const checkout = process.cwd()
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/mounted-site-"))
  try {
    await copyPlayground(root)
    await symlink(resolve(checkout, "node_modules"), resolve(root, "node_modules"), "dir")
    await mkdir(resolve(root, "public/images"), { recursive: true })
    await mkdir(resolve(root, "public/media"), { recursive: true })
    await cp(
      resolve(checkout, "tests/fixtures/field-tone.wav"),
      resolve(root, "public/media/field sample.wav"),
    )
    await writeFile(resolve(root, "public/media/field.txt"), "Wind in the trees.")
    await writeFile(
      resolve(root, "content/pages/guide/recording.mdx"),
      [
        "# Field recording",
        "",
        '<Audio src="/media/field%20sample.wav?take=2" title="Field sounds" transcript="/media/field.txt" transcriptTitle="Read the transcript" />',
      ].join("\n"),
    )
    await writeFile(
      resolve(root, "public/images/icon.svg"),
      '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" />',
    )
    await writeFile(resolve(root, "site/theme.tsx"), 'import "./region.css"; export default {}')
    await writeFile(
      resolve(root, "site/region.css"),
      'h1 { color: rgb(13, 47, 83); background-image: url("./tile.svg?no-inline") }',
    )
    const tile = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'
    await writeFile(resolve(root, "site/tile.svg"), tile)
    const guide = resolve(root, "content/pages/guide/getting-started.md")
    await writeFile(
      guide,
      (await readFile(guide, "utf8")) + "\n![Mounted icon](/images/icon.svg)\n",
    )
    const config = resolve(root, "content/settings.ts")
    const external = "https://legacy.example/manual?edition=1#start"
    const settings = (await readFile(config, "utf8")).replace(
      "https://docs-sdk.dev",
      "https://docs.example.com/products/sdk/",
    )
    await writeFile(
      config,
      settings +
        "\nredirects.push(" +
        JSON.stringify({ from: "/guide/legacy/", to: external }) +
        ")\n",
    )
    const dev = await serveDev(root, { port: 0, host: "127.0.0.1" })
    try {
      const site = new URL("products/sdk/", dev.url).href
      const themeImage = page.waitForResponse((response) =>
        response.url().startsWith(site + "assets/tile-"),
      )
      const inter = page.waitForResponse(
        (response) =>
          response.url().startsWith(site + "assets/Inter-") && response.url().endsWith(".woff2"),
      )
      await page.goto(dev.url)
      await expect(page).toHaveURL(site)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Docs SDK")
      await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("color", "rgb(13, 47, 83)")
      const image = await themeImage
      expect(image.ok()).toBe(true)
      expect(await image.text()).toBe(tile)
      expect((await inter).ok()).toBe(true)
      const styles = await page
        .locator("head link[data-docs-style]")
        .evaluateAll((links) => links.map((link) => (link as HTMLLinkElement).href))
      const sheets = await Promise.all(
        styles.map(async (href) => ({ href, text: await (await page.request.get(href)).text() })),
      )
      const fontStyles = sheets.find(({ text }) => /Inter-[a-f0-9]{12}\.woff2/.test(text))
      expect(fontStyles).toBeDefined()
      const publishedAssets = await readdir(resolve(root, "dist/site/assets"))
      expect(publishedAssets.some((file) => /^Geist-Latin-.*\.woff2$/.test(file))).toBe(true)
      const noticePath = publishedAssets.find((file) => /^Inter-OFL-[a-f0-9]{12}\.txt$/.test(file))
      expect(noticePath).toBeDefined()
      expect(fontStyles?.text).not.toContain("PREAMBLE")
      const notice = await page.request.get(new URL(noticePath!, fontStyles!.href).href)
      expect(notice.ok()).toBe(true)
      expect(await notice.text()).toBe(
        await readFile("packages/web/styles/fonts/islands/Inter-OFL.txt", "utf8"),
      )
      expect(
        await page.evaluate(async () => {
          await document.fonts.ready
          return [...document.fonts].some(
            (font) => font.family === "DocsInter" && font.status === "loaded",
          )
        }),
      ).toBe(true)
      await page.getByRole("link", { name: "Get started", exact: true }).first().click()
      await expect(page).toHaveURL(site + "guide/getting-started/")
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        "https://docs.example.com/products/sdk/guide/getting-started/",
      )
      await expect(page.getByRole("img", { name: "Mounted icon" })).toHaveAttribute(
        "src",
        "/products/sdk/images/icon.svg",
      )
      expect(
        await (await request.get(site + "content/guide/getting-started/index.md")).text(),
      ).toContain("](/products/sdk/images/icon.svg)")
      for (const [relation, path] of [
        ['link[rel="alternate"][type="text/markdown"]', "content/guide/getting-started/index.md"],
        ['link[rel="help"][type="text/plain"]', "llms.txt"],
        ['link[rel="describedby"][type="application/json"]', "manifest.json"],
      ]) {
        await expect(page.locator(relation!)).toHaveAttribute("href", "/products/sdk/" + path)
        expect((await request.get(site + path)).ok()).toBe(true)
      }
      const redirectRules = await (await request.get(site + "_redirects")).text()
      expect(redirectRules).toContain(
        "/products/sdk/guide/start/ /products/sdk/guide/getting-started/ 301\n",
      )
      expect(redirectRules).toContain("/products/sdk/guide/legacy/ " + external + " 301\n")
      expect(redirectRules).toContain("/products/sdk/guide/legacy " + external + " 301\n")
      const redirect = await request.get(site + "guide/legacy/")
      expect(redirect.ok()).toBe(true)
      const redirectPage = await redirect.text()
      expect(redirectPage).toContain('<link rel="canonical" href="' + external + '">')
      expect(redirectPage).toContain('content="0; url=' + external + '"')
      const md = await request.get(site + "llms.txt")
      expect(await md.text()).toContain("](/products/sdk/content/")
      expect(await md.text()).toContain("[llms-full.txt](/products/sdk/llms-full.txt)")
      const full = await (await request.get(site + "llms-full.txt")).text()
      expect(full).toContain("\nURL: /products/sdk/guide/getting-started/\n")
      expect(full).toContain("](/products/sdk/images/icon.svg)")
      expect((await (await request.get(site + "manifest.json")).json()).basePath).toBe(
        "/products/sdk",
      )
      expect((await request.get(dev.url + "manifest.json")).status()).toBe(404)
      await page.goto(site + "guide/start/")
      await expect(page).toHaveURL(site + "guide/getting-started/")
      await page.goto(site + "guide/recording/")
      const audio = page.locator("audio[controls]")
      await expect(audio).toHaveAccessibleName("Field sounds")
      await expect(audio).toHaveAttribute("src", "/products/sdk/media/field%20sample.wav?take=2")
      const recordingUrl = site + "media/field%20sample.wav?take=2"
      const bytes = await readFile(resolve(checkout, "tests/fixtures/field-tone.wav"))
      const partial = await request.get(recordingUrl, { headers: { Range: "bytes=0-1" } })
      expect(partial.status()).toBe(206)
      expect(partial.headers()["content-range"]).toBe(`bytes 0-1/${bytes.length}`)
      expect(await partial.body()).toEqual(bytes.subarray(0, 2))
      const suffix = await request.get(recordingUrl, { headers: { Range: "bytes=-2" } })
      expect(suffix.status()).toBe(206)
      expect(await suffix.body()).toEqual(bytes.subarray(-2))
      const head = await request.head(recordingUrl, { headers: { Range: "bytes=0-1" } })
      expect(head.status()).toBe(200)
      expect(head.headers()["content-length"]).toBe(String(bytes.length))
      const outside = await request.get(recordingUrl, { headers: { Range: "bytes=999999999-" } })
      expect(outside.status()).toBe(416)
      const sound = page.waitForResponse((response) => response.url() === recordingUrl)
      await audio.evaluate((element: HTMLAudioElement) => element.load())
      expect((await sound).headers()["content-type"]).toBe("audio/wav")
      await expect
        .poll(() => audio.evaluate((element: HTMLAudioElement) => element.duration))
        .toBeGreaterThan(0)
      const transcript = page.getByRole("link", { name: "Read the transcript" })
      await expect(transcript).toHaveAttribute("href", "/products/sdk/media/field.txt")
      const recording = await (await request.get(site + "content/guide/recording/index.md")).text()
      expect(recording).toContain("[Field sounds](/products/sdk/media/field%20sample.wav?take=2)")
      expect(recording).toContain("[Read the transcript](/products/sdk/media/field.txt)")
      await page.goto(site + "components/version/v1/locale/en/disclosure/")
      await expect(page.locator(".example-body [data-slot=collapsible-trigger]")).toHaveText(
        "Advanced options",
      )
      await page.getByRole("button", { name: /^Search/ }).click()
      await page
        .getByRole("combobox", { name: "Search query" })
        .fill("filter components by framework")
      await page
        .getByRole("dialog")
        .getByRole("option", { name: /List components/ })
        .first()
        .click()
      await expect(page).toHaveURL(/\/products\/sdk\/[^#]+#.+/)
      await page.getByRole("button", { name: /^Search/ }).click()
      const frenchIndex = page.waitForResponse((response) =>
        response.url().startsWith(site + "search/fr/"),
      )
      await page.getByRole("combobox", { name: "Search language" }).click()
      await page.getByRole("option", { name: "Français", exact: true }).click()
      await page.getByRole("combobox", { name: "Search query" }).fill("disclosure")
      await expect(
        page.locator('[data-slot="command-list"]').getByRole("option").first(),
      ).toContainText("Disclosure (français)")
      expect((await frenchIndex).ok()).toBe(true)
    } finally {
      await page.goto("about:blank")
      await dev.close()
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
