import {
  editorialLinkSuffix,
  literalHardBreakParagraph,
  literalListLabels,
} from "./markdown-editorial.js"
import { isScalar, LineCounter, parseDocument } from "yaml"
import { parseMdx } from "./markdown-mdx.js"
import { markdownParser } from "./markdown-parser.js"
import { DocsError } from "./model.js"

const pageMarkdownParser = markdownParser()

const fail = (message: string, source: string, extra: { line?: number } = {}): never => {
  throw new DocsError("DOCS_PAGE_INVALID", message, { source, ...extra })
}

export function pageTitleHeading(lines: string[], end: number) {
  const first = lines.findIndex((item, index) => index >= end && item.trim() !== "")
  const heading = first === -1 ? undefined : /^(#\s+)(.+?)\s*#*\s*$/.exec(lines[first]!)
  return heading && { line: first, prefix: heading[1]!, value: heading[2]! }
}

/** The title span in source, only when a plain first H1 supplies the title. */
export function markdownPageTitleSpan(content: string, source: string) {
  const lines = content.split("\n")
  const { values, end } = inspectPageFrontmatter(lines, source)
  if (Object.hasOwn(values, "title")) return undefined
  const heading = pageTitleHeading(lines, end)
  if (!heading || /[`]/.test(heading.value)) return undefined
  const lineStart = lines
    .slice(0, heading.line)
    .reduce((offset, line) => offset + line.length + 1, 0)
  const start = lineStart + heading.prefix.length
  return {
    start,
    end: start + heading.value.length,
    bodyStart: Math.min(content.length, lineStart + lines[heading.line]!.length + 1),
    value: heading.value,
  }
}

export function inspectPageFrontmatter(lines: string[], source: string) {
  if (lines[0]?.trim() !== "---")
    return {
      values: {} as Record<string, unknown>,
      end: 0,
      line: () => undefined,
      scalarRange: (_key: string): readonly [number, number] | undefined => undefined,
      withTitle: (title: string) => `---\ntitle: ${JSON.stringify(title)}\n---`,
      withFields: (fields: Readonly<Record<string, string>>) =>
        "---\n" +
        Object.entries(fields)
          .map(([key, value]) => key + ": " + JSON.stringify(value))
          .join("\n") +
        "\n---",
    }
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---")
  if (end === -1) fail("Frontmatter is not closed with ---.", source, { line: 1 })
  const counter = new LineCounter()
  const yaml = lines.slice(1, end).join("\n") + "\n"
  const document = parseDocument(yaml, {
    lineCounter: counter,
    uniqueKeys: true,
  })
  const [error] = document.errors
  if (error)
    fail(`Frontmatter is not valid YAML: ${error.message.split("\n")[0]}`, source, {
      line: counter.linePos(error.pos[0]).line + 1,
    })
  const value = document.toJS() as unknown
  if (value !== null && (typeof value !== "object" || Array.isArray(value)))
    fail("Frontmatter holds key: value fields.", source, { line: 2 })
  // The line a field starts on, for errors about its value.
  const line = (key: string) => {
    const node = document.getIn([key], true) as { range?: [number, number] } | undefined
    return node?.range ? counter.linePos(node.range[0]).line + 1 : undefined
  }
  return {
    values: (value ?? {}) as Record<string, unknown>,
    end: end + 1,
    line,
    scalarRange(key: string): readonly [number, number] | undefined {
      const node = document.getIn([key], true)
      if (
        !isScalar(node) ||
        !node.range ||
        typeof node.value !== "string" ||
        node.anchor ||
        node.tag
      )
        return undefined
      const [start, end] = node.range
      if (/[\r\n]/.test(yaml.slice(start, end))) return undefined
      return [lines[0]!.length + 1 + start, lines[0]!.length + 1 + end]
    },
    withTitle(title: string) {
      document.set("title", title)
      return "---\n" + document.toString() + "---"
    },
    withFields(fields: Readonly<Record<string, string>>) {
      for (const [key, value] of Object.entries(fields)) document.set(key, value)
      return "---\n" + document.toString() + "---"
    },
  }
}

type EditorialInline = {
  value: string
  mark?: "strong" | "emphasis" | "link" | "break"
  raw: string
  linkSuffix?: string
}

/** Locate editable one-line prose without rewriting protected inline or MDX content. */
export function pageEditorialSpans(source: string, bodyStart: number, file: string) {
  const body = source.slice(bodyStart)
  const precedingLines = source.slice(0, bodyStart).split("\n").length - 1
  const tree = file.endsWith(".mdx") ? parseMdx(body) : pageMarkdownParser.parse(body)
  const listItems = file.endsWith(".mdx")
    ? []
    : tree.children.flatMap((block) =>
        block.type === "list"
          ? literalListLabels(body, block).map(({ start, range, value }) => ({
              line: precedingLines + start.line,
              range: [bodyStart + range[0], bodyStart + range[1]] as const,
              value,
              syntax: "list" as const,
            }))
          : [],
      )
  const prose = tree.children.flatMap((block) => {
    if (block.type !== "paragraph" && block.type !== "heading") return []
    const start = block.children[0]?.position?.start.offset
    const end = block.children.at(-1)?.position?.end.offset
    if (start === undefined || end === undefined) return []
    const raw = body.slice(start, end)
    const hardBreaks =
      !file.endsWith(".mdx") && block.type === "paragraph" && literalHardBreakParagraph(block)
    // Only explicit, provenance-mapped hard breaks may span source lines.
    if ((!hardBreaks && /[\r\n]/.test(raw)) || /(?:^|[^\\])(?:\\\\)*[{}]/.test(raw)) return []
    const inline: EditorialInline[] = []
    for (const child of block.children) {
      const marked = child.type === "strong" || child.type === "emphasis" || child.type === "link"
      if (marked && (block.type !== "paragraph" || child.children.length !== 1)) return []
      const text = marked ? child.children[0] : child
      const from = child.position?.start.offset
      const to = child.position?.end.offset
      if (from === undefined || to === undefined) return []
      if (hardBreaks && child.type === "break") {
        inline.push({ value: "\n", mark: "break", raw: body.slice(from, to) })
        continue
      }
      if (text?.type !== "text") return []
      const linkSuffix = child.type === "link" ? editorialLinkSuffix(body, child) : undefined
      // Keep references, autolinks and MDX links outside the editable source map.
      if (child.type === "link" && (file.endsWith(".mdx") || !linkSuffix)) return []
      inline.push({
        value: text.value,
        mark: marked ? child.type : undefined,
        raw: body.slice(from, to),
        ...(linkSuffix && { linkSuffix }),
      })
    }
    const value = inline.map((part) => part.value).join("")
    if (!value.trim()) return []
    // Preserve non-ATX syntax (for example underline headings) in Workbench only.
    const prefix = body.slice(block.position!.start.offset!, start)
    const depth = block.type === "heading" ? block.depth : undefined
    if (depth !== undefined && (depth < 2 || !/^#{2,6}[ \t]+$/.test(prefix))) return []
    const blockPosition = block.position!
    return [
      {
        line: precedingLines + blockPosition.start.line,
        range: [bodyStart + start, bodyStart + end] as const,
        blockRange: [
          bodyStart + blockPosition.start.offset!,
          bodyStart + blockPosition.end.offset!,
        ] as const,
        depth,
        value,
        ...(inline.some((part) => part.mark) ? { inline } : {}),
      },
    ]
  })
  return { prose, listItems }
}
