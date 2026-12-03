import { referenceFragment } from "@docs-sdk-dev/web/renderers"
import { renderToString, ssr, type JSX } from "@solidjs/web"
import type { Artifact, RenderSegment } from "@docs-sdk-dev/core"
import { rendererFor, type ContentRenderContext, type ContentRenderers } from "./renderers.js"

const raw = (html: string) => ssr(html) as unknown as JSX.Element

/** Build-time Solid rendering over the compiler's sanitized HTML and resolved element ranges. */
export function renderArtifact(
  artifact: Pick<Artifact, "html" | "renderPlan" | "renderKinds" | "derivedFrom">,
  context: ContentRenderContext,
  renderers?: ContentRenderers,
) {
  if (!artifact.renderPlan || !renderers || !Object.keys(renderers).length) return artifact.html
  const original = artifact.html
  function wrap(node: RenderSegment, children: JSX.Element) {
    return [
      raw(original.slice(node.start, node.contentStart)),
      children,
      raw(original.slice(node.contentEnd, node.end)),
    ]
  }
  // Adjacent static siblings stay one untouched slice, including their nesting, whitespace and escaping.
  function renderRange(
    segments: readonly RenderSegment[],
    start: number,
    end: number,
  ): JSX.Element[] | undefined {
    let cursor = start
    let result: JSX.Element[] | undefined
    for (const node of segments) {
      const renderer = rendererFor(renderers!, node)
      let output: JSX.Element
      if (renderer && node.island) {
        const slot = node.slot
        const visibleEnd = slot?.start ?? node.contentEnd
        const visibleNodes = slot
          ? node.children.filter((child) => child.end <= visibleEnd)
          : node.children
        const portable =
          renderRange(visibleNodes, node.contentStart, visibleEnd) ??
          raw(original.slice(node.contentStart, visibleEnd))
        const retained =
          slot &&
          (renderRange(
            node.children.filter((child) => child.start >= slot.start && child.end <= slot.end),
            slot.start,
            slot.end,
          ) ??
            raw(original.slice(slot.start, slot.end)))
        const children = [portable, retained]
        output = renderer({
          node,
          context,
          children,
          renderDefault: () => wrap(node, children),
          renderIslandFallback: (render) => wrap(node, [render(portable), retained]),
        })
      } else {
        const nested = renderRange(node.children, node.contentStart, node.contentEnd)
        if (!renderer && !nested) continue
        const children = nested ?? raw(original.slice(node.contentStart, node.contentEnd))
        const renderDefault = () => wrap(node, children)
        output = renderer ? renderer({ node, context, children, renderDefault }) : renderDefault()
      }
      result ??= []
      result.push(raw(original.slice(cursor, node.start)), output)
      cursor = node.end
    }
    if (result) result.push(raw(original.slice(cursor, end)))
    return result
  }
  const fragment = referenceFragment(artifact, context)
  const reference = fragment && rendererFor(renderers, fragment)
  if (
    !reference &&
    artifact.renderKinds &&
    !artifact.renderKinds.some((kind) => {
      const entry = renderers[kind]
      return (
        typeof entry === "function" ||
        (!!entry && (!!entry.default || Object.values(entry.variants ?? {}).some(Boolean)))
      )
    })
  )
    return original
  return renderToString(
    () => {
      const children = renderRange(artifact.renderPlan!, 0, original.length) ?? raw(original)
      return fragment && reference
        ? reference({ node: fragment, context, children, renderDefault: () => children })
        : children
    },
    { noScripts: true },
  )
}
