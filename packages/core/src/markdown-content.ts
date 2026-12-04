import { componentPhrasingNode, componentTreeNode } from "./markdown-renderer.js"
import { markdownAccessSegments } from "./access-content.js"
import { DocsError, type ProjectionLoss } from "./model.js"
import type {
  LiteralBlock,
  Inline,
  ListBlock,
  AnnotationProjection,
  BlockOrigin,
} from "./content.js"
import {
  type Node,
  isBreakTag,
  templateTablePrinter,
  blockPrinter,
  parser,
  type ComponentNode,
} from "./markdown-renderer.js"
import {
  projectAnnotation,
  checkInlineLink,
  type RenderedMark,
  annotationRenderer,
} from "./annotation-projection.js"
import { type MediaBlock, isMediaBlock } from "./content-schema.js"
import type { ProjectedOutline } from "@docs-sdk-dev/reader"
import { mediaParagraph, mediaLoss, type MediaParagraph } from "./markdown-media.js"

export function rejectUnscopedAccess(text: string, source: string) {
  if (markdownAccessSegments(text, source))
    throw new DocsError(
      "DOCS_ACCESS_UNSUPPORTED",
      "Compile restricted Markdown as a document or fragment with access rules.",
      { source },
    )
}

export function rejectUnscopedBlockAccess(block: LiteralBlock, source: string) {
  if ("access" in block && block.access !== undefined)
    throw new DocsError(
      "DOCS_ACCESS_UNSUPPORTED",
      "Compile restricted blocks as part of an access-aware document.",
      { source },
    )
}

export function portableBlock(node: Node, fallback: () => string): LiteralBlock {
  return structuredBlock(node) ?? { type: "markdown", value: fallback() }
}

function structuredBlock(
  node: Node,
): Exclude<LiteralBlock, { type: "markdown" | "media" }> | undefined {
  if (node.type === "html" && isBreakTag(node.value))
    return { type: "paragraph", children: [{ type: "hardBreak" }] }
  if (node.type === "blockquote") {
    const blocks = node.children.map(structuredBlock)
    if (blocks.every((block) => block !== undefined)) return { type: "blockquote", blocks }
    return
  }
  if (node.type === "paragraph" || node.type === "heading") {
    const children = portableInlines(node.children)
    if (children)
      return node.type === "heading"
        ? { type: "heading", depth: node.depth, children }
        : { type: "paragraph", children }
  }
  if (
    node.type === "code" &&
    (!node.lang || /^\S+$/u.test(node.lang)) &&
    (!node.meta || !/[\r\n]/.test(node.meta))
  )
    return {
      type: "codeBlock",
      value: node.value,
      ...(node.lang && { language: node.lang }),
      ...(node.meta && { meta: node.meta }),
    }
  if (node.type === "list") {
    const list = portableList(node)
    if (list) return list
  }
  if (node.type === "table" && node.align?.length) {
    const rows: Inline[][][] = []
    for (const row of node.children) {
      const cells = row.children.map((cell) => portableInlines(cell.children))
      if (cells.length !== node.align.length || !cells.every((cell) => cell !== undefined)) break
      rows.push(cells)
    }
    if (rows.length === node.children.length) return { type: "table", align: node.align, rows }
  }
}

export type MarkdownInline = Extract<Node, { type: "paragraph" }>["children"][number]
function portableInlines(nodes: MarkdownInline[]): Inline[] | undefined {
  const result: Inline[] = []
  for (const node of nodes) {
    if (node.type === "break" || (node.type === "html" && isBreakTag(node.value)))
      result.push({ type: "hardBreak" })
    else if (node.type === "text" || node.type === "inlineCode")
      result.push({ type: node.type === "text" ? "text" : "code", value: node.value })
    else if (node.type === "image")
      result.push({
        type: "image",
        url: node.url,
        alt: node.alt ?? "",
        ...(node.title != null && { title: node.title }),
      })
    else if (
      node.type === "strong" ||
      node.type === "emphasis" ||
      node.type === "delete" ||
      node.type === "link"
    ) {
      const children = portableInlines(node.children)
      if (!children) return
      result.push(
        node.type === "link"
          ? {
              type: "link",
              url: node.url,
              ...(node.title != null && { title: node.title }),
              children,
            }
          : { type: node.type === "delete" ? "strikethrough" : node.type, children },
      )
    } else return
  }
  return result
}

