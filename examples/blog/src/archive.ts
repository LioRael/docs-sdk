import { createHash } from "node:crypto"
import { readFile, readdir } from "node:fs/promises"
import { pathToFileURL } from "node:url"
import { readPortablePost } from "./portable-text.js"
import { DocsError, readPage } from "@docs-sdk-dev/core"
import { resolveQueryView, type CollectionRecord } from "@docs-sdk-dev/reader/collection"
import {
  parseContentMarkdown,
  projectContent,
  type LiteralBlock,
  type AttributeSchema,
  type JsonValue,
} from "@docs-sdk-dev/core/content"
import { parseContentJson, upgradeContentJson } from "@docs-sdk-dev/core/content-json"

import { readRecording, type Recording } from "./recording.js"

type Post = {
  recording?: Recording
  title: string
  published?: string
  category: string
  author: string
  tags: string[]
  html: string
  draft: boolean
  references: { id: string; field: string }[]
}
const digest = (value: string) => createHash("sha256").update(value).digest("hex")

function isTag(attrs: JsonValue): attrs is { tag: string; title?: string } {
  return (
    !!attrs &&
    typeof attrs === "object" &&
    !Array.isArray(attrs) &&
    typeof attrs.tag === "string" &&
    (attrs.title === undefined || typeof attrs.title === "string")
  )
}

const tagSchema: AttributeSchema = {
  version: 2,
  migrations: new Map([[1, (tag) => ({ tag })]]),
  validate: isTag,
}

export function reviewTagUpgrade(text: string, source: string) {
  return upgradeContentJson(text, { annotations: new Map([["notebook.tag", tagSchema]]) }, source)
}

function isPublicationDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value)
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value
}

const articlePath = (id: string) => "posts/" + encodeURIComponent(id) + "/"

function decode(name: string, text: string, source: string, base?: URL) {
  if (name.endsWith(".md")) {
    const page = readPage(source, text, source)
    return {
      references: [],
      id: page.id,
      meta: { ...page.meta, title: page.title } as Record<string, unknown>,
      blocks: parseContentMarkdown(page.text).content.blocks,
    }
  }
  if (name.endsWith(".portable.json"))
    return readPortablePost(text, source, (id) =>
      base ? new URL(articlePath(id), base).href : "../" + encodeURIComponent(id) + "/",
    )
  const { content } = parseContentJson(text, source)
  const blocks = content.blocks.map((block): LiteralBlock => {
    if (
      block.type === "value" ||
      block.type === "custom" ||
      block.type === "reference" ||
      block.type === "include" ||
      block.type === "slot"
    )
      throw new Error(`The blog requires literal content in ${source}.`)
    return block
  })
  return {
    references: [],
    id: name.slice(0, -5),
    meta: JSON.parse(text).post as Record<string, unknown> | undefined,
    blocks,
  }
}

export async function blogArchive(root = new URL("../", import.meta.url), base?: URL) {
  const directory = new URL("posts/", root)
  const records: CollectionRecord<Post>[] = []
  let pattern: Promise<string> | undefined
  for (const name of await readdir(directory)) {
    if (!name.endsWith(".md") && !name.endsWith(".json")) continue
    const source = `posts/${name}`
    const text = await readFile(new URL(name, directory), "utf8")
    const { id, meta, blocks, references } = decode(name, text, source, base)
    const { title, published, category, author, tags = [], draft, fieldNote } = meta ?? {}
    if (
      typeof title !== "string" ||
      typeof category !== "string" ||
      typeof author !== "string" ||
      (published !== undefined && !isPublicationDate(published)) ||
      !Array.isArray(tags) ||
      !tags.every((tag): tag is string => typeof tag === "string" && tag.trim() !== "") ||
      (draft !== undefined && typeof draft !== "boolean") ||
      (fieldNote !== undefined && typeof fieldNote !== "boolean")
    )
      throw new Error(`Invalid post metadata in ${source}.`)
    const recording = readRecording(meta?.recording, source)
    const provenance = [{ source, revision: digest(text) }]
    if (fieldNote) {
      const source = "patterns/field-note.md"
      const footer = await (pattern ??= readFile(new URL(source, root), "utf8"))
      blocks.push(...parseContentMarkdown(footer).content.blocks)
      provenance.push({ source, revision: digest(footer) })
    }
    const entity = "article:" + id
    const output = projectContent(
      { schemaVersion: 1, blocks },
      {
        source,
        origin: { kind: "entity", entity, variant: entity, provenance },
        annotations: new Map([
          [
            "notebook.tag",
            {
              schema: tagSchema,
              allowsSource: (origin) =>
                origin.kind === "entity" &&
                origin.entity === entity &&
                origin.provenance[0]?.source === source,
              project(attrs) {
                if (!isTag(attrs) || !tags.includes(attrs.tag))
                  throw new DocsError("BLOG_TAG", "Expected a tag declared by this article.", {
                    source,
                  })
                const path = "tags/" + encodeURIComponent(attrs.tag) + "/"
                return {
                  type: "link",
                  url: base ? new URL(path, base).href : "../../" + path,
                  title: attrs.title,
                }
              },
            },
          ],
        ]),
      },
    )
    const warning = output.losses.find((loss) => loss.severity === "warning")
    if (name.endsWith(".portable.json") && warning)
      throw new DocsError("BLOG_PORTABLE_TEXT", warning.message, { source })
    if (warning?.kind === "custom-mark")
      throw new DocsError("BLOG_CONTENT_PROJECTION", warning.message, { source })
    records.push({
      id,
      revision:
        provenance.length === 1 ? provenance[0]!.revision : digest(JSON.stringify(provenance)),
      provenance,
      value: {
        recording,
        title,
        published,
        category,
        author,
        tags,
        references,
        draft: draft === true,
        html: output.html,
      },
    })
  }
  const {
    selection: visible,
    navigation,
    content,
  } = resolveQueryView<Post>(
    {
      id: "published-posts",
      route: "/",
      link: (item) => ({ href: articlePath(item.id), title: item.value.title }),
      query: {
        filter: (post) => !post.draft && !!post.published,
        compare: (a, b) => b.published!.localeCompare(a.published!),
        groupBy: (post) => post.category,
      },
    },
    records,
  )
  const publishedIds = new Set(visible.items.map((item) => item.id))
  for (const item of visible.items) {
    for (const ref of item.value.references) {
      if (!publishedIds.has(ref.id))
        throw new DocsError(
          "BLOG_POST_REFERENCE",
          `Post ${ref.id} is unavailable in the published archive.`,
          { source: item.provenance[0]!.source, field: ref.field },
        )
    }
  }
  return {
    indexHtml: projectContent(content).html,
    archive: visible.groups.map((group) => ({
      category: group.key,
      posts: group.items.map((item) => item.value.title),
    })),
    articles: visible.items.map(({ id, revision, provenance, value }, index) => ({
      href: navigation[index]!.href,
      id,
      revision,
      provenance,
      ...(value.recording && { recording: value.recording }),
      title: value.title,
      category: value.category,
      author: value.author,
      tags: value.tags,
      published: value.published!,
      html: value.html,
    })),
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "--review-tag-upgrade") {
    const path = process.argv[3] ?? "examples/blog/posts/seedlings.json"
    process.stdout.write(reviewTagUpgrade(await readFile(path, "utf8"), path).source)
  } else console.log(JSON.stringify(await blogArchive(), null, 2))
}
