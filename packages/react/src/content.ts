import { Children, cloneElement, createElement, Fragment, isValidElement, type ReactNode } from "react"
import { parseFragment, type DefaultTreeAdapterTypes as Html } from "parse5"
import { find, html as htmlSchema, svg as svgSchema } from "property-information"
import type { Artifact, ContentScope, Document, RenderSegment } from "@docs-sdk-dev/core"
import { referenceFragment, rendererFor, type ContentRenderContext, type ContentRenderer, type ContentRenderers } from "@docs-sdk-dev/web/renderers"
import { CopyCode } from "./copy.js"
import { ProgressiveTabs } from "./progressive-tabs.js"
import { BoundCase } from "./context.js"

type RenderableArtifact = Pick<Artifact, "html" | "renderPlan" | "renderKinds" | "derivedFrom">
type Renderers = ContentRenderers<ReactNode>

const builtInTabs: ContentRenderer<ReactNode> = ({ renderDefault }) => renderDefault()

const builtInCodeBlock: ContentRenderer<ReactNode> = ({ node, children, renderDefault }) => {
  const body = renderDefault()
  if (node.value === undefined) return body
  const button = createElement(CopyCode, { text: node.value, icon: true })
  const floating = createElement("span", { className: "code-copy-float" }, button)
  if (node.tag !== "figure" || !isValidElement<{ "data-docs-code-frame"?: string }>(body))
    return createElement("div", { "data-docs-code-frame": "" }, body, floating)

  let hasCaption = false
  const framed = Children.map(children, child => {
    if (!isValidElement<{ children?: ReactNode }>(child) || child.type !== "figcaption") return child
    hasCaption = true
    return cloneElement(child, undefined, child.props.children, createElement("span", { className: "code-copy-caption" }, button))
  })
  return cloneElement(body, { "data-docs-code-frame": "" }, framed, hasCaption ? null : floating)
}

export const defaultRenderers: Renderers = {
  tabs: builtInTabs, codeGroup: builtInTabs, packageInstall: builtInTabs,
  codeBlock: builtInCodeBlock,
}

function properties(node: Html.Element) {
  const schema = node.namespaceURI === "http://www.w3.org/2000/svg" ? svgSchema : htmlSchema
  const props: Record<string, unknown> = {}
  for (const attr of node.attrs) {
    const name = attr.prefix ? attr.prefix + ":" + attr.name : attr.name
    if (/^(?:aria|data)-/.test(name)) {
      props[name] = attr.value
      continue
    }
    const { property, boolean, overloadedBoolean } = find(schema, name)
    if (property === "style" || /^on/i.test(property)) continue
    props[property] = boolean || overloadedBoolean && !attr.value ? true : attr.value
  }
  return props
}

function contentText(node: Html.ChildNode): string {
  if ("value" in node) return node.value
  return "childNodes" in node ? node.childNodes.map(contentText).join("") : ""
}

function authoredPanels(nodes: readonly Html.ChildNode[], render: (node: Html.ChildNode, key: number) => ReactNode, packageInstall: boolean) {
  const panels = nodes.flatMap((node, index) => {
    if (!("tagName" in node) || node.tagName !== "li") return []
    const first = node.childNodes.findIndex(child => "tagName" in child)
    const heading = node.childNodes[first]
    const label = heading && contentText(heading).trim()
    return [{ label, hidden: node.attrs.some(attr => attr.name === "hidden"), value: node.attrs.find(attr => attr.name === "data-docs-tab-value")?.value ??
      (packageInstall && label ? label.toLowerCase() : String(index)),
      content: node.childNodes.filter(child => child !== heading).map(render) }]
  })
  if (!panels.length || panels.some(panel => !panel.label) || new Set(panels.map(panel => panel.value)).size !== panels.length) return
  return panels as { label: string; value: string; content: ReactNode; hidden?: boolean }[]
}

