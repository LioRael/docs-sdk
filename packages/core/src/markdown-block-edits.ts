import { markdownParser } from "./markdown-parser.js"
import { DocsError } from "./model.js"

const parser = markdownParser()
type Node = ReturnType<typeof parser.parse>["children"][number]

export function nodeRange(node: MarkdownBlockNode) {
  return { start: node.position!.start.offset!, end: node.position!.end.offset! }
}

type MarkdownBlockNode = Node | Extract<Node, { type: "list" }>["children"][number]

function nestedBlocks(node: MarkdownBlockNode): readonly MarkdownBlockNode[] {
  return node.type === "list" || node.type === "listItem" || node.type === "blockquote"
    ? node.children
    : []
}

/** Child indices start at the document root. A list item occupies one level between its list and its blocks. */
export function inspectMarkdownBlocks(source: string) {
  const result: { path: number[]; type: Node["type"]; start: number; end: number }[] = []
  function visit(nodes: readonly MarkdownBlockNode[], prefix: number[]) {
    nodes.forEach((node, index) => {
      const path = [...prefix, index]
      if (node.type !== "listItem") result.push({ path, type: node.type, ...nodeRange(node) })
      const children = nestedBlocks(node)
      if (children.length) visit(children, path)
    })
  }
  visit(parser.parse(source).children, [])
  return result
}

export interface MarkdownBlockEdit {
  type: "markdown.block"
  start: number
  expected: string
  replacement: string
  /** From inspectMarkdownBlocks. Omit to address a top-level block by its start offset. */
  path?: readonly number[]
}

export function editMarkdownBlock(source: string, edit: MarkdownBlockEdit) {
  return reviewMarkdownBlock(source, edit).candidate
}

function selectedBlockRange(children: readonly MarkdownBlockNode[], path: readonly number[]) {
  const invalid = (message: string): never => {
    throw new DocsError("DOCS_EDIT_INVALID", message)
  }
  if (!path.length || !path.every((index) => Number.isSafeInteger(index) && index >= 0))
    return invalid("Invalid Markdown block path.")
  let nodes: readonly MarkdownBlockNode[] = children
  let selected: MarkdownBlockNode | undefined
  for (const index of path) {
    selected = nodes[index]
    if (!selected) return invalid("The selected Markdown block is missing.")
    nodes = nestedBlocks(selected)
  }
  if (!selected || selected.type === "listItem")
    return invalid("Select a Markdown block within the item.")
  return nodeRange(selected)
}

/** Locate the authored Markdown block at a path from inspectMarkdownBlocks. */
export function locateMarkdownBlock(source: string, path: readonly number[]) {
  return selectedBlockRange(parser.parse(source).children, path)
}

/** Review a positional replacement against one pinned source, returning the exact original slice and candidate. */
export function reviewMarkdownBlock(
  source: string,
  edit: MarkdownBlockEdit | { path: readonly number[]; replacement: string },
) {
  const before = parser.parse(source)
  const path =
    "start" in edit
      ? (edit.path ?? [before.children.findIndex((node) => nodeRange(node).start === edit.start)])
      : edit.path
  const invalid = (message: string): never => {
    throw new DocsError("DOCS_EDIT_INVALID", message)
  }
  const { start, end } = selectedBlockRange(before.children, path)
  const expected = source.slice(start, end)
  if ("expected" in edit && (start !== edit.start || expected !== edit.expected))
    return invalid("The selected Markdown block differs from the reviewed source.")
  const next = source.slice(0, start) + edit.replacement + source.slice(end)
  const delta = edit.replacement.length - expected.length
  let original: readonly MarkdownBlockNode[] = before.children
  let candidate: readonly MarkdownBlockNode[] = parser.parse(next).children
  for (const [depth, index] of path.entries()) {
    if (
      original.length !== candidate.length ||
      original.some((node, i) => {
        const after = candidate[i]!
        const a = nodeRange(node),
          b = nodeRange(after)
        return (
          b.start !== a.start + (i > index ? delta : 0) ||
          b.end !== a.end + (i >= index ? delta : 0) ||
          ((i !== index || depth + 1 < path.length) && node.type !== after.type)
        )
      })
    )
      return invalid(
        "The replacement must occupy one block and preserve adjacent block boundaries.",
      )
    original = nestedBlocks(original[index]!)
    candidate = nestedBlocks(candidate[index]!)
  }
  return { before: expected, candidate: next }
}
