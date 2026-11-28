import { createHash } from "node:crypto"
import { readFile, readdir } from "node:fs/promises"
import { pathToFileURL } from "node:url"
import { readPortablePost } from "./portable-text.js"
import { DocsError, readPage } from "@docs-sdk-dev/core"
import { resolveQueryView, type CollectionRecord } from "@docs-sdk-dev/core/collection"
import { parseContentMarkdown, projectContent, type LiteralBlock } from "@docs-sdk-dev/core/content"
import { parseContentJson } from "@docs-sdk-dev/core/content-json"

type Post = { title: string; published?: string; category: string; author: string; tags: string[]; html: string; draft: boolean }
const digest = (value: string) => createHash("sha256").update(value).digest("hex")

function isPublicationDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value)
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value
}

function decode(name: string, text: string, source: string) {
  if (name.endsWith(".md")) {
    const page = readPage(source, text, source)
    return { id: page.id, meta: { ...page.meta, title: page.title } as Record<string, unknown>, blocks: parseContentMarkdown(page.text).content.blocks }
  }
  if (name.endsWith(".portable.json")) return readPortablePost(text, source)
  const { content } = parseContentJson(text, source)
  const blocks = content.blocks.map((block): LiteralBlock => {
    if (block.type === "custom" || block.type === "reference" || block.type === "include" || block.type === "slot")
      throw new Error(`The blog requires literal content in ${source}.`)
    return block
  })
  return { id: name.slice(0, -5), meta: JSON.parse(text).post as Record<string, unknown> | undefined, blocks }
}

export async function blogArchive(root = new URL("../", import.meta.url)) {
  const directory = new URL("posts/", root)
  const records: CollectionRecord<Post>[] = []
  let pattern: Promise<string> | undefined
  for (const name of await readdir(directory)) {
    if (!name.endsWith(".md") && !name.endsWith(".json")) continue
    const source = `posts/${name}`
    const text = await readFile(new URL(name, directory), "utf8")
    const { id, meta, blocks } = decode(name, text, source)
    const { title, published, category, author, tags = [], draft, fieldNote } = meta ?? {}
    if (typeof title !== "string" || typeof category !== "string" || typeof author !== "string"
      || published !== undefined && !isPublicationDate(published)
      || !Array.isArray(tags) || !tags.every(tag => typeof tag === "string" && tag.trim())
      || draft !== undefined && typeof draft !== "boolean" || fieldNote !== undefined && typeof fieldNote !== "boolean")
      throw new Error(`Invalid post metadata in ${source}.`)
    const provenance = [{ source, revision: digest(text) }]
    if (fieldNote) {
      const source = "patterns/field-note.md"
      const footer = await (pattern ??= readFile(new URL(source, root), "utf8"))
      blocks.push(...parseContentMarkdown(footer).content.blocks)
      provenance.push({ source, revision: digest(footer) })
    }
    const output = projectContent({ schemaVersion: 1, blocks })
    const warning = output.losses.find(loss => loss.severity === "warning")
    if (name.endsWith(".portable.json") && warning) throw new DocsError("BLOG_PORTABLE_TEXT", warning.message, { source })
    records.push({ id, revision: provenance.length === 1 ? provenance[0]!.revision : digest(JSON.stringify(provenance)), provenance,
      value: { title, published, category, author, tags, draft: draft === true, html: output.html } })
  }
  const { selection: visible, navigation, content } = resolveQueryView<Post>({
    id: "published-posts", route: "/", link: item => ({ href: "posts/" + encodeURIComponent(item.id) + "/", title: item.value.title }),
    query: { filter: post => !post.draft && !!post.published,
      compare: (a, b) => b.published!.localeCompare(a.published!), groupBy: post => post.category } }, records)
  return { indexHtml: projectContent(content).html, archive: visible.groups.map(group => ({ category: group.key, posts: group.items.map(item => item.value.title) })),
    articles: visible.items.map(({ id, revision, provenance, value }, index) => ({
      href: navigation[index]!.href,
      id, revision, provenance, title: value.title, category: value.category, author: value.author, tags: value.tags, published: value.published!, html: value.html,
    })) }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(await blogArchive(), null, 2))