export function renderArtifact(artifact: RenderableArtifact, context: ContentRenderContext, renderers: Renderers = defaultRenderers): ReactNode | undefined {
  const fragment = referenceFragment(artifact, context)
  const reference = fragment && rendererFor(renderers, fragment)
  if (!reference && !artifact.html.includes("data-docs-bound-") && (!artifact.renderPlan || artifact.renderKinds?.every(kind => !renderers[kind]))) return undefined
  const plan = new Map<number, RenderSegment>()
  function index(segments: readonly RenderSegment[]) {
    for (const segment of segments) { plan.set(segment.start, segment); index(segment.children) }
  }
  index(artifact.renderPlan ?? [])
  const root = parseFragment(artifact.html, { sourceCodeLocationInfo: true })
  function render(node: Html.ChildNode, key: number): ReactNode {
    if ("value" in node) return node.value
    if (!("tagName" in node)) return null
    const childNodes = "content" in node ? (node as Html.Template).content.childNodes : node.childNodes
    const attrs = properties(node)
    const element = (children: ReactNode[]) => createElement(node.tagName, { ...attrs, key }, ...children)
    const segment = plan.get(node.sourceCodeLocation?.startOffset ?? -1)
    const renderer = segment && rendererFor(renderers, segment)
    const scope = typeof attrs["data-docs-bound-scope"] === "string" ? JSON.parse(attrs["data-docs-bound-scope"]) as ContentScope : undefined
    const packageInstall = Object.hasOwn(attrs, "data-docs-package-install")
    const binding = attrs["data-docs-bound-key"] ?? attrs["data-docs-preference"] ?? (packageInstall ? "packageManager" : undefined)
    if (typeof attrs["data-docs-bound-case"] === "string") return createElement(BoundCase, { key, attributes: attrs, scope,
      grant: String(attrs["data-docs-bound-grant"] ?? "Tabs"), when: JSON.parse(attrs["data-docs-bound-case"]), children: childNodes.map(render) })
    if (renderer === builtInTabs || node.tagName === "ul" && typeof attrs["data-docs-bound-key"] === "string") {
      const panels = authoredPanels(childNodes, render, packageInstall)
      if (panels) return createElement(ProgressiveTabs, { key, panels, scope, binding: typeof binding === "string" ? binding : undefined })
    }
    if (!segment || !renderer) {
      const body = element(childNodes.map(render))
      if (node.tagName === "pre" && Object.hasOwn(attrs, "data-docs-bound-code") && renderers.codeBlock === builtInCodeBlock) {
        const button = createElement(CopyCode, { text: contentText(node).replace(/\n$/, ""), icon: true })
        return createElement("div", { key, "data-docs-code-frame": "" }, body, createElement("span", { className: "code-copy-float" }, button))
      }
      return body
    }
    const slotIndex = segment.slot ? childNodes.findIndex(child => child.sourceCodeLocation?.startOffset === segment.slot!.start) : -1
    const portable = (slotIndex < 0 ? childNodes : childNodes.slice(0, slotIndex)).map(render)
    const retained = slotIndex < 0 ? [] : childNodes.slice(slotIndex).map((child, index) => render(child, slotIndex + index))
    const children = [...portable, ...retained]
    return createElement(Fragment, { key }, renderer({ node: segment, context, children, renderDefault: () => element(children),
      ...(segment.island && { renderIslandFallback: (replacement: (nodes: ReactNode) => ReactNode) => element([replacement(portable), ...retained]) }) }))
  }
  const children = root.childNodes.map(render)
  return fragment && reference ? reference({ node: fragment, context, children, renderDefault: () => children }) : children
}

export function DocumentContent({ document, renderers, locale = document.identity.dimensions.locale ?? "en", profile, surface = "page" }: {
  document: Document; renderers?: Renderers; locale?: string; profile?: string; surface?: ContentRenderContext["surface"]
}): ReactNode {
  return document.sections.map(section => createElement("section", { key: section.id, id: section.id,
    "aria-labelledby": section.title ? section.id + "-heading" : undefined },
  section.title && createElement("h2", { id: section.id + "-heading" }, section.title),
  ...section.artifacts.map((artifact, key) => {
    const body = renderArtifact(artifact, { document, section, source: artifact.provenance[0], locale, surface, profile }, renderers)
    return body === undefined
      ? createElement("div", { key, className: "prose", dangerouslySetInnerHTML: { __html: artifact.html } })
      : createElement("div", { key, className: "prose" }, body)
  })))
}
