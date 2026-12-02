import { renderToString, ssr, type JSX } from "@solidjs/web"
import type { Artifact, RenderSegment } from "@docs-sdk-dev/core"
import { rendererFor, type ContentRenderContext, type ContentRenderers } from "./renderers.js"

const raw = (html: string) => ssr(html) as unknown as JSX.Element

/** Build-time Solid rendering over the compiler's sanitized HTML and resolved element ranges. */
export function renderArtifact(artifact: Pick<Artifact, "html" | "renderPlan">, context: ContentRenderContext, renderers?: ContentRenderers) {
  if (!artifact.renderPlan || !renderers || !Object.keys(renderers).length) return artifact.html
  const original = artifact.html
  // Adjacent static siblings stay one untouched slice, including their nesting, whitespace and escaping.
  function renderRange(segments: readonly RenderSegment[], start: number, end: number): JSX.Element[] | undefined {
    let cursor = start
    let result: JSX.Element[] | undefined
    for (const node of segments) {
      const renderer = rendererFor(renderers!, node)
      const nested = renderRange(node.children, node.contentStart, node.contentEnd)
      if (!renderer && !nested) continue
      result ??= []
      result.push(raw(original.slice(cursor, node.start)))
      const children = nested ?? raw(original.slice(node.contentStart, node.contentEnd))
      const renderDefault = () => [raw(original.slice(node.start, node.contentStart)), children, raw(original.slice(node.contentEnd, node.end))]
      result.push(renderer ? renderer({ node, context, children, renderDefault }) : renderDefault())
      cursor = node.end
    }
    if (result) result.push(raw(original.slice(cursor, end)))
    return result
  }
  return renderToString(() => renderRange(artifact.renderPlan!, 0, original.length) ?? raw(original), { noScripts: true })
}
