import type { ComponentRegistry } from "./components.js"
import {
  editorialFence,
  editorialImage,
  editorialTable,
  editorialProse,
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

export type EditorialBlock = {
  index: number
  kind: string
  from: number
  to: number
  runs: { text: string; path: string[]; from: number; to: number; choices?: readonly string[] }[]
  children?: EditorialBlock[]
}

/** Literal leaves for an explicit block selection. Keep non-editable roots as order barriers. */
export function documentBlocks(source: string, file: string, registry?: ComponentRegistry) {
  const lines = source.split("\n")
  const { end } = inspectPageFrontmatter(lines, file)
  const start = lines.slice(0, end).reduce((n, line) => n + line.length + 1, 0)
  const body = source.slice(start)
  // The Markdown AST does not describe Docs scope or access boundaries.
  if (/^\s*:::(?:restricted|when|scope|example)\b/m.test(body)) return []
  const tree = file.endsWith(".mdx") ? parseMdx(body) : pageMarkdownParser.parse(body)
  type Node = (typeof tree.children)[number]
  const components = new Set(["Callout", "Tabs", "Tab", "Accordions", "Accordion", "Steps", "Step"])
  function mapBlock(root: Node, index: number): EditorialBlock[] {
    const from = root.position?.start.offset
    const to = root.position?.end.offset
    if (from === undefined || to === undefined || root.position?.start.column !== 1) return []
    const kind =
      root.type === "paragraph"
        ? "paragraph"
        : root.type === "heading" && root.depth !== 1
          ? "h" + root.depth
          : root.type === "mdxJsxFlowElement"
            ? "component"
            : root.type === "list" || root.type === "table" || root.type === "blockquote"
              ? root.type
              : undefined
    if (!kind) return []
    const runs: EditorialBlock["runs"] = []
    function collect(node: Node, path: string[]): boolean {
      const left = node.position?.start.offset
      const right = node.position?.end.offset
      if (left === undefined || right === undefined || path.length > 16) return false
      const raw = body.slice(left, right)
      if (node.type === "text" || node.type === "inlineCode") {
        if (!node.value.trim()) return true
        if (node.type === "inlineCode" && path.length === 16) return false
        if (/[\x00-\x1f\x7f]/.test(raw) || (node.type === "text" && /[{}]/.test(raw))) return false
        runs.push({
          text: node.value,
          path: node.type === "inlineCode" ? [...path, "inlineCode"] : path,
          from: start + left,
          to: start + right,
        })
        return true
      }
      if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
        const name = node.name
        if (!name) return false
        const definition = registry?.get(name)
        const [owner, slot, extra] = name.split(".")
        const named =
          slot && !extra && path.at(-2) === owner && registry?.get(owner!)?.slots?.includes(slot)
        if ((!components.has(name) && !definition && !named) || definition?.exampleAssets)
          return false
        const labels = named ? ["slot", slot] : [name]
        if (labels.some((label) => label.length > 32)) return false
        for (const attribute of node.attributes) {
          if (attribute.type !== "mdxJsxAttribute" || typeof attribute.name !== "string")
            return false
          const prop = attribute.name
          const value = attribute.value
          if (typeof value === "string" && /[{}]/.test(value)) return false
          if (!definition && typeof value !== "string") return false
          if (value && typeof value === "object") {
            try {
              JSON.parse(value.value)
            } catch {
              return false
            }
          }
          // Only opt-in quoted enums enter a control.
          const spec = definition?.props?.[prop]
          if (
            !spec?.editable ||
            !spec.values ||
            typeof value !== "string" ||
            !spec.values.includes(value) ||
            !/^[A-Za-z][A-Za-z0-9]{0,31}$/.test(prop)
          )
            continue
          const stop = attribute.position?.end.offset
          if (stop === undefined || path.length + 3 > 16) return false
          const begin = stop - 1 - value.length
          if (body.slice(begin, stop - 1) !== value || !/["']/.test(body[stop - 1]!)) return false
          runs.push({
            path: [...path, name, "prop", prop],
            text: value,
            choices: spec.values,
            from: start + begin,
            to: start + stop - 1,
          })
        }
        return node.children.every((child, i) =>
          collect(child, [...path, ...labels, "part" + (i + 1)]),
        )
      }
      if (
        node.type === "list" ||
        node.type === "listItem" ||
        node.type === "blockquote" ||
        node.type === "table" ||
        node.type === "tableRow" ||
        node.type === "tableCell"
      ) {
        if (node.type === "blockquote" && /^>\s*\[!/.test(raw)) return false
        return node.children.every((child, i) =>
          collect(child, [...path, node.type, "part" + (i + 1)]),
        )
      }
      if (node.type === "paragraph" || node.type === "heading") {
        if (
          node.type === "heading" &&
          (node.depth === 1 || !/^#{2,6}[ \t]+/.test(raw) || /[ \t]+#+[ \t]*$/.test(raw))
        )
          return false
        return node.children.every((child) => collect(child, path))
      }
      if (node.type === "link" && !raw.startsWith("[")) return false
      if (
        node.type === "strong" ||
        node.type === "emphasis" ||
        node.type === "delete" ||
        node.type === "link"
      )
        return node.children.every((child) => collect(child, [...path, node.type]))
      return false
    }
    if (!collect(root, []) || !runs.length) return []
    const block: EditorialBlock = { index, kind, from: start + from, to: start + to, runs }
    if (
      root.type === "mdxJsxFlowElement" &&
      root.children.length &&
      !registry?.get(root.name ?? "")?.slots?.length
    ) {
      const children = root.children.flatMap(mapBlock)
      // A missing sibling can carry a private slot or an unsupported source gap.
      if (children.length === root.children.length) block.children = children
    }
    return [block]
  }
  return tree.children.flatMap(mapBlock)
}
