import {
  editorialFence,
  editorialImage,
  editorialTable,
  editorialProse,
  literalListLabels,
} from "./markdown-editorial.js"
import { isScalar, LineCounter, parseDocument } from "yaml"
import { maskMdxFrontmatter, parseMdx } from "./markdown-mdx.js"
import { markdownParser, visibleMarkdownText } from "./markdown-parser.js"
import { DocsError } from "./model.js"

const pageMarkdownParser = markdownParser()
export { compileMarkdown } from "./markdown.js"

/** Visible source ranges, paired with the block the editor can actually reveal.
 * Offsets and lines still include the original frontmatter and line endings. */
export function pageReferenceSpans(source: string, file: string) {
  const body = maskMdxFrontmatter(source, file)
  const tree = file.endsWith(".mdx") ? parseMdx(body) : pageMarkdownParser.parse(body)
  type Node = (typeof tree.children)[number]
  type Block = { blockStart: number; blockEnd: number; blockLine: number }
  const spans: (Block & {
    start: number
    end: number
    kind: "prose" | "example" | "api"
    language?: string
    destination?: { label: string; start: number }
  })[] = []
  function visit(node: Node, parent?: Block, reference = false) {
    const position = node.position
    const start = position?.start.offset
    const end = position?.end.offset
    if (!position || start === undefined || end === undefined) return
    const block =
      !parent || node.type === "listItem" || node.type === "code"
        ? { blockStart: start, blockEnd: end, blockLine: position.start.line }
        : parent
    if (node.type === "code") {
      // Fence languages and titles do not appear in the editable code.
      const raw = source.slice(start, end)
      const header = /^(?:`{3,}|~{3,})[^\n]*\n/.exec(raw)
      spans.push({
        ...block,
        start: start + (header?.[0].length ?? 0),
        end,
        kind: "example",
        language: node.lang ?? undefined,
      })
      return
    }
    if (node.type === "text" || node.type === "inlineCode")
      spans.push({ ...block, start, end, kind: reference ? "api" : "prose" })
    if (
      (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") &&
      ["Reference", "APIReference", "Include"].includes(node.name ?? "")
    ) {
      reference = true
      for (const attribute of node.attributes) {
        if (attribute.type !== "mdxJsxAttribute" || typeof attribute.value !== "string") continue
        const from = attribute.position?.start.offset
        const to = attribute.position?.end.offset
        if (from === undefined || to === undefined) continue
        const quote = source.slice(from, to).search(/["']/)
        if (quote >= 0) spans.push({ ...block, start: from + quote + 1, end: to - 1, kind: "api" })
      }
    }
    const api =
      node.type === "link" && /(?:^|\/)(?:api|reference|api-reference)(?:[\/#?]|$)/i.test(node.url)
    if (api) reference = true
    if ("children" in node) for (const child of node.children) visit(child, block, reference)
    if (api) {
      // Keep destinations separate from visible labels so a link such as
      // [Options](/api/configure) can be located even in the live editor.
      const offset = node.children.at(-1)?.position?.end.offset ?? start
      const index = source.slice(offset, end).indexOf(node.url)
      const label = visibleMarkdownText({ type: "root", children: [node] }, false)
      if (index >= 0 && label)
        spans.push({
          ...block,
          start: offset + index,
          end: offset + index + node.url.length,
          kind: "api",
          destination: { label, start },
        })
    }
  }
  for (const node of tree.children) visit(node)
  return spans
}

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
      withNavigationHidden: () => "---\nnavigation: { hidden: true }\n---",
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
    withNavigationHidden() {
      const navigation = document.get("navigation")
      if (navigation === undefined || navigation === null)
        document.set("navigation", { hidden: true })
      else document.setIn(["navigation", "hidden"], true)
      return "---\n" + document.toString() + "---"
    },
    withFields(fields: Readonly<Record<string, string>>) {
      for (const [key, value] of Object.entries(fields)) document.set(key, value)
      return "---\n" + document.toString() + "---"
    },
  }
}

/** Locate editable prose in the original UTF-16 source, including its line endings. */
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
  const fences = tree.children.flatMap((block) => {
    if (block.type !== "code") return []
    const mapped = editorialFence(body, block)
    if (!mapped) return []
    return [
      {
        line: precedingLines + mapped.line,
        range: [bodyStart + mapped.start, bodyStart + mapped.end] as const,
        value: mapped.value,
        ...(mapped.math && { math: true as const }),
      },
    ]
  })
  const prose = tree.children.flatMap((block) => {
    if (block.type !== "paragraph" && block.type !== "heading" && block.type !== "blockquote")
      return []
    const mapped = editorialProse(body, block, file.endsWith(".mdx"))
    if (!mapped) return []
    const { start, end, blockStart, blockEnd, line, value, inline } = mapped
    return [
      {
        line: precedingLines + line,
        range: [bodyStart + start, bodyStart + end] as const,
        blockRange: [bodyStart + blockStart, bodyStart + blockEnd] as const,
        depth: block.type === "heading" ? block.depth : undefined,
        ...(block.type === "blockquote" && { quote: true }),
        value,
        ...(inline.some((part) => part.mark) || value.includes("\n") ? { inline } : {}),
      },
    ]
  })
  function locate<T extends { start: number; end: number; line: number }>(mapped: T | undefined) {
    if (!mapped) return []
    const { start, end, line, ...data } = mapped
    return [
      {
        ...data,
        line: precedingLines + line,
        range: [bodyStart + start, bodyStart + end] as const,
      },
    ]
  }
  const tables = file.endsWith(".mdx")
    ? []
    : tree.children.flatMap((node) =>
        node.type === "table" ? locate(editorialTable(body, node)) : [],
      )
  const images = file.endsWith(".mdx")
    ? []
    : tree.children.flatMap((node) =>
        node.type === "paragraph" ? locate(editorialImage(body, node)) : [],
      )
  return {
    prose,
    listItems,
    fences,
    ...(tables.length && { tables }),
    ...(images.length && { images }),
  }
}
