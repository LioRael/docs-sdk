import { test, expect } from "@playwright/test"
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { blogSite } from "../examples/blog/src/site.ts"
import { createFetchServer } from "../examples/react/src/node-server.ts"

test("Markdown and native articles share a published browser archive and RSS feed", async ({ page }) => {
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-blog-"))
  try {
    for (const part of ["posts", "patterns"]) await cp("examples/blog/" + part, join(root, part), { recursive: true })
    const files = pathToFileURL(root + "/")
    const canonical = new URL("https://garden.example/notebook/")
    let live = await blogSite(canonical, files)
    const server = createFetchServer(canonical.origin, request => live(request))
    await new Promise<void>(done => server.listen(0, "127.0.0.1", done))
    try {
      const address = server.address()
      if (!address || typeof address === "string") throw new Error("Missing local blog address")
      const origin = "http://127.0.0.1:" + address.port
      await page.goto(origin + "/notebook/")
      const months = page.getByRole("navigation", { name: "Monthly archives" })
      await expect(months.getByRole("link")).toHaveText(["October 2026", "September 2026"])
      await months.getByRole("link", { name: "September 2026" }).click()
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", canonical.href + "months/2026-09/")
      await expect(page.getByRole("main").getByRole("link")).toHaveText(["Seedlings & shade", "Opening the field notebook"])
      await page.getByRole("link", { name: "Seedlings & shade" }).click()
      await expect(page.locator("blockquote")).toContainText("Keep this bed in afternoon shade.")
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", canonical.href + "posts/seedlings/")
      await expect(page.getByText("field note", { exact: true })).toBeVisible()
      await page.getByRole("link", { name: "Mira" }).click()
      await expect(page.getByRole("main").getByRole("link")).toHaveText(["First harvest", "Seedlings & shade"])
      await page.getByRole("link", { name: "Seedlings & shade" }).click()
      await page.getByRole("link", { name: "Shade", exact: true }).click()
      await expect(page.getByRole("main").getByRole("link")).toHaveText(["Seedlings & shade"])
      await page.getByRole("link", { name: "Seedlings & shade" }).click()
      await page.getByRole("link", { name: "Notebook", exact: true }).click()
      await expect(page.getByRole("main").getByRole("link")).toHaveText(["Seedlings & shade", "Opening the field notebook"])
      await page.getByRole("link", { name: "Seedlings & shade" }).click()
      await page.getByRole("link", { name: "Garden", exact: true }).click()
      await expect(page.getByRole("main").getByRole("link")).toHaveText(["First harvest", "Seedlings & shade"])
      const titles = () => page.evaluate(async () => {
        const feed = await fetch(document.querySelector<HTMLLinkElement>('link[rel="alternate"]')!.href.replace("https://garden.example", location.origin))
        const xml = new DOMParser().parseFromString(await feed.text(), "application/xml")
        if (xml.querySelector("parsererror")) throw new Error("Invalid RSS XML")
        return [...xml.querySelectorAll("item > title")].map(title => title.textContent)
      })
      expect(await titles()).toEqual(["First harvest", "Seedlings & shade", "Opening the field notebook"])
      const sitemap = async () => {
        const response = await page.request.get(origin + "/notebook/sitemap.xml")
        expect(response.headers()["content-type"]).toContain("application/xml")
        return page.evaluate(xml => {
          const tree = new DOMParser().parseFromString(xml, "application/xml")
          if (tree.documentElement.namespaceURI !== "http://www.sitemaps.org/schemas/sitemap/0.9") throw new Error("Invalid sitemap")
          return [...tree.documentElement.children].map(entry => ({
            url: entry.querySelector("loc")!.textContent,
            editions: [...entry.getElementsByTagNameNS("http://www.w3.org/1999/xhtml", "link")].map(link =>
              [link.getAttribute("hreflang"), link.getAttribute("href")]),
          }))
        }, await response.text())
      }
      const entries = await sitemap()
      const urls = entries.map(entry => entry.url)
      for (const path of ["", "posts/seedlings/", "categories/Garden/", "tags/Shade/", "authors/Mira/"])
        expect(urls).toContain(canonical.href + path)
      for (const path of ["posts/winter/", "posts/sowing-notes/", "feed.xml"]) expect(urls).not.toContain(canonical.href + path)
      const editions = ["en", "zh"].map(locale => [locale, canonical.href + "help/" + locale + "/"])
      for (const [, url] of editions) expect(entries.find(entry => entry.url === url)?.editions).toEqual(editions)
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
      expect((await sitemap()).map(entry => entry.url)).toContain(canonical.href + "posts/winter/")
      await page.goto(origin + "/notebook/")
      await months.getByRole("link", { name: "November 2026" }).click()
      await expect(page.getByRole("main").getByRole("link")).toHaveText(["Winter planting"])
      expect((await sitemap()).map(entry => entry.url)).toContain(canonical.href + "months/2026-11/")
      await writeFile(draft, unpublished)
      live = await blogSite(canonical, files)
      expect((await page.request.get(origin + "/notebook/posts/winter/")).status()).toBe(404)
      expect(await titles()).not.toContain("Winter planting")
      expect((await sitemap()).map(entry => entry.url)).not.toContain(canonical.href + "posts/winter/")
      expect((await page.request.get(origin + "/notebook/months/2026-11/")).status()).toBe(404)
      expect((await sitemap()).map(entry => entry.url)).not.toContain(canonical.href + "months/2026-11/")
      await writeFile(draft, unpublished.replace("draft: true", 'published: "2026-02-30"'))
      await expect(blogSite(canonical, files)).rejects.toThrow("Invalid post metadata in posts/winter.md")
      await writeFile(draft, unpublished)
      const cms = join(root, "posts/sowing-notes.portable.json")
      const exported = JSON.parse(await readFile(cms, "utf8"))
      exported.draft = false
      exported.published = "2026-11-02"
      await writeFile(cms, JSON.stringify(exported))
      live = await blogSite(canonical, files)
      await page.goto(origin + "/notebook/posts/sowing-notes/")
      await expect(page.locator("strong")).toHaveText("Keep the vents open")
      await expect(page.getByRole("link", { name: "seed ledger" })).toHaveAttribute("href", "https://garden.example/ledger")
      expect((await titles())[0]).toBe("Sowing under glass")
      const draftId = { ...exported, _id: "drafts.sowing-notes", title: "Private revision" }
      await writeFile(join(root, "posts/private.portable.json"), JSON.stringify(draftId))
      live = await blogSite(canonical, files)
      expect(await titles()).not.toContain("Private revision")
      expect((await page.request.get(origin + "/notebook/posts/drafts.sowing-notes/")).status()).toBe(404)
      exported.body[0].children[0].marks = ["botanist-comment"]
      const original = JSON.stringify(exported)
      await writeFile(cms, original)
      await expect(blogSite(canonical, files)).rejects.toMatchObject({ code: "BLOG_PORTABLE_TEXT",
        location: { source: "posts/sowing-notes.portable.json", field: expect.stringContaining("instructions") } })
      expect(await readFile(cms, "utf8")).toBe(original)
      expect((await titles())[0]).toBe("Sowing under glass")
    } finally { await new Promise<void>(done => server.close(() => done())) }
  } finally { await rm(root, { recursive: true, force: true }) }
})
