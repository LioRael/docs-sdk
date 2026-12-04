import type { SourceContext } from "./source.js"
import { defineSource } from "./source.js"
import { defineExtension } from "./extensions.js"
import { defineCollection } from "./authoring.js"
import { type SourceInstance } from "./source.js"
import { DocsError } from "./model.js"
import type {
  ContentTree,
  Inline,
  JsonValue,
  LiteralBlock,
} from "@docs-sdk-dev/reader/content-schema"

interface Article {
  id: string
  title: string
  blocks?: LiteralBlock[]
  original: JsonValue
  revision?: string
}
interface CmsRecord extends Article {
  blocks: LiteralBlock[]
  entity: string
}
interface Options {
  file: string
  output?: "document" | "facts"
}
interface Fields extends Options {
  titleField?: string
  bodyField?: string
}
type Row = Record<string, unknown>

/** Fixture paths and CMS field paths are kept together in diagnostics. */
function decode(source: string) {
  const fail = (field: string, message: string): never => {
    throw new DocsError("DOCS_CMS_SOURCE", message, { source, field })
  }
  const row = (value: unknown, field: string): Row =>
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Row)
      : fail(field, "Expected an object.")
  const array = (value: unknown, field: string): unknown[] =>
    Array.isArray(value) ? value : fail(field, "Expected an array.")
  const text = (value: unknown, field: string): string =>
    typeof value === "string" ? value : fail(field, "Expected text.")
  const required = (value: unknown, field: string) =>
    text(value, field).trim() ? (value as string) : fail(field, "Expected nonempty text.")
  function marked(value: string, marks: readonly string[], field: string): Inline {
    let inline: Inline = { type: marks.includes("code") ? "code" : "text", value }
    for (const mark of marks) {
      if (mark === "code") continue
      const type = {
        bold: "strong",
        strong: "strong",
        italic: "emphasis",
        em: "emphasis",
        strikethrough: "strikethrough",
        "strike-through": "strikethrough",
      }[mark]
      if (type !== "strong" && type !== "emphasis" && type !== "strikethrough")
        fail(field, "Unsupported text mark " + mark)
      inline = { type: type as "strong" | "emphasis" | "strikethrough", children: [inline] }
    }
    return inline
  }
  function link(href: unknown, children: Inline[], field: string): Inline {
    const url = text(href, field)
    if (!/^(?:https?:\/\/|mailto:|\/[^/]|#)/i.test(url))
      fail(field, "Expected a web, mail, fragment or site-relative link.")
    return { type: "link", url, children }
  }
  function block(style: string, children: Inline[], field: string): LiteralBlock {
    if (style === "normal" || style === "paragraph") return { type: "paragraph", children }
    const match = /^(?:h|heading[-_])([1-6])$/.exec(style)
    if (!match) return fail(field, "Unsupported CMS block " + style)
    return { type: "heading", depth: Number(match[1]) as 1 | 2 | 3 | 4 | 5 | 6, children }
  }
  return { fail, row, array, text, required, marked, link, block }
}
type Decoder = ReturnType<typeof decode>
function source(
  kind: string,
  options: Options,
  extract: (raw: unknown, d: Decoder) => Article[],
): SourceInstance<CmsRecord> {
  return defineSource({
    sourceId: kind,
    cache: { version: "3", inputs: "context" as const, options },
    load: async (ctx: SourceContext) => {
      const file = await ctx.read(options.file),
        d = decode(options.file)
      let raw: unknown
      try {
        raw = JSON.parse(file.text)
      } catch {
        return { records: d.fail("$", "Expected a JSON snapshot.") }
      }
      return {
        records: extract(raw, d).map((article) => {
          const id =
            /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(article.id) && !article.id.startsWith("cms-id-")
              ? article.id
              : "cms-id-" +
                Array.from(new TextEncoder().encode(article.id), (byte) =>
                  byte.toString(16).padStart(2, "0"),
                ).join("")
          const entity = {
            id: "cms:" + ctx.scope + "/" + id,
            type: "cms",
            data: {
              provider: kind,
              remoteId: article.id,
              ...(article.revision && { revision: article.revision }),
              original: article.original,
            },
            provenance: [
              {
                source: options.file,
                revision: file.revision,
                symbol: article.id,
                ...(file.git && { git: file.git }),
              },
            ],
          }
          const document =
            options.output !== "facts" && article.blocks
              ? {
                  id,
                  scope: ctx.scope,
                  title: article.title,
                  file: options.file,
                  sourceRevision: file.revision,
                  ...(file.git && { git: file.git }),
                  contentDependencies: [entity.id],
                  content: { schemaVersion: 1 as const, blocks: article.blocks },
                }
              : undefined
          return {
            id,
            title: article.title,
            data: { ...article, blocks: article.blocks ?? [], entity: entity.id },
            source: options.file,
            entities: [entity],
            ...(document && { document }),
          }
        }),
      }
    },
  })
}

/** Keep the selected record queryable and link the generated section to its upstream fact. */
export function cmsTemplate() {
  return {
    id: "cms-article",
    source: "@docs-sdk-dev/core/sources",
    revision: "1",
    sections: [
      {
        id: "body",
        build: ({
          data,
          source,
        }: {
          data: CmsRecord
          source: string
        }): ContentTree & { source: string; derivedFrom: string[] } => ({
          schemaVersion: 1,
          blocks: data.blocks,
          source,
          derivedFrom: [data.entity],
        }),
      },
    ],
  }
}

export function notionBlocks(options: Options & { id: string; title: string }) {
  return source("notion", options, (raw, d) => {
    const envelope = Array.isArray(raw) ? undefined : d.row(raw, "$")
    if (envelope && (envelope.object !== "list" || envelope.has_more !== false))
      d.fail("$", "Expected the complete Notion block list or a cursor-locked aggregate.")
    const rows = d.array(envelope ? envelope.results : raw, "results")
    const blocks = rows.map((item, index) => {
      const at = "results[" + index + "]",
        record = d.row(item, at),
        type = d.required(record.type, at + ".type")
      if (record.object !== "block" || record.has_children !== false)
        d.fail(at, "Expected a leaf Notion block. Fetch and model nested blocks separately.")
      if (!["paragraph", "heading_1", "heading_2", "heading_3"].includes(type))
        d.fail(at + ".type", "Unsupported Notion block " + type)
      const contentPath = at + "." + type,
        content = d.row(record[type], contentPath)
      const children = d.array(content.rich_text, contentPath + ".rich_text").map((item, i) => {
        const field = contentPath + ".rich_text[" + i + "]",
          span = d.row(item, field)
        if (span.type !== "text") d.fail(field, "Unsupported Notion rich-text variant.")
        const flags = d.row(span.annotations ?? {}, field + ".annotations")
        const marks = Object.keys(flags).filter((key) => flags[key] === true)
        if (
          (flags.color && flags.color !== "default") ||
          (content.color && content.color !== "default")
        )
          d.fail(field, "Custom colors need a project projection.")
        const inline = d.marked(d.text(span.plain_text, field + ".plain_text"), marks, field)
        return span.href ? d.link(span.href, [inline], field + ".href") : inline
      })
      return d.block(type, children, at)
    })
    return [
      {
        id: d.required(options.id, "id"),
        title: d.required(options.title, "title"),
        blocks,
        original: raw as JsonValue,
      },
    ]
  })
}

export function sanityDocuments(options: Fields) {
  return source("sanity", options, (raw, d) =>
    d.array(d.row(raw, "$").result, "result").map((item, i) => {
      const at = "result[" + i + "]",
        doc = d.row(item, at)
      const bodyPath = at + "." + (options.bodyField ?? "body")
      const body = doc[options.bodyField ?? "body"]
      const blocks =
        body == null
          ? undefined
          : d.array(body, bodyPath).map((value, n) => {
              const field = bodyPath + "[" + n + "]",
                block = d.row(value, field)
              if (block._type !== "block" || block.listItem !== undefined)
                d.fail(field, "Expected a Portable Text paragraph or heading.")
              const defs = d
                .array(block.markDefs ?? [], field + ".markDefs")
                .map((def) => d.row(def, field + ".markDefs"))
              const children = d.array(block.children, field + ".children").map((value, j) => {
                const path = field + ".children[" + j + "]",
                  span = d.row(value, path)
                if (span._type !== "span") d.fail(path, "Unsupported Portable Text inline object.")
                const marks = d
                  .array(span.marks ?? [], path + ".marks")
                  .map((mark) => d.text(mark, path + ".marks"))
                const links = defs.filter((def) => marks.includes(String(def._key)))
                if (links.length > 1 || links.some((def) => def._type !== "link"))
                  d.fail(path, "Unsupported Portable Text annotation.")
                const inline = d.marked(
                  d.text(span.text, path + ".text"),
                  marks.filter((mark) => !links.some((def) => def._key === mark)),
                  path,
                )
                return links.length ? d.link(links[0]!.href, [inline], path) : inline
              })
              return d.block(d.text(block.style ?? "normal", field + ".style"), children, field)
            })
      return {
        id: d.required(doc._id, at + "._id"),
        revision: d.required(doc._rev, at + "._rev"),
        title: d.required(
          doc[options.titleField ?? "title"],
          at + "." + (options.titleField ?? "title"),
        ),
        blocks,
        original: doc as JsonValue,
      }
    }),
  )
}

export function contentfulEntries(options: Fields) {
  return source("contentful", options, (raw, d) => {
    const envelope = d.row(raw, "$"),
      items = d.array(envelope.items, "items")
    if (
      d.row(envelope.sys, "sys").type !== "Array" ||
      envelope.skip !== 0 ||
      envelope.total !== items.length
    )
      d.fail(
        "$",
        "Expected a complete Contentful CDA entry collection. Narrow the upstream query or supply a complete export.",
      )
    return items.map((item, i) => {
      const at = "items[" + i + "]",
        doc = d.row(item, at),
        sys = d.row(doc.sys, at + ".sys"),
        fields = d.row(doc.fields, at + ".fields")
      if (sys.type !== "Entry") d.fail(at + ".sys.type", "Expected a Contentful Entry.")
      const bodyPath = at + ".fields." + (options.bodyField ?? "body")
      const value = fields[options.bodyField ?? "body"]
      const body = value == null ? undefined : d.row(value, bodyPath)
      if (body && body.nodeType !== "document")
        d.fail(bodyPath, "Expected a Contentful Rich Text document.")
      function text(value: unknown, path: string): Inline {
        const span = d.row(value, path)
        if (span.nodeType !== "text")
          return d.fail(
            path,
            "Unsupported Contentful inline. Resolve linked entries and assets separately.",
          )
        const marks = d
          .array(span.marks, path + ".marks")
          .map((mark) => d.text(d.row(mark, path).type, path))
        return d.marked(d.text(span.value, path + ".value"), marks, path)
      }
      const blocks =
        body &&
        d.array(body.content, bodyPath + ".content").map((item, n) => {
          const path = bodyPath + ".content[" + n + "]",
            block = d.row(item, path)
          const children = d.array(block.content, path + ".content").map((item, j) => {
            const field = path + ".content[" + j + "]",
              node = d.row(item, field)
            if (node.nodeType !== "hyperlink") return text(node, field)
            return d.link(
              d.row(node.data, field + ".data").uri,
              d.array(node.content, field + ".content").map((child) => text(child, field)),
              field,
            )
          })
          return d.block(d.required(block.nodeType, path + ".nodeType"), children, path)
        })
      return {
        id: d.required(sys.id, at + ".sys.id"),
        revision: d.required(sys.updatedAt, at + ".sys.updatedAt"),
        title: d.required(
          fields[options.titleField ?? "title"],
          at + ".fields." + (options.titleField ?? "title"),
        ),
        blocks,
        original: doc as JsonValue,
      }
    })
  })
}

/** Render a pinned Notion block snapshot from one extension activation. */
export function notionDocs(options: {
  scope: string
  file: string
  id: string
  title: string
  access?: import("./access.js").AccessRule
}) {
  return defineExtension({
    id: "notion/" + options.scope,
    version: "1",
    collections: [
      defineCollection({
        id: options.scope,
        scope: options.scope,
        from: notionBlocks(options),
        template: cmsTemplate(),
        access: options.access,
      }),
    ],
  })
}
