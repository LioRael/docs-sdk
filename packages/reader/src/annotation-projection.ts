import {
  extensionAttributes,
  type JsonValue,
  type Inline,
  type InlineAnnotation,
  type LiteralBlock,
} from "./content-schema.js"
import type { AnnotationProjection, BlockOrigin } from "./composition.js"
import { DocsError, type ProjectionLoss } from "./model.js"

/** Build-local render hint. The portable mark still carries its complete semantic fallback. */
export const annotationRenderer = Symbol("docs.annotation.renderer")
export type RenderedMark = { [annotationRenderer]?: { type: string; props: JsonValue } }

export function projectAnnotation(
  node: InlineAnnotation,
  projection: AnnotationProjection | undefined,
  source: string,
  losses: ProjectionLoss[],
  origin?: BlockOrigin,
) {
  const declined = projection?.allowsSource && (!origin || !projection.allowsSource(origin))
  if (projection && !declined) {
    const props = extensionAttributes(node, projection.schema, source)
    const mark = projection.project(props)
    return projection.renderer
      ? { ...mark, [annotationRenderer]: { type: projection.renderer, props } }
      : mark
  }
  const reason = declined ? "Source policy declined" : "No projection for"
  for (const target of ["web", "markdown"] as const)
    losses.push({
      target,
      source,
      kind: "custom-mark",
      severity: "warning",
      message: `${reason} annotation ${node.name}. Kept its annotated content.`,
    })
}

export function checkInlineLink(type: string, insideLink: boolean, source: string) {
  if (insideLink && type === "link")
    throw new DocsError("DOCS_CONTENT_MARK", "A projected link cannot contain another link.", {
      source,
    })
}

/** Resolve the selected owner's annotations before copying content to a new placement. */
export function materializeAnnotations(
  block: LiteralBlock,
  annotations: ReadonlyMap<string, AnnotationProjection>,
  origin: BlockOrigin,
) {
  const source =
    origin.kind === "entity" ? (origin.provenance[0]?.source ?? origin.entity) : origin.placement
  const losses: ProjectionLoss[] = []
  function inlines(nodes: readonly Inline[], insideLink = false): Inline[] {
    return nodes.flatMap((node): Inline[] => {
      if (!("children" in node)) return [node]
      const wrapper =
        node.type === "annotation"
          ? projectAnnotation(node, annotations.get(node.name), source, losses, origin)
          : node
      if (!wrapper) return inlines(node.children, insideLink)
      checkInlineLink(wrapper.type, insideLink, source)
      return [
        { ...wrapper, children: inlines(node.children, insideLink || wrapper.type === "link") },
      ]
    })
  }
  function rewrite<T extends LiteralBlock>(value: T): T {
    if (value.type === "heading" || value.type === "paragraph")
      return { ...value, children: inlines(value.children) }
    if (value.type === "blockquote") return { ...value, blocks: value.blocks.map(rewrite) }
    if (value.type === "list")
      return {
        ...value,
        items: value.items.map((item) => ({ ...item, blocks: item.blocks.map(rewrite) })),
      }
    if (value.type === "table")
      return { ...value, rows: value.rows.map((row) => row.map((cell) => inlines(cell))) }
    return value
  }
  const resolved = rewrite(block)
  return losses.length ? { ...resolved, losses: [...(resolved.losses ?? []), ...losses] } : resolved
}
