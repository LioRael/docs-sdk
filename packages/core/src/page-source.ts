import {
  editorialFence,
  editorialImage,
  editorialTable,
  editorialProse,
  literalListLabels,
} from "./markdown-editorial.js"
import { isMap, isScalar, LineCounter, parseDocument } from "yaml"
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

// An authoring host can splice these individual values without serializing the
// document again. Leave anchors, aliases, block text and exotic keys to source.
type FieldSlot =
  | {
      kind: "replace"
      start: number
      end: number
      value: string | number | boolean
      remove?: readonly [number, number]
      mapping?: { flow: boolean; size: number; header: readonly [number, number] }
    }
  | { kind: "insert"; at: number; indent: string; flow: boolean; separator: string }
  | { kind: "group"; at: number; indent: string }

function fieldSlots(
  document: ReturnType<typeof parseDocument> | undefined,
  yaml: string,
  offset: number,
  close: number,
) {
  const root = document?.contents
  const first = isMap(root) && root.range ? root.range[0] : 0
  const rootIndent = yaml.slice(yaml.lastIndexOf("\n", first - 1) + 1, first)
  function slot(key: string, parent?: string): FieldSlot | undefined {
    if (root && (!isMap(root) || root.flow || root.tag || root.anchor || !/^ *$/.test(rootIndent)))
      return
    const group: unknown = parent ? document?.get(parent, true) : root
    if (group === undefined || group === null)
      return parent
        ? { kind: "group", at: close, indent: rootIndent }
        : { kind: "insert", at: close, indent: rootIndent, flow: false, separator: "" }
    if (!isMap(group) || !group.range || group.anchor || group.tag) return
    const pair = group.items.find((item) => isScalar(item.key) && item.key.value === key)
    if (!pair) {
      if (group.flow) {
        const at = group.range[0] + 1
        if (yaml[at - 1] !== "{") return
        const space = yaml[at] === " " ? 1 : 0
        return {
          kind: "insert",
          at: offset + at + space,
          indent: "",
          flow: true,
          separator: group.items.length ? ", " : space ? " " : "",
        }
      }
      if (!parent)
        return { kind: "insert", at: close, indent: rootIndent, flow: false, separator: "" }
      const at = group.range[0]
      const start = yaml.lastIndexOf("\n", at - 1) + 1
      const indent = yaml.slice(start, at)
      if (!/^ +$/.test(indent)) return
      return { kind: "insert", at: offset + start, indent, flow: false, separator: "" }
    }
    const node = pair.value
    if (
      !isScalar(node) ||
      !node.range ||
      node.anchor ||
      node.tag ||
      !isScalar(pair.key) ||
      !pair.key.range
    )
      return
    const [start, end] = node.range
    const value = node.value
    if (
      (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") ||
      /[\r\n]/.test(yaml.slice(start, end))
    )
      return
    const line = yaml.lastIndexOf("\n", pair.key.range[0] - 1) + 1
    const next = yaml.indexOf("\n", end)
    const simple =
      !group.flow &&
      next >= 0 &&
      /^ *$/.test(yaml.slice(line, pair.key.range[0])) &&
      !/[\r\n]/.test(yaml.slice(pair.key.range[0], start)) &&
      !yaml.slice(end, next).trim()
    // Clearing the final setting also clears its parent key. Keep comments
    // and non-literal mappings in source instead of guessing at their extent.
    const field: FieldSlot = { kind: "replace", start: offset + start, end: offset + end, value }
    if (!parent) {
      if (simple) field.remove = [offset + line, offset + next + 1]
      return field
    }
    if (!isMap(root)) return field
    const outer = root.items.find((item) => isScalar(item.key) && item.key.value === parent)
    if (!outer || !isScalar(outer.key) || !outer.key.range) return field
    const [keyStart, keyEnd] = outer.key.range
    const header = yaml.lastIndexOf("\n", keyStart - 1) + 1
    const newline = yaml.indexOf("\n", keyEnd)
    const flow = !!group.flow
    const inline =
      flow &&
      group.range[1] <= newline &&
      /[{,]\s*$/.test(yaml.slice(group.range[0], pair.key.range[0])) &&
      /^\s*[,}]/.test(yaml.slice(end, group.range[1]))
    if (
      (simple || inline) &&
      /^ *$/.test(yaml.slice(header, keyStart)) &&
      /^\s*:\s*$/.test(yaml.slice(keyEnd, flow ? group.range[0] : newline)) &&
      (!flow || !yaml.slice(group.range[1], newline).trim())
    ) {
      field.remove = inline
        ? [offset + pair.key.range[0], offset + end]
        : [offset + line, offset + next + 1]
      field.mapping = {
        flow,
        size: group.items.length,
        header: [offset + header, offset + newline + 1],
      }
    }
    return field
  }
  return {
    title: slot("title"),
    description: slot("description"),
    order: slot("order"),
    hidden: slot("hidden", "navigation"),
    sidebar: slot("sidebar", "presentation"),
    toc: slot("toc", "presentation"),
    outlineActions: slot("outlineActions", "presentation"),
  }
}

export function inspectPageFrontmatter(lines: string[], source: string) {
  if (lines[0]?.trim() !== "---")
    return {
      values: {} as Record<string, unknown>,
      fieldSlots: () => fieldSlots(undefined, "", 0, 0),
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
    fieldSlots: () =>
      fieldSlots(document, yaml, lines[0]!.length + 1, lines.slice(0, end).join("\n").length + 1),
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