function portableList(node: Extract<Node, { type: "list" }>): ListBlock | undefined {
  const items: ListBlock["items"] = []
  for (const item of node.children) {
    const blocks = item.children.map(structuredBlock)
    if (!blocks.every((block) => block !== undefined)) return
    items.push({
      blocks,
      ...(item.checked != null && { checked: item.checked }),
      ...(item.spread && { spread: true }),
    })
  }
  return {
    type: "list",
    ordered: !!node.ordered,
    ...(node.start != null && node.start !== 1 && { start: node.start }),
    ...(node.spread && { spread: true }),
    items,
  }
}

export function contentNodes(
  annotations: ReadonlyMap<string, AnnotationProjection> | undefined,
  source: string,
  losses: ProjectionLoss[],
  origin?: BlockOrigin,
) {
  let renderMarks = 0
  function inlines(nodes: Inline[], insideLink = false): MarkdownInline[] {
    return nodes.flatMap((node): MarkdownInline[] => {
      if (node.type === "hardBreak") return [{ type: "html", value: "<br>" }]
      if ("value" in node)
        return [{ type: node.type === "text" ? "text" : "inlineCode", value: node.value }]
      if (node.type === "image") return [{ ...node }]
      const wrapper =
        node.type === "annotation"
          ? projectAnnotation(node, annotations?.get(node.name), source, losses, origin)
          : node
      if (!wrapper) return inlines(node.children, insideLink)
      checkInlineLink(wrapper.type, insideLink, source)
      const children = inlines(node.children, insideLink || wrapper.type === "link")
      const hint = (wrapper as RenderedMark)[annotationRenderer]
      const mark: MarkdownInline =
        wrapper.type === "link"
          ? { ...wrapper, children }
          : { type: wrapper.type === "strikethrough" ? "delete" : wrapper.type, children }
      if (!hint) return [mark]
      renderMarks++
      return [
        componentPhrasingNode({
          type: "docsComponent",
          name: hint.type,
          contentType: hint.type,
          props: JSON.stringify(hint.props),
          island: false,
          inline: true,
          content: [],
          children: [mark],
        }),
      ]
    })
  }
  const toList = (list: ListBlock): Extract<Node, { type: "list" }> => ({
    type: "list",
    ordered: list.ordered,
    start: list.start ?? (list.ordered ? 1 : null),
    spread: list.spread ?? false,
    children: list.items.map((item) => ({
      type: "listItem",
      checked: item.checked ?? null,
      spread: item.spread ?? false,
      children: item.blocks.map(toNode),
    })),
  })
  type Structured = Exclude<LiteralBlock, { type: "markdown" | "media" }>
  type StructuredNode = Extract<
    Node,
    { type: "blockquote" | "list" | "code" | "table" | "heading" | "paragraph" }
  >
  let outlineMarks = 0
  function toNode(block: Structured): StructuredNode {
    const node = structuredNode(block)
    if (block.outline) {
      outlineMarks++
      Object.assign((node.data ??= {}), { docsOutline: block.outline })
    }
    return node
  }
  function structuredNode(block: Structured): StructuredNode {
    rejectUnscopedBlockAccess(block, source)
    if (block.type === "blockquote")
      return { type: "blockquote", children: block.blocks.map(toNode) }
    if (block.type === "codeBlock")
      return {
        type: "code",
        value: block.value,
        lang: block.language ?? null,
        meta: block.meta ?? null,
      }
    if (block.type === "list") return toList(block)
    if (block.type === "table")
      return {
        type: "table",
        align: block.align,
        children: block.rows.map((row, index) => {
          const outline = block.rowOutlines?.[index]
          if (outline) outlineMarks++
          const result: Extract<StructuredNode, { type: "table" }>["children"][number] = {
            type: "tableRow",
            children: row.map((cell) => ({ type: "tableCell", children: inlines(cell) })),
          }
          if (outline) Object.assign((result.data ??= {}), { docsOutline: outline })
          return result
        }),
      }
    return { ...block, children: inlines(block.children) }
  }
  return { toNode, renderMarkCount: () => renderMarks, outlineMarkCount: () => outlineMarks }
}

