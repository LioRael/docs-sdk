import { expect, test } from "@playwright/test"
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { servePreview } from "../packages/site/src/dev.js"

const root = fileURLToPath(new URL("../apps/web", import.meta.url))

test("the official Site serves crawler metadata and distinct PNG cards from its static publication", async ({
  request,
}) => {
  const preview = await servePreview(root, { port: 0 })
  try {
    const images = new Set<string>()
    for (const route of ["/", "/get-started/installation/", "/site/deploy/"]) {
      const response = await request.get(new URL(route, preview.url).href, {
        headers: { "user-agent": "Twitterbot/1.0" },
      })
      expect(response.status()).toBe(200)
      const head = (await response.text()).split("</head>", 1)[0]!
      expect(head.match(/<title>/g)).toHaveLength(1)
      expect(head.match(/<link[^>]*rel="canonical"/g)).toHaveLength(1)
      expect(head.match(/property="og:image"/g)).toHaveLength(1)
      const og = head.match(/property="og:image" content="([^"]+)"/)?.[1]
      expect(og).toMatch(
        /^https:\/\/docs-sdk\.dev\/resource-assets\/metadata\/og\/[a-f0-9]{64}\.png$/,
      )
      expect(head).toContain('name="twitter:image" content="' + og + '"')
      const path = new URL(og!).pathname
      images.add(path)
      const image = await request.get(new URL(path, preview.url).href)
      expect(image.status()).toBe(200)
      expect(image.headers()["content-type"]).toBe("image/png")
      const bytes = await image.body()
      expect(bytes.readUInt32BE(16)).toBe(1200)
      expect(bytes.readUInt32BE(20)).toBe(630)
    }
    expect(images.size).toBe(3)

    const fallback = await readFile(new URL("../apps/web/content/og.png", import.meta.url))
    const hash = createHash("sha256").update(fallback).digest("hex")
    const image = await request.get(
      new URL("resource-assets/metadata/images/" + hash + ".png", preview.url).href,
    )
    expect(image.status()).toBe(200)
    expect(await image.body()).toEqual(fallback)
  } finally {
    await preview.close()
  }
})
