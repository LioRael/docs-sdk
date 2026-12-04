import { sitemapXml } from "@docs-sdk-dev/core/sitemap"
import { pathToFileURL } from "node:url"
import { groupCollectionItems } from "@docs-sdk-dev/reader/collection"
import { projectContent } from "@docs-sdk-dev/core/content"
import { helpContributions, helpReader, signInView } from "../../content/src/help.js"
import { blogArchive } from "./archive.js"
import { createFetchServer } from "../../react/src/node-server.js"

const escape = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")

/** Build the article, archive and feed responses from a single selection of published records. */
export async function blogSite(base: URL, root?: URL, help?: ReturnType<typeof helpReader>) {
  const { articles, indexHtml } = await blogArchive(root, base)
  const pages = new Map<string, string>()
  const url = (path: string) => new URL(path, base)
  function page(path: string, title: string, body: string, locale = "en") {
    pages.set(
      url(path).pathname,
      `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><title>${escape(title)}</title><link rel="canonical" href="${escape(url(path).href)}"><link rel="alternate" type="application/rss+xml" href="${escape(url("feed.xml").href)}"></head><body><main><h1>${escape(title)}</h1>${body}</main></body></html>`,
    )
  }
  function listing(path: string, title: string, posts: typeof articles) {
    page(
      path,
      title,
      "<ul>" +
        posts
          .map(
            (post) =>
              `<li><a href="${escape(url(post.href).pathname)}">${escape(post.title)}</a></li>`,
          )
          .join("") +
        "</ul>",
    )
  }
  const reader = help ?? helpReader(await helpContributions())
  const helpEditions = ["en", "zh"].map((locale) => ({
    locale,
    url: url("help/" + locale + "/").href,
  }))
  for (const { locale, url: path } of helpEditions) {
    const view = signInView(reader, "blog", locale)
    page(path, locale === "en" ? "Sign in" : "登录", projectContent(view.content).html, locale)
  }

  const archivePath = (kind: string, label: string) => kind + "/" + encodeURIComponent(label) + "/"
  const link = (kind: string, label: string) =>
    `<a href="${escape(url(archivePath(kind, label)).pathname)}">${escape(label)}</a>`
  const months = groupCollectionItems(articles, (post) => post.published.slice(0, 7))
  const monthName = new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })
  const monthLinks = months.map(({ key, items }) => {
    const title = monthName.format(new Date(items[0]!.published))
    const path = archivePath("months", key)
    listing(path, title, items)
    return `<li><a href="${escape(url(path).pathname)}">${escape(title)}</a></li>`
  })
  const calendar = monthLinks.length
    ? `<nav aria-label="Monthly archives"><ul>${monthLinks.join("")}</ul></nav>`
    : ""
  page(
    "",
    "Field notebook",
    indexHtml +
      calendar +
      '<footer><a href="help/en/">Sign in</a> · <a href="help/zh/" lang="zh">登录</a></footer>',
  )
  for (const [kind, groups] of [
    ["categories", groupCollectionItems(articles, (post) => post.category)],
    ["authors", groupCollectionItems(articles, (post) => post.author)],
    ["tags", groupCollectionItems(articles, (post) => post.tags)],
  ] as const) {
    for (const { key, items } of groups) listing(archivePath(kind, key), key, items)
  }
  function recordingLinks(post: (typeof articles)[number]) {
    const media = post.recording
    if (!media) return ""
    const transcript = media.transcript
      ? ` · <a href="${escape(media.transcript)}">Transcript</a>`
      : ""
    return `<a href="${escape(media.url)}">${escape(media.title)}</a>${transcript}`
  }
  function recordingPlayer(post: (typeof articles)[number]) {
    const media = post.recording
    if (!media) return ""
    const tag = media.type.startsWith("audio/") ? "audio" : "video"
    return `<figure><${tag} controls preload="none" aria-label="${escape(media.title)}"><source src="${escape(media.url)}" type="${escape(media.type)}"></${tag}><figcaption>${recordingLinks(post)}</figcaption></figure>`
  }
  for (const post of articles)
    page(
      post.href,
      post.title,
      `<p>${link("authors", post.author)} · <time datetime="${post.published}">${post.published}</time> · ${[link("categories", post.category), ...post.tags.map((tag) => link("tags", tag))].join(" · ")}</p>${post.html}${recordingPlayer(post)}`,
    )
  const items = articles
    .map((post) => {
      const link = escape(url(post.href).href)
      const media = post.recording
      const enclosure = media
        ? `<enclosure url="${escape(media.url)}" type="${escape(media.type)}" length="${media.length}"/>`
        : ""
      const description = media ? post.html + "<p>" + recordingLinks(post) + "</p>" : post.html
      return `<item><guid isPermaLink="true">${link}</guid><link>${link}</link><title>${escape(post.title)}</title><pubDate>${new Date(post.published).toUTCString()}</pubDate><category>${escape(post.category)}</category>${enclosure}<description>${escape(description)}</description></item>`
    })
    .join("")
  const rss = `<?xml version="1.0" encoding="utf-8"?><rss version="2.0"><channel><title>Field notebook</title><link>${escape(base.href)}</link><description>Notes from the garden.</description>${items}</channel></rss>`
  const sitemap = sitemapXml(
    [...pages.keys()].map((path) => {
      const href = url(path).href
      return {
        url: href,
        alternates: helpEditions.some((edition) => edition.url === href) ? helpEditions : undefined,
      }
    }),
  )
  return async (request: Request) => {
    const path = new URL(request.url).pathname
    const feed = path === url("feed.xml").pathname
    const map = path === url("sitemap.xml").pathname
    const body = feed ? rss : map ? sitemap : pages.get(path)
    return body === undefined
      ? new Response(null, { status: 404 })
      : new Response(request.method === "HEAD" ? null : body, {
          headers: {
            "Content-Type":
              (feed ? "application/rss+xml" : map ? "application/xml" : "text/html") +
              "; charset=utf-8",
          },
        })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = new URL("http://127.0.0.1:4182/")
  createFetchServer(base.origin, await blogSite(base)).listen(4182, "127.0.0.1", () =>
    console.log(base.href),
  )
}
