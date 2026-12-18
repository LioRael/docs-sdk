import { expect, test } from "@playwright/test"
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { servePreview } from "../packages/site/src/dev.js"

const root = fileURLToPath(new URL("../apps/web", import.meta.url))

test("the official Site serves crawler metadata and a shared PNG card from its static publication", async ({
  request,
}) => {
  const preview = await servePreview(root, { port: 0 })
  try {
    const cover = await readFile(new URL("../apps/web/content/og.png", import.meta.url))
    const coverHash = createHash("sha256").update(cover).digest("hex")
    const coverPath = "/resource-assets/metadata/images/" + coverHash + ".png"
    const canonicals = new Set<string>()
    for (const route of [
      "/",
      "/get-started/introduction/",
      "/get-started/installation/",
      "/site/deploy/",
    ]) {
      const response = await request.get(new URL(route, preview.url).href, {
        headers: { "user-agent": "Twitterbot/1.0" },
      })
      expect(response.status()).toBe(200)
      const head = (await response.text()).split("</head>", 1)[0]!
      expect(head.match(/<title>/g)).toHaveLength(1)
      expect(head.match(/<link[^>]*rel="canonical"/g)).toHaveLength(1)
      expect(head.match(/property="og:image"/g)).toHaveLength(1)
      const og = head.match(/property="og:image" content="([^"]+)"/)?.[1]
      expect(og).toBe("https://docs-sdk.dev" + coverPath)
      if (route === "/")
        expect(head).toContain(
          'property="og:image:alt" content="Docs SDK — Documentation for the agent era."',
        )
      expect(head).toContain('name="twitter:image" content="' + og + '"')
      const canonical = head.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/)?.[1]
      expect(canonical).toBe(new URL(route, "https://docs-sdk.dev").href)
      canonicals.add(canonical!)
    }
    expect(canonicals.size).toBe(4)
    const image = await request.get(new URL(coverPath, preview.url).href)
    expect(image.status()).toBe(200)
    expect(image.headers()["content-type"]).toBe("image/png")
    const bytes = await image.body()
    expect(bytes).toEqual(cover)
    expect(bytes.readUInt32BE(16)).toBe(1200)
    expect(bytes.readUInt32BE(20)).toBe(630)

    for (const name of ["favicon.ico", "favicon.svg"]) {
      const favicon = await request.get(new URL("/" + name, preview.url).href)
      expect(favicon.status()).toBe(200)
      expect(await favicon.body()).toEqual(
        await readFile(new URL("../apps/web/public/" + name, import.meta.url)),
      )
    }
  } finally {
    await preview.close()
  }
})

test("large references keep their anchors and source without eagerly creating every syntax span", async ({
  browser,
  page,
}) => {
  const preview = await servePreview(root, { port: 0 })
  const plain = await browser.newPage({ javaScriptEnabled: false })
  try {
    const url = new URL("/reference/api/reader/", preview.url)
    await plain.goto(url.href)
    expect(await plain.locator("*").count()).toBeLessThan(8000)
    const heading = plain.locator("#variantid")
    await expect(heading).toBeVisible()
    const signature = "#variantid ~ :is(div,figure) pre code.language-typescript"
    const source = await plain.locator(signature).first().textContent()
    expect(source).toContain("variantId")
    await page.goto(url.href)
    const code = page.locator(signature).first()
    await expect(code.locator("[data-docs-token]")).toHaveCount(0)
    await page.goto(url.href + "#variantid")
    await expect(page.locator("#variantid")).toBeInViewport()
    await expect(code.locator("[data-docs-token]").first()).toBeVisible()
    await expect(page.locator("#variantid")).toBeInViewport()
    expect(await code.textContent()).toBe(source)
  } finally {
    await plain.close()
    await preview.close()
  }
})

test("official developer resources are linked and React theme reference topics retain legacy anchors", async ({
  page,
  request,
}) => {
  const preview = await servePreview(root, { port: 0 })
  const url = (path: string) => new URL(path, preview.url).href
  try {
    for (const locale of ["", "/zh-CN"]) {
      await page.goto(url(locale + "/"))
      const home = await page.content()
      type Identity = {
        "@id"?: string
        "@type"?: string
        "@graph"?: Identity[]
        contactPoint?: { url: string }
        author?: { "@id": string }
      }
      const schema = (
        await page.locator('script[type="application/ld+json"]').allTextContents()
      ).map((value) => JSON.parse(value) as Identity)
      const values = schema.flatMap((value) => value["@graph"] ?? [value])
      const organization = values.find((value) => value["@type"] === "Organization")
      const software = values.find((value) => value["@type"] === "SoftwareApplication")
      expect(organization?.contactPoint?.url).toBe("https://docs-sdk.dev/contact/")
      expect(software?.author?.["@id"]).toBe(organization?.["@id"])
      expect(home).toContain(locale ? "开源文档框架" : "documentation framework")
      await expect(page.locator(".landing-hero a").first()).toHaveAttribute(
        "href",
        locale + "/get-started/quick-start/",
      )

      await page.goto(url(locale + "/get-started/introduction/"))
      await expect(page.locator(`main a[href="${locale}/developers/"]`)).toBeVisible()
      const api = await page.goto(url(locale + "/developers/"))
      expect(api?.status()).toBe(200)
      await expect(page).toHaveTitle(/.+Docs SDK/)
      for (const path of ["/mcp/", "/reference/cli/"]) {
        await expect(page.locator(`main a[href="${locale}${path}"]`)).toBeVisible()
        const resource = await request.get(url(locale + path))
        expect(resource.status()).toBe(200)
        expect(await resource.text()).toMatch(/<title>[^<]*Docs SDK/)
      }
      const reference = locale + "/reference/api/react-theme"
      await page.goto(url(reference + "/#definetheme"))
      await expect(page.locator("#definetheme")).toBeVisible()
      await page.locator("#definetheme + p a").click()
      await expect(page).toHaveURL(/react-theme-composition\/#definetheme$/)
      await expect(page.locator("#definetheme")).toBeVisible()
      for (const part of [
        "",
        "-composition",
        "-defaults",
        "-layout",
        "-regions",
        "-renderers",
        "-tokens",
      ]) {
        await page.goto(url(reference + part + "/"))
        const text = await page.locator("body").innerText()
        expect(text.length, reference + part).toBeLessThan(70_000)
      }
    }
    const discovery = await request.get(url("/agent.json"))
    expect(discovery.status()).toBe(200)
    expect((await discovery.json()).mcp).toMatchObject({
      transport: "stdio",
      documentation: "https://docs-sdk.dev/mcp/",
    })
    for (const path of ["/llms.txt", "/developers/llms.txt"]) {
      const index = await request.get(url(path))
      expect(index.status()).toBe(200)
      const text = await index.text()
      expect(text).toMatch(/mcp/i)
      expect(text).toMatch(/cli/i)
    }
    for (const path of [
      "/robots.txt",
      "/sitemap.xml",
      "/openapi.json",
      "/.well-known/api-catalog",
      "/api-versioning.md",
    ]) {
      expect((await request.get(url(path))).status(), path).toBe(200)
    }
  } finally {
    await preview.close()
  }
})
