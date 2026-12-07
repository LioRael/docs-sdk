import { parseFragment, serialize, type DefaultTreeAdapterTypes as HTML } from "parse5"
import type { Artifact, Document, RenderSegment } from "@docs-sdk-dev/core"
import { documentAnchorId, anchorHref, fragmentAnchor } from "./anchor-navigation.js"
import {
  documentRendererProfile,
  referenceFragment,
  rendererFor,
  themeRenderers,
  type ContentRenderContext,
  type ContentRenderers,
  type ThemeContent,
} from "./renderers.js"

export interface SurfaceMarkup<Node> {
  element(node: HTML.Element, children: () => Node): Node
  text(value: string): Node
  group(children: Node[]): Node
  template(node: HTML.Template, html: string): Node
}

function renderArtifact<Node>(
  artifact: Artifact | undefined,
  markup: HTML.DocumentFragment,
  context: ContentRenderContext,
  renderers: ContentRenderers<Node>,
  native: SurfaceMarkup<Node>,
  ids: ReadonlyMap<string, string>,
): Node {
  const plan = new Map<number, RenderSegment>()
  function index(segments: readonly RenderSegment[]) {
    for (const segment of segments) {
      plan.set(segment.start, segment)
      index(segment.children)
    }
  }
  index(artifact?.renderPlan ?? [])
  function renderNodes(nodes: readonly HTML.ChildNode[]) {
    return native.group(nodes.map(render))
  }
  function render(node: HTML.ChildNode): Node {
    if ("value" in node) return native.text(node.value)
    if (!("tagName" in node)) return native.group([])
    if ("content" in node) return native.template(node, serialize(node.content))
    const offset = node.sourceCodeLocation?.startOffset
    const segment = offset === undefined ? undefined : plan.get(offset)
    const renderer = segment && rendererFor(renderers, segment)
    if (!renderer || !segment) return native.element(node, () => renderNodes(node.childNodes))

    const slot = segment.island
      ? node.childNodes.find(
          (child) =>
            "attrs" in child && child.attrs.some(({ name }) => name === "data-docs-children"),
        )
      : undefined
    const portable = renderNodes(node.childNodes.filter((child) => child !== slot))
    const withSlot = (visible: Node) => (slot ? native.group([visible, render(slot)]) : visible)
    const children = withSlot(portable)
    const fragment = segment.href && fragmentAnchor(segment.href)
    const href = fragment && ids.get(fragment)
    return renderer({
      node: {
        ...segment,
        ...(segment.anchor && { anchor: ids.get(segment.anchor) ?? segment.anchor }),
        ...(href && { href: anchorHref(href) }),
      },
      context,
      children,
      renderDefault: () => native.element(node, () => children),
      ...(segment.island && {
        renderIslandFallback: (replacement) =>
          native.element(node, () => withSlot(replacement(portable))),
      }),
    })
  }

  const children = renderNodes(markup.childNodes)
  const fragment = artifact && referenceFragment(artifact, context)
  const reference = fragment && rendererFor(renderers, fragment)
  return fragment && reference
    ? reference({ node: fragment, context, children, renderDefault: () => children })
    : children
}

const idReferences = new Set([
  "aria-activedescendant",
  "aria-controls",
  "aria-describedby",
  "aria-details",
  "aria-errormessage",
  "aria-flowto",
  "aria-labelledby",
  "aria-owns",
  "for",
  "form",
  "headers",
  "list",
  "popovertarget",
])

function hasRenderer<Node>(
  renderers: ContentRenderers<Node>,
  segments: readonly RenderSegment[],
): boolean {
  return segments.some(
    (segment) => !!rendererFor(renderers, segment) || hasRenderer(renderers, segment.children),
  )
}

export function surfaceContent(
  document: Document,
  section: string | undefined,
  prefix: string | undefined,
  renderPlan: boolean,
) {
  const selected = document.sections.filter((item) => section === undefined || item.id === section)
  const parsed = selected.map((item) => ({
    id: documentAnchorId(item.id, prefix),
    section: item.id,
    title: item.title,
    artifacts: renderPlan
      ? item.artifacts.map((artifact) => ({
          artifact,
          markup: parseFragment(artifact.html, { sourceCodeLocationInfo: !!artifact.renderPlan }),
        }))
      : [
          {
            artifact: undefined,
            markup: parseFragment(item.artifacts.map(({ html }) => html).join("\n")),
          },
        ],
  }))
  const ids = new Map(selected.map(({ id }) => [id, documentAnchorId(id, prefix)]))
  function visit(node: HTML.Node, transform: (element: HTML.Element) => void) {
    if ("attrs" in node) transform(node)
    if ("content" in node) visit((node as HTML.Template).content, transform)
    if ("childNodes" in node) for (const child of node.childNodes) visit(child, transform)
  }
  for (const { artifacts } of parsed)
    for (const { markup } of artifacts)
      visit(markup, (element) => {
        const id = element.attrs.find(({ name }) => name === "id")
        if (id) {
          const scoped = documentAnchorId(id.value, prefix)
          ids.set(id.value, scoped)
          id.value = scoped
        }
      })
  return parsed.map(({ artifacts, ...item }) => {
    for (const { markup } of artifacts)
      visit(markup, (element) => {
        for (const attr of element.attrs) {
          if (attr.name === "href") {
            const fragment = fragmentAnchor(attr.value)
            const target = fragment && ids.get(fragment)
            if (target) attr.value = anchorHref(target)
          } else if (idReferences.has(attr.name)) {
            attr.value = attr.value
              .split(/\s+/u)
              .map((id) => ids.get(id) ?? id)
              .join(" ")
          }
        }
      })
    return {
      ...item,
      html: artifacts.map(({ markup }) => serialize(markup)).join("\n"),
      ...(renderPlan && {
        render<Node>(
          theme: ThemeContent<Node>,
          native: SurfaceMarkup<Node>,
          options: Pick<ContentRenderContext, "locale" | "labels" | "surface">,
        ) {
          const profile = documentRendererProfile(document)
          const renderers = themeRenderers(theme, profile)
          const context = {
            ...options,
            profile,
            document,
            section: { id: item.section, title: item.title },
          }
          if (
            !renderers ||
            !artifacts.some(({ artifact }) => {
              if (!artifact) return false
              const fragment = referenceFragment(artifact, {
                ...context,
                source: artifact.provenance?.[0],
              })
              return (
                (fragment && rendererFor(renderers, fragment)) ||
                hasRenderer(renderers, artifact.renderPlan ?? [])
              )
            })
          )
            return
          return {
            body: native.group(
              artifacts.flatMap(({ artifact, markup }, index) => {
                const body = renderArtifact(
                  artifact,
                  markup,
                  {
                    ...context,
                    source: artifact?.provenance?.[0],
                  },
                  renderers,
                  native,
                  ids,
                )
                return index ? [native.text("\n"), body] : [body]
              }),
            ),
          }
        },
      }),
    }
  })
}