export function contentBlockTree(
  blocks: readonly LiteralBlock[],
  annotations: ReadonlyMap<string, AnnotationProjection> | undefined,
  source: string,
  losses: ProjectionLoss[],
  origin?: BlockOrigin,
  options?: {
    section?: string
    headingLevel?: number
    footnoteScope?: string
    renderPlan?: boolean
    templateTable?: boolean
    renderGroups?: readonly import("@docs-sdk-dev/reader/composition").ContentRenderGroup[]
  },
) {
  const { toNode, renderMarkCount, outlineMarkCount } = contentNodes(
    annotations,
    source,
    losses,
    origin,
  )
  // A single native table already has a complete syntax tree. No cross-block Markdown can affect it.
  const only = blocks.length === 1 && blocks[0]
  if (
    only &&
    only.type === "table" &&
    !only.outline &&
    !only.rowOutlines &&
    !options?.renderGroups?.length
  ) {
    const tree = { type: "root" as const, children: [toNode(only)] }
    const table = (options?.templateTable ? templateTablePrinter : blockPrinter)
      .stringify(tree)
      .trimEnd()
    return { markdown: table, tree: tree as ReturnType<typeof parser.parse> }
  }
  const markedParts = new Map<number, ReturnType<typeof toNode>>()
  const mediaParts = new Map<number, MediaBlock>()
  const mediaOutlines = new Map<number, ProjectedOutline>()
  const outlineParts = new Map<number, ReturnType<typeof toNode>>()
  type OutlineNode = {
    type: string
    data?: object
    position?: Node["position"]
    children?: readonly OutlineNode[]
  }
  function copyOutlinePositions(
    authored: OutlineNode,
    parsed: OutlineNode | undefined,
    replace: boolean,
  ) {
    const outline = (authored.data as { docsOutline?: ProjectedOutline } | undefined)?.docsOutline
    if (outline) {
      if (!parsed || authored.type !== parsed.type || !parsed.position)
        throw new DocsError(
          "DOCS_OUTLINE_INVALID",
          "Surrounding Markdown hides the contributed block.",
          { source },
        )
      if (replace) authored.position = parsed.position
      else Object.assign((parsed.data ??= {}), { docsOutline: outline })
    }
    authored.children?.forEach((child, index) =>
      copyOutlinePositions(child, parsed?.children?.[index], replace),
    )
  }
  const groups = options?.renderGroups ?? []
  const boundaries = new Map<number, number>()
  for (const group of groups) {
    boundaries.set(group.start, 0)
    boundaries.set(group.end, 0)
  }
  const parts: string[] = []
  let children: ReturnType<typeof toNode>[] = []
  function flush() {
    if (!children.length) return
    parts.push(blockPrinter.stringify({ type: "root", children }).trimEnd())
    children = []
  }
  for (const [index, block] of blocks.entries()) {
    rejectUnscopedBlockAccess(block, source)
    if (boundaries.has(index)) {
      flush()
      boundaries.set(index, parts.length)
    }
    const before = renderMarkCount()
    const beforeOutline = outlineMarkCount()
    if (block.type === "markdown") {
      if (block.outline)
        throw new DocsError(
          "DOCS_OUTLINE_INVALID",
          "Use a structured block to contribute a precise outline anchor.",
          { source },
        )
      rejectUnscopedAccess(block.value, source)
      flush()
      parts.push(block.value)
    } else if (block.type === "media") {
      if (!isMediaBlock(block))
        throw new DocsError("DOCS_CONTENT_INVALID", "Invalid media block.", { source })
      flush()
      mediaParts.set(parts.length, block)
      if (block.outline) mediaOutlines.set(parts.length, block.outline)
      parts.push(
        blockPrinter.stringify({ type: "root", children: [mediaParagraph(block)] }).trimEnd(),
      )
      losses.push(mediaLoss(block.kind, source))
    } else {
      const node = toNode(block)
      const rendered = renderMarkCount() > before
      const outlined = outlineMarkCount() > beforeOutline
      if (rendered || outlined) {
        flush()
        if (rendered) markedParts.set(parts.length, node)
        if (outlined) outlineParts.set(parts.length, node)
        const printer =
          node.type === "table" && options?.templateTable ? templateTablePrinter : blockPrinter
        parts.push(printer.stringify({ type: "root", children: [node] }).trimEnd())
      } else children.push(node)
    }
  }
  flush()
  boundaries.set(blocks.length, parts.length)
  const markdown = parts.join("\n\n")
  const tree = parser.parse(markdown)
  if (mediaParts.size || outlineParts.size || markedParts.size) {
    const roots = new Map(tree.children.map((node) => [node.position?.start.offset, node]))
    let offset = 0
    for (const [index, part] of parts.entries()) {
      const marked = markedParts.get(index)
      const outlined = outlineParts.get(index)
      if (outlined) {
        const parsed = roots.get(offset)
        if (parsed?.type !== outlined.type || parsed.position?.end.offset !== offset + part.length)
          throw new DocsError(
            "DOCS_OUTLINE_INVALID",
            "Surrounding Markdown hides the contributed block.",
            { source },
          )
        copyOutlinePositions(outlined, parsed, !!marked)
      }
      if (marked) {
        const node = roots.get(offset)
        if (node?.type !== marked.type || node.position?.end.offset !== offset + part.length)
          throw new DocsError(
            "DOCS_COMPONENT_PROJECTION",
            "Surrounding Markdown obscures an inline renderer.",
            { source },
          )
        Object.assign(node, marked)
      }
      const media = mediaParts.get(index)
      if (media) {
        const node = roots.get(offset)
        if (
          node?.type !== "paragraph" ||
          node.position?.end.offset !== offset + part.length ||
          node.children[0]?.type !== "link"
        )
          throw new DocsError(
            "DOCS_CONTENT_INVALID",
            "Surrounding Markdown prevents rendering the media block.",
            { source },
          )
        const player = node as MediaParagraph
        const outline = mediaOutlines.get(index)
        player.data = {
          docsMedia: media.kind,
          ...(outline && { docsOutline: outline }),
        } as typeof player.data
      }
      offset += part.length + 2
    }
  }
  if (groups.length) {
    let offset = 0
    const starts = parts.map((part) => {
      const start = offset
      offset += part.length + 2
      return start
    })
    starts.push(offset)
    const ranges = groups.map((group) => ({
      group,
      start: starts[boundaries.get(group.start)!]!,
      end: starts[boundaries.get(group.end)!]! - 2,
    }))
    const roots: Node[] = []
    const stack: { end: number; node: ComponentNode }[] = []
    let next = 0
    const invalid = () =>
      new DocsError(
        "DOCS_COMPONENT_PROJECTION",
        "Surrounding Markdown obscures the registered content fallback.",
        { source },
      )
    for (const node of tree.children) {
      const { start, end } = node.position!
      while (stack.length && stack.at(-1)!.end <= start.offset!) stack.pop()
      let target = stack.at(-1)?.node.children ?? roots
      while (next < ranges.length && ranges[next]!.start <= start.offset!) {
        const entry = ranges[next++]!
        if (entry.end < end.offset! || (stack.length && entry.end > stack.at(-1)!.end))
          throw invalid()
        const wrapper: ComponentNode = {
          type: "docsComponent",
          name: entry.group.type,
          contentType: entry.group.type,
          props: JSON.stringify(entry.group.props),
          inline: false,
          island: false,
          children: [],
          content: [],
          position: { start, end },
        }
        target.push(componentTreeNode(wrapper))
        target = wrapper.children
        stack.push({ end: entry.end, node: wrapper })
      }
      if (
        (stack.length && end.offset! > stack.at(-1)!.end) ||
        (next < ranges.length && ranges[next]!.start < end.offset!)
      )
        throw invalid()
      target.push(node)
      for (const entry of stack) entry.node.position!.end = end
    }
    if (next < ranges.length) throw invalid()
    tree.children = roots
  }
  return { markdown, tree }
}
