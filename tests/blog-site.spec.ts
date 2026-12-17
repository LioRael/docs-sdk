import { test, expect } from "@playwright/test"
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { reviewContentJsonEdit, upgradeContentJsonDocument } from "@docs-sdk-dev/core/content-json"
import { reviewTagUpgrade } from "../examples/blog/src/archive.ts"
import { blogSite } from "../examples/blog/src/site.ts"
import { createFetchServer } from "../examples/react/src/node-server.ts"

type PortableText = Record<string, unknown> & { marks?: string[] }
type PortablePost = Record<string, unknown> & {
  body: (Record<string, unknown> & { children?: PortableText[] })[]
}

test("Markdown and native articles share a published browser archive and RSS feed", async ({
  page,
}) => {
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-blog-"))
  try {
    for (const part of ["posts", "patterns"])
      await cp("examples/blog/" + part, join(root, part), { recursive: true })
    const files = pathToFileURL(root + "/")
    const canonical = new URL("https://garden.example/notebook/")
    let live = await blogSite(canonical, files)
    const tray =
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="12"><rect width="24" height="12" fill="green"/></svg>'
    const tone = await readFile("tests/fixtures/field-tone.wav")
    const server = createFetchServer(canonical.origin, async (request) =>
      new URL(request.url).pathname === "/cms-media/tray.svg"
        ? new Response(tray, { headers: { "content-type": "image/svg+xml" } })
        : new URL(request.url).pathname === "/field.wav"
          ? new Response(tone, { headers: { "content-type": "audio/wav" } })
          : live(request),
    )
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
    try {
      const address = server.address()
      if (!address || typeof address === "string") throw new Error("Missing local blog address")
      const origin = "http://127.0.0.1:" + address.port
      await page.goto(origin + "/notebook/")
      const months = page.getByRole("navigation", { name: "Monthly archives" })
      await expect(months.getByRole("link")).toHaveText(["October 2026", "September 2026"])
      await months.getByRole("link", { name: "September 2026" }).click()
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        canonical.href + "months/2026-09/",
      )
      await expect(page.getByRole("main").getByRole("link")).toHaveText([
        "Seedlings & shade",
        "Opening the field notebook",
      ])
      await page.getByRole("link", { name: "Seedlings & shade" }).click()
      await expect(page.getByRole("link", { name: "afternoon shade" })).toHaveAttribute(
        "href",
        canonical.href + "tags/Shade/",
      )
      await expect(page.locator("blockquote")).toContainText("Keep this bed in afternoon shade.")
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        canonical.href + "posts/seedlings/",
      )
      await expect(page.getByText("field note", { exact: true })).toBeVisible()
      await page.getByRole("link", { name: "Mira" }).click()
      await expect(page.getByRole("main").getByRole("link")).toHaveText([
        "First harvest",
        "Seedlings & shade",
      ])
      await page.getByRole("link", { name: "Seedlings & shade" }).click()
      await page.getByRole("link", { name: "Shade", exact: true }).click()
      await expect(page.getByRole("main").getByRole("link")).toHaveText(["Seedlings & shade"])
      await page.getByRole("link", { name: "Seedlings & shade" }).click()
      await page.getByRole("link", { name: "Notebook", exact: true }).click()
      await expect(page.getByRole("main").getByRole("link")).toHaveText([
        "Seedlings & shade",
        "Opening the field notebook",
      ])
      await page.getByRole("link", { name: "Seedlings & shade" }).click()
      await page.getByRole("link", { name: "Garden", exact: true }).click()
      await expect(page.getByRole("main").getByRole("link")).toHaveText([
        "First harvest",
        "Seedlings & shade",
      ])
      const titles = () =>
        page.evaluate(async () => {
          const feed = await fetch(
            document
              .querySelector<HTMLLinkElement>('link[rel="alternate"]')!
              .href.replace("https://garden.example", location.origin),
          )
          const xml = new DOMParser().parseFromString(await feed.text(), "application/xml")
          if (xml.querySelector("parsererror")) throw new Error("Invalid RSS XML")
          return [...xml.querySelectorAll("item > title")].map((title) => title.textContent)
        })
      expect(await titles()).toEqual([
        "First harvest",
        "Seedlings & shade",
        "Opening the field notebook",
      ])
      const sitemap = async () => {
        const response = await page.request.get(origin + "/notebook/sitemap.xml")
        expect(response.headers()["content-type"]).toContain("application/xml")
        return page.evaluate(
          (xml) => {
            const tree = new DOMParser().parseFromString(xml, "application/xml")
            if (tree.documentElement.namespaceURI !== "http://www.sitemaps.org/schemas/sitemap/0.9")
              throw new Error("Invalid sitemap")
            return [...tree.documentElement.children].map((entry) => ({
              url: entry.querySelector("loc")!.textContent,
              editions: [
                ...entry.getElementsByTagNameNS("http://www.w3.org/1999/xhtml", "link"),
              ].map((link) => [link.getAttribute("hreflang"), link.getAttribute("href")]),
            }))
          },
          await response.text(),
        )
      }
      const entries = await sitemap()
      const urls = entries.map((entry) => entry.url)
      for (const path of [
        "",
        "posts/seedlings/",
        "categories/Garden/",
        "tags/Shade/",
        "authors/Mira/",
      ])
        expect(urls).toContain(canonical.href + path)
      for (const path of ["posts/winter/", "posts/sowing-notes/", "feed.xml"])
        expect(urls).not.toContain(canonical.href + path)
      const editions = ["en", "zh"].map((locale) => [
        locale,
        canonical.href + "help/" + locale + "/",
      ])
      for (const [, url] of editions)
        expect(entries.find((entry) => entry.url === url)?.editions).toEqual(editions)
      const head = await page.request.head(origin + "/notebook/sitemap.xml")
      expect(head.status()).toBe(200)
      expect(await head.text()).toBe("")
      const draft = join(root, "posts/winter.md")
      const unpublished = await readFile(draft, "utf8")
      await writeFile(draft, unpublished.replace("draft: true", 'published: "2026-11-01"'))
      expect((await page.request.get(origin + "/notebook/posts/winter/")).status()).toBe(404)
      live = await blogSite(canonical, files)
      expect((await titles())[0]).toBe("Winter planting")
      await page.goto(origin + "/notebook/posts/winter/")
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Winter planting")
      expect((await sitemap()).map((entry) => entry.url)).toContain(
        canonical.href + "posts/winter/",
      )
      await page.goto(origin + "/notebook/")
      await months.getByRole("link", { name: "November 2026" }).click()
      await expect(page.getByRole("main").getByRole("link")).toHaveText(["Winter planting"])
      expect((await sitemap()).map((entry) => entry.url)).toContain(
        canonical.href + "months/2026-11/",
      )
      await writeFile(draft, unpublished)
      live = await blogSite(canonical, files)
      expect((await page.request.get(origin + "/notebook/posts/winter/")).status()).toBe(404)
      expect(await titles()).not.toContain("Winter planting")
      expect((await sitemap()).map((entry) => entry.url)).not.toContain(
        canonical.href + "posts/winter/",
      )
      expect((await page.request.get(origin + "/notebook/months/2026-11/")).status()).toBe(404)
      expect((await sitemap()).map((entry) => entry.url)).not.toContain(
        canonical.href + "months/2026-11/",
      )
      await writeFile(draft, unpublished.replace("draft: true", 'published: "2026-02-30"'))
      await expect(blogSite(canonical, files)).rejects.toThrow(
        "Invalid post metadata in posts/winter.md",
      )
      await writeFile(draft, unpublished)
      const cms = join(root, "posts/sowing-notes.portable.json")
      const exported = JSON.parse(await readFile(cms, "utf8")) as PortablePost
      const mediaUrl = origin + "/cms-media/tray.svg?size=24&view=top"
      const canonicalImage = new URL(
        "../../cms-media/tray.svg",
        canonical.href + "posts/sowing-notes/",
      ).href
      await page.route(canonicalImage, (route) =>
        route.fulfill({ contentType: "image/svg+xml", body: tray }),
      )
      const inlineImage = {
        _type: "image",
        _key: "inline",
        src: mediaUrl,
        alt: "Tray [A]",
        title: 'Seed tray "A"',
      }
      exported.body[0].children!.push(inlineImage)
      exported.body.push({
        _type: "image",
        _key: "overview",
        asset: { url: "../../cms-media/tray.svg" },
        alt: "Overhead tray",
      })
      const recording = {
        title: 'Greenhouse "sounds" & notes',
        url: origin + "/field.wav?day=1&take=2",
        type: "audio/wav",
        length: tone.length,
        transcript: canonical.href + "field-notes.txt",
      }
      exported.recording = recording
      exported.draft = false
      exported.published = "2026-11-02"
      await writeFile(cms, JSON.stringify(exported))
      live = await blogSite(canonical, files)
      await page.goto(origin + "/notebook/posts/sowing-notes/")
      await expect(page.locator("strong")).toHaveText("Keep the vents open")
      await expect(page.getByRole("link", { name: "seed ledger" })).toHaveAttribute(
        "href",
        "https://garden.example/ledger",
      )
      await expect(page.locator("audio[controls]")).toHaveAccessibleName(recording.title)
      await expect(page.locator("audio source")).toHaveAttribute("src", recording.url)
      await expect(page.getByRole("link", { name: "Transcript" })).toHaveAttribute(
        "href",
        recording.transcript,
      )
      const duration = await page.locator("audio").evaluate(async (player: HTMLAudioElement) => {
        player.muted = true
        await player.play()
        return player.duration
      })
      expect(duration).toBeCloseTo(0.1)
      const trayImage = page.getByRole("img", { name: "Tray [A]" })
      await expect(trayImage).toHaveAttribute("title", 'Seed tray "A"')
      await expect(trayImage).toHaveJSProperty("naturalWidth", 24)
      await expect(page.getByRole("img", { name: "Overhead tray" })).toHaveAttribute(
        "src",
        canonicalImage,
      )
      expect((await titles())[0]).toBe("Sowing under glass")
      const related = page.getByRole("link", { name: "shade notes" })
      const relatedUrl = canonical.href + "posts/seedlings/"
      await expect(related).toHaveAttribute("href", relatedUrl)
      await expect(page.locator("em").filter({ hasText: "shade notes" })).toBeVisible()
      const feed = await page.request.get(origin + "/notebook/feed.xml")
      const feedTarget = await page.evaluate(
        (xml) => {
          const doc = new DOMParser().parseFromString(xml, "application/xml")
          const item = [...doc.querySelectorAll("item")].find(
            (item) => item.querySelector("title")?.textContent === "Sowing under glass",
          )
          const article = new DOMParser().parseFromString(
            item!.querySelector("description")!.textContent!,
            "text/html",
          )
          const enclosure = item!.querySelector("enclosure")!
          return {
            enclosure: ["url", "type", "length"].map((name) => enclosure.getAttribute(name)),
            transcript: [...article.links]
              .find((link) => link.textContent === "Transcript")
              ?.getAttribute("href"),
            link: [...article.links]
              .find((link) => link.textContent === "shade notes")
              ?.getAttribute("href"),
            images: [...article.images].map((image) => [
              image.getAttribute("src"),
              image.alt,
              image.title,
            ]),
          }
        },
        await feed.text(),
      )
      expect(feedTarget).toEqual({
        enclosure: [recording.url, "audio/wav", String(tone.length)],
        transcript: recording.transcript,
        link: relatedUrl,
        images: [
          [mediaUrl, "Tray [A]", 'Seed tray "A"'],
          [canonicalImage, "Overhead tray", ""],
        ],
      })
      await writeFile(cms, JSON.stringify({ ...exported, recording: { ...recording, length: -1 } }))
      await expect(blogSite(canonical, files)).rejects.toMatchObject({
        code: "BLOG_RECORDING",
        location: { source: "posts/sowing-notes.portable.json", field: "recording.length" },
      })
      const unresolved = structuredClone(exported)
      unresolved.body[1].asset = { _type: "reference", _ref: "image-tray" }
      await writeFile(cms, JSON.stringify(unresolved))
      await expect(blogSite(canonical, files)).rejects.toMatchObject({
        code: "BLOG_PORTABLE_TEXT",
        location: { source: "posts/sowing-notes.portable.json", field: "body[1].asset.url" },
      })
      await writeFile(cms, JSON.stringify(exported))
      const seedlings = join(root, "posts/seedlings.json")
      const seedSource = await readFile(seedlings, "utf8")
      const reviewed = reviewTagUpgrade(seedSource, "posts/seedlings.json")
      const migrated = upgradeContentJsonDocument(reviewed.source, seedlings)
      expect(migrated.sourceVersion).toBe(2)
      const titled = reviewContentJsonEdit(migrated.source, {
        blockId: migrated.content.blocks[0]!.blockId!,
        path: ["children", 1, "attrs"],
        expected: '{"tag":"Shade"}',
        replacement: '{"tag":"Shade","title":"Browse shade notes"}',
      }).candidate.source
      const video = { ...recording, type: "video/webm", url: origin + "/greenhouse.webm" }
      const edited = JSON.parse(titled) as { post: Record<string, unknown> }
      edited.post.recording = video
      await writeFile(seedlings, JSON.stringify(edited))
      live = await blogSite(canonical, files)
      await page.goto(origin + "/notebook/posts/seedlings/")
      await expect(page.locator("video[controls] source")).toHaveAttribute("type", "video/webm")
      await expect(page.getByRole("link", { name: video.title })).toHaveAttribute("href", video.url)
      const annotation = page.getByRole("link", { name: "afternoon shade" })
      await expect(annotation).toHaveAttribute("href", canonical.href + "tags/Shade/")
      await expect(annotation).toHaveAttribute("title", "Browse shade notes")
      const unpublishedTarget = JSON.parse(seedSource) as { post: Record<string, unknown> }
      unpublishedTarget.post.draft = true
      await writeFile(seedlings, JSON.stringify(unpublishedTarget))
      await expect(blogSite(canonical, files)).rejects.toMatchObject({
        code: "BLOG_POST_REFERENCE",
        location: {
          source: "posts/sowing-notes.portable.json",
          field: "body[0].markDefs[1].post._ref",
        },
      })
      expect((await page.request.get(origin + "/notebook/posts/seedlings/")).status()).toBe(200)
      await writeFile(cms, JSON.stringify({ ...exported, draft: true }))
      const withdrawn = await blogSite(canonical, files)
      for (const path of ["posts/seedlings/", "posts/sowing-notes/"])
        expect((await withdrawn(new Request(new URL(path, canonical)))).status).toBe(404)
      await writeFile(seedlings, seedSource)
      const overlapping = structuredClone(exported)
      overlapping.body[0].children![4].marks!.push("ledger")
      await writeFile(cms, JSON.stringify(overlapping))
      await expect(blogSite(canonical, files)).rejects.toMatchObject({
        code: "BLOG_PORTABLE_TEXT",
        location: {
          source: "posts/sowing-notes.portable.json",
          field: "body[0].children[4].marks",
        },
      })
      await writeFile(cms, JSON.stringify(exported))
      const draftId = { ...exported, _id: "drafts.sowing-notes", title: "Private revision" }
      await writeFile(join(root, "posts/private.portable.json"), JSON.stringify(draftId))
      live = await blogSite(canonical, files)
      expect(await titles()).not.toContain("Private revision")
      expect(
        (await page.request.get(origin + "/notebook/posts/drafts.sowing-notes/")).status(),
      ).toBe(404)
      exported.body[0].children![0].marks = ["botanist-comment"]
      const original = JSON.stringify(exported)
      await writeFile(cms, original)
      await expect(blogSite(canonical, files)).rejects.toMatchObject({
        code: "BLOG_PORTABLE_TEXT",
        location: {
          source: "posts/sowing-notes.portable.json",
          field: expect.stringContaining("instructions"),
        },
      })
      expect(await readFile(cms, "utf8")).toBe(original)
      expect((await titles())[0]).toBe("Sowing under glass")
    } finally {
      await new Promise<void>((done) => server.close(() => done()))
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
