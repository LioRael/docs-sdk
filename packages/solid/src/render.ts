import { createComponent, type Component } from "solid-js"
import { createPlaygroundStore } from "@docs-sdk-dev/web/playground"
import type { ContextController } from "@docs-sdk-dev/core/context"
import { renderIslandPreview, type IslandPreview } from "@docs-sdk-dev/web/island-preview"
import { referenceFragment } from "@docs-sdk-dev/web/renderers"
import { renderToString, ssr, type JSX } from "@solidjs/web"
import type { Artifact, ExampleModule, RenderSegment } from "@docs-sdk-dev/core"
import { rendererFor, type ContentRenderContext, type ContentRenderers } from "./renderers.js"

export { ExamplePreviewFrame } from "./example-preview-frame.js"
export { DocumentSectionFrame } from "./document-section.js"

const raw = (html: string) => ssr(html) as unknown as JSX.Element

/** Build-time Solid rendering over the compiler's sanitized HTML and resolved element ranges. */
export function renderArtifact(
  artifact: Pick<Artifact, "html" | "renderPlan" | "renderKinds" | "derivedFrom">,
  context: ContentRenderContext,
  renderers: ContentRenderers = {},
  previews?: Readonly<Record<string, IslandPreview>>,
) {
  if (!artifact.renderPlan || (!Object.keys(renderers).length && !previews)) return artifact.html
  const original = artifact.html
  function wrap(node: RenderSegment, children: JSX.Element) {
    return [
      raw(original.slice(node.start, node.contentStart)),
      children,
      raw(original.slice(node.contentEnd, node.end)),
    ]
  }
  function renderPreview(node: RenderSegment) {
    if (!previews || !node.island) return
    const shell = original.slice(node.start, node.contentStart)
    if (shell.includes(" data-docs-bindings=")) return
    const name = / data-docs-component="([^"]+)"/.exec(shell)?.[1]
    if (!name || !Object.hasOwn(previews, name)) return
    // Portable prose may own anchors or nested islands. Keep that semantic markup intact.
    const text = original.slice(node.contentStart, node.slot?.start ?? node.contentEnd)
    if (/\s(?:id|data-docs-island|data-docs-example)(?:[\s=>])/.test(text)) return
    const snapshot = renderIslandPreview(previews[name]!, JSON.stringify(node.props ?? {}))
    if (!snapshot || snapshot instanceof Promise) return
    const tag = node.tag === "span" ? "span" : "div"
    const attributes = Object.entries(snapshot.attributes)
      .map(
        ([key, value]) =>
          " " +
          key +
          '="' +
          value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;") +
          '"',
      )
      .join("")
    return raw("<" + tag + attributes + ">" + snapshot.html + "</" + tag + ">")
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
      const renderer = rendererFor(renderers, node)
      const preview = renderPreview(node)
      let output: JSX.Element
      if ((renderer || preview) && node.island) {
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
        const children = [preview ?? portable, retained]
        const renderDefault = () => wrap(node, children)
        output = renderer
          ? renderer({
              node,
              context,
              children,
              renderDefault,
              renderIslandFallback: (render) => wrap(node, [render(portable), retained]),
            })
          : renderDefault()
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
    !previews &&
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

/** Render a static example from a host-provided module registry. */
export function renderExamplePreview(
  example: ExampleModule,
  modules: Readonly<Record<string, Readonly<Record<string, unknown>>>>,
  options: {
    context?: ContextController
    renderReact?(component: unknown, props: Record<string, unknown>): string
  } = {},
) {
  if (example.resource || example.serverPreview === false) return
  if (example.framework && example.framework !== "react") return
  const file = example.controls?.source ?? example.source
  const symbol = example.controls?.export ?? example.export ?? "default"
  const module = Object.hasOwn(modules, file) ? modules[file] : undefined
  const component = module && Object.hasOwn(module, symbol) ? module[symbol] : undefined
  if (typeof component !== "function") return

  const values = createPlaygroundStore(() => example.controls).serverSnapshot()
  const props = { ...example.controls?.fixed, ...values }
  const preview = renderIslandPreview({
    adapter: example.id,
    revision: "1",
    render: () =>
      example.framework === "react"
        ? options.renderReact?.(component, {
            ...JSON.parse(JSON.stringify(props)),
            docsContext: options.context,
          })
        : renderToString(
            () =>
              createComponent(component as Component<Record<string, unknown>>, {
                ...props,
                docsContext: options.context,
              }),
            { noScripts: true },
          ),
  })
  return preview && "html" in preview ? preview.html : undefined
}
