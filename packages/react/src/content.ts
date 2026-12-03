import {
  Children,
  cloneElement,
  createElement,
  Fragment,
  isValidElement,
  type ReactNode,
} from "react"
import { parseFragment, type DefaultTreeAdapterTypes as Html } from "parse5"
import { find, html as htmlSchema, svg as svgSchema } from "property-information"
import type {
  Artifact,
  ContentScope,
  Context,
  Document,
  ExampleVariant,
  RenderSegment,
} from "@docs-sdk-dev/core"
import {
  composeContent,
  projectContent,
  type ContentBlock,
  type ContentTree,
} from "@docs-sdk-dev/core/content"
import {
  anchorContractAttribute,
  artifactAnchors,
  mergeRenderers,
  nativeBodyAttribute,
  referenceFragment,
  rendererFor,
  type ContentRenderContext,
  type ContentRenderer,
  type ContentRenderers,
} from "@docs-sdk-dev/web/renderers"
import {
  codeCopyPlacement,
  codeCopyText,
  codeFrameAttribute,
  defaultCodeLineNumbers,
  isPlainCode,
} from "@docs-sdk-dev/web/code-block"
import { CopyCode } from "./copy.js"
import { contentTabValue, createContentTabsModel } from "@docs-sdk-dev/web/choices"
import { ProgressiveAccordion, type Disclosure } from "./progressive-accordion.js"
import { ProgressiveTabs } from "./progressive-tabs.js"
import { ApiRequestWidget } from "./api-request-widget.js"
import { BoundCase } from "./context.js"
import { ResourcePreviewControl } from "./resource-preview.js"

export {
  Callout,
  Cards,
  FileList,
  Heading,
  Media,
  Reference,
  Steps,
  Table,
  TypeTable,
} from "./content-primitives.js"
export { createHeadingBehavior } from "@docs-sdk-dev/web/anchor-navigation"
export {
  createReferenceBehavior,
  classifyLink,
  type ReferenceTarget,
  type ResolvedReference,
} from "@docs-sdk-dev/web/reference"
export {
  createPlaygroundStore as createPlaygroundBehavior,
  type PlaygroundValue,
} from "@docs-sdk-dev/web/playground"
export {
  createApiRequestBehavior,
  buildRequest,
  initialValues,
  parameterKey,
  credentialKey,
  type BuiltRequest,
  type PanelProps,
  type RequestSnapshot,
} from "@docs-sdk-dev/web/api-request"

type RenderableArtifact = Pick<
  Artifact,
  "html" | "renderPlan" | "renderKinds" | "derivedFrom" | "embeddedExamples"
>
type Renderers = ContentRenderers<ReactNode>

const builtInAccordion: ContentRenderer<ReactNode> = ({ renderDefault }) => renderDefault()
const builtInTabs: ContentRenderer<ReactNode> = ({ renderDefault }) => renderDefault()

function frameCode(pre: ReactNode, text: string, language?: string): ReactNode {
  if (
    !isValidElement<{
      children?: ReactNode
      tabIndex?: number
      "data-docs-code-text"?: string
      style?: object
    }>(pre) ||
    pre.type !== "pre"
  )
    return pre
  const attrs = { tabIndex: 0, "data-docs-code-text": isPlainCode(language) ? "" : undefined }
  if (!defaultCodeLineNumbers(language, text)) return cloneElement(pre, attrs)
  const code = pre.props.children
  if (!isValidElement<{ children?: ReactNode }>(code) || code.type !== "code")
    return cloneElement(pre, attrs)
  const lines = text.split("\n")
  return cloneElement(
    pre,
    { ...attrs, style: { "--docs-line-digits": `${String(lines.length).length}ch` } },
    cloneElement(
      code,
      undefined,
      ...lines.flatMap((line, index) => [
        createElement("span", { key: index, "aria-hidden": true, "data-docs-line": index + 1 }),
        line + "\n",
      ]),
    ),
  )
}

const builtInCodeBlock: ContentRenderer<ReactNode> = ({ node, children, renderDefault }) => {
  const body = renderDefault()
  const text = node.value
  if (text === undefined) return body
  const button = createElement(CopyCode, {
    text,
    icon: !(node.tag === "figure" && isPlainCode(node.variant)),
  })
  const floating = createElement("span", { className: codeCopyPlacement.floating }, button)
  if (node.tag !== "figure" || !isValidElement<{ "data-docs-code-frame"?: string }>(body))
    return createElement(
      "div",
      { [codeFrameAttribute]: "" },
      frameCode(body, text, node.variant),
      floating,
    )

  let hasCaption = false
  const framed = Children.map(children, (child) => {
    if (isValidElement(child) && child.type === "pre") return frameCode(child, text, node.variant)
    if (!isValidElement<{ children?: ReactNode }>(child) || child.type !== "figcaption")
      return child
    hasCaption = true
    return cloneElement(
      child,
      undefined,
      child.props.children,
      createElement("span", { className: codeCopyPlacement.caption }, button),
    )
  })
  return cloneElement(body, { [codeFrameAttribute]: "" }, framed, hasCaption ? null : floating)
}

export const defaultRenderers: Renderers = {
  tabs: builtInTabs,
  codeGroup: builtInTabs,
  packageInstall: builtInTabs,
  codeBlock: builtInCodeBlock,
  accordions: builtInAccordion,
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
    props[property] = boolean || (overloadedBoolean && !attr.value) ? true : attr.value
  }
  return props
}

function contentText(node: Html.ChildNode): string {
  if ("value" in node) return node.value
  return "childNodes" in node ? node.childNodes.map(contentText).join("") : ""
}

function authoredPanels(
  nodes: readonly Html.ChildNode[],
  render: (node: Html.ChildNode, key: number) => ReactNode,
  options: { install: boolean; preference?: string },
) {
  const panels = nodes.flatMap((node, index) => {
    if (!("tagName" in node) || node.tagName !== "li") return []
    const heading = node.childNodes.find((child) => "tagName" in child)
    const label = heading ? contentText(heading).trim() : ""
    const value = contentTabValue(index, label, {
      ...options,
      value: node.attrs.find((attr) => attr.name === "data-docs-tab-value")?.value,
    })
    const content = node.childNodes.filter((child) => child !== heading).map(render)
    return [
      {
        label,
        value,
        content,
        fallback: createElement(
          "li",
          { ...properties(node), "data-docs-tab-value": value, key: index },
          heading && render(heading, -1),
          ...content,
        ),
      },
    ]
  })
  if (createContentTabsModel(panels)) return panels
}

export function renderArtifact(
  artifact: RenderableArtifact,
  context: ContentRenderContext,
  renderers: Renderers = defaultRenderers,
  resourceBase?: string,
): ReactNode | undefined {
  const fragment = referenceFragment(artifact, context)
  const reference = fragment && rendererFor(renderers, fragment)
  const resources =
    resourceBase !== undefined &&
    artifact.embeddedExamples?.some((example) =>
      example.variants?.some((variant) => variant.resource),
    )
  if (
    !reference &&
    !resources &&
    !artifact.html.includes('data-docs-widget="api-request"') &&
    !artifact.html.includes("data-docs-bound-") &&
    (!artifact.renderPlan || artifact.renderKinds?.every((kind) => !renderers[kind]))
  )
    return undefined
  const plan = new Map<number, RenderSegment>()
  function index(segments: readonly RenderSegment[]) {
    for (const segment of segments) {
      plan.set(segment.start, segment)
      index(segment.children)
    }
  }
  index(artifact.renderPlan ?? [])
  const root = parseFragment(artifact.html, { sourceCodeLocationInfo: true })
  function resourceControl(node: Html.ChildNode, key: number, fallback?: ReactNode) {
    if (!resources || !("tagName" in node)) return undefined
    const attributes = properties(node)
    if (typeof attributes["data-docs-example-variants"] !== "string") return undefined
    const variants: ExampleVariant[] = JSON.parse(attributes["data-docs-example-variants"])
    if (!variants.some((variant) => variant.resource)) return undefined
    const initial = attributes["data-docs-example-context"]
    const scope = attributes["data-docs-example-scope"]
    const groupFallback = attributes["data-docs-example-group-fallback"]
    return createElement(ResourcePreviewControl, {
      key,
      variants,
      base: resourceBase!,
      fallback,
      initial: typeof initial === "string" ? (JSON.parse(initial) as Context) : {},
      scope: typeof scope === "string" ? (JSON.parse(scope) as ContentScope) : undefined,
      groupFallback: typeof groupFallback === "string" ? groupFallback : undefined,
    })
  }

  function renderChildren(nodes: readonly Html.ChildNode[]) {
    if (!resources) return nodes.map(render)
    const output: ReactNode[] = []
    for (const [index, node] of nodes.entries()) {
      const previous = nodes[index - 1]
      const hasFallback =
        previous &&
        "attrs" in previous &&
        previous.attrs.some((attr) => attr.name === "data-docs-example-fallback")
      const control = resourceControl(node, index, hasFallback ? output.at(-1) : undefined)
      if (control && hasFallback) output.pop()
      output.push(control ?? render(node, index))
    }
    return output
  }

  function render(node: Html.ChildNode, key: number): ReactNode {
    if ("value" in node) return node.value
    if (!("tagName" in node)) return null
    const childNodes =
      "content" in node ? (node as Html.Template).content.childNodes : node.childNodes
    const attrs = properties(node)
    const element = (children: ReactNode[]) =>
      createElement(node.tagName, { ...attrs, key }, ...children)
    const segment = plan.get(node.sourceCodeLocation?.startOffset ?? -1)
    const renderer = segment && rendererFor(renderers, segment)
    const scope =
      typeof attrs["data-docs-bound-scope"] === "string"
        ? (JSON.parse(attrs["data-docs-bound-scope"]) as ContentScope)
        : undefined
    const install = Object.hasOwn(attrs, "data-docs-package-install")
    const preference = install
      ? "packageManager"
      : typeof attrs["data-docs-preference"] === "string"
        ? attrs["data-docs-preference"]
        : undefined
    const binding = attrs["data-docs-bound-key"] ?? preference
    if (typeof attrs["data-docs-bound-case"] === "string")
      return createElement(BoundCase, {
        key,
        attributes: attrs,
        scope,
        grant: String(attrs["data-docs-bound-grant"] ?? "Tabs"),
        when: JSON.parse(attrs["data-docs-bound-case"]),
        children: renderChildren(childNodes),
      })
    if (
      renderer === builtInTabs ||
      (node.tagName === "ul" && typeof attrs["data-docs-bound-key"] === "string")
    ) {
      const panels = authoredPanels(childNodes, render, { install, preference })
      if (panels)
        return createElement(ProgressiveTabs, {
          key,
          scope,
          code: install || Object.hasOwn(attrs, "data-docs-code-tabs"),
          binding: typeof binding === "string" ? binding : undefined,
          panels: panels.map(({ label, value, content }) => ({ label, value, content })),
          fallback: element(panels.map((panel) => panel.fallback)),
        })
    }
    if (
      renderer === builtInAccordion &&
      (attrs["data-docs-accordions"] === "single" || attrs["data-docs-accordions"] === "multiple")
    ) {
      const items: Disclosure[] = []
      const fallback = childNodes.map((child, index) => {
        if (!("tagName" in child) || child.tagName !== "details") return render(child, index)
        const summary = child.childNodes.find(
          (node) => "tagName" in node && node.tagName === "summary",
        )
        if (!summary || !("childNodes" in summary)) return render(child, index)
        const detail = properties(child)
        const value = String(index)
        const title = renderChildren(summary.childNodes)
        const content = renderChildren(child.childNodes.filter((node) => node !== summary))
        items.push({
          value,
          title: contentText(summary).trim(),
          content,
          anchor: typeof detail.id === "string" ? detail.id : undefined,
        })
        return createElement(
          "details",
          { ...detail, key: value, "data-docs-accordion-value": value },
          createElement("summary", { ...properties(summary) }, title),
          ...content,
        )
      })
      if (items.length)
        return createElement(ProgressiveAccordion, {
          key,
          attributes: attrs,
          items,
          multiple: attrs["data-docs-accordions"] === "multiple",
          fallback,
        })
      return element(fallback)
    }
    if (attrs["data-docs-widget"] === "api-request" && typeof attrs["data-docs-props"] === "string")
      return element([
        createElement(ApiRequestWidget, { key: "request", raw: attrs["data-docs-props"] }),
      ])
    if (!segment || !renderer) {
      const body = element(renderChildren(childNodes))
      if (
        node.tagName === "pre" &&
        Object.hasOwn(attrs, "data-docs-bound-code") &&
        renderers.codeBlock === builtInCodeBlock
      ) {
        const button = createElement(CopyCode, {
          text: codeCopyText(contentText(node), true),
          icon: true,
        })
        return createElement(
          "div",
          { key, [codeFrameAttribute]: "" },
          body,
          createElement("span", { className: codeCopyPlacement.floating }, button),
        )
      }
      return body
    }
    const slotIndex = segment.slot
      ? childNodes.findIndex(
          (child) => child.sourceCodeLocation?.startOffset === segment.slot!.start,
        )
      : -1
    const portable = renderChildren(slotIndex < 0 ? childNodes : childNodes.slice(0, slotIndex))
    const retained =
      slotIndex < 0
        ? []
        : childNodes.slice(slotIndex).map((child, index) => render(child, slotIndex + index))
    const children = [...portable, ...retained]
    return createElement(
      Fragment,
      { key },
      renderer({
        node: segment,
        context,
        children,
        renderDefault: () => element(children),
        ...(segment.island && {
          renderIslandFallback: (replacement: (nodes: ReactNode) => ReactNode) =>
            element([replacement(portable), ...retained]),
        }),
      }),
    )
  }
  const children = renderChildren(root.childNodes)
  return fragment && reference
    ? reference({ node: fragment, context, children, renderDefault: () => children })
    : children
}

function contentArtifact(
  artifact: RenderableArtifact,
  context: ContentRenderContext,
  renderers?: Renderers,
  resourceBase?: string,
  key?: number,
) {
  const body = renderArtifact(artifact, context, renderers, resourceBase)
  return body === undefined
    ? createElement("div", {
        key,
        className: "prose",
        dangerouslySetInnerHTML: { __html: artifact.html },
      })
    : createElement("div", { key, className: "prose" }, body)
}

export interface ContentProps {
  content: ContentTree | ContentBlock | readonly ContentBlock[]
  document?: ContentRenderContext["document"]
  context?: Context
  projections?: Parameters<typeof composeContent>[3]
  facts?: Parameters<typeof composeContent>[4]
  renderers?: Renderers
  profile?: string
  source?: string
}

/** Render a semantic fragment in a React view. Native page children already carry the compiled document body. */
export function Content({
  content,
  document = {
    identity: { scope: "", id: "content", dimensions: {} },
    route: "/",
    title: "Content",
  },
  context = document.identity.dimensions,
  projections,
  facts,
  renderers,
  profile,
  source = "content",
}: ContentProps) {
  const origin = { kind: "placement" as const, placement: source }
  const tree =
    "schemaVersion" in content
      ? content
      : {
          schemaVersion: 1 as const,
          blocks: Array.isArray(content) ? content : [content as ContentBlock],
        }
  const composed = composeContent(tree, origin, context, projections, facts)
  const artifact = projectContent(composed.content, { source, origin, renderPlan: true })
  return contentArtifact(
    artifact,
    {
      document,
      section: { id: "body" },
      source: { source },
      locale: context.locale ?? "en",
      surface: "page",
      profile,
    },
    mergeRenderers(defaultRenderers, renderers),
  )
}

export function DocumentContent({
  document,
  renderers,
  locale = document.identity.dimensions.locale ?? "en",
  profile,
  surface = "page",
  resourceBase,
  nativeBody,
  section,
}: {
  document: Document
  section?: string
  renderers?: Renderers
  locale?: string
  profile?: string
  surface?: ContentRenderContext["surface"]
  resourceBase?: string
  nativeBody?: boolean
}): ReactNode {
  const custom =
    renderers &&
    Object.entries(renderers).some(
      ([kind, renderer]) => renderer && renderer !== defaultRenderers[kind as keyof Renderers],
    )
  const selected =
    section === undefined
      ? document.sections
      : document.sections.filter((item) => item.id === section)
  const sections = selected.map((section) =>
    createElement(
      "section",
      {
        key: section.id,
        id: section.id,
        ...(custom && {
          [anchorContractAttribute]: JSON.stringify([
            [section.id],
            ...(section.title ? [[section.id + "-heading"]] : []),
            ...section.artifacts.flatMap((artifact) =>
              artifactAnchors(artifact).map((id) => [id, artifact.provenance[0]?.source]),
            ),
          ]),
        }),
        "aria-labelledby": section.title ? section.id + "-heading" : undefined,
      },
      section.title && createElement("h2", { id: section.id + "-heading" }, section.title),
      ...section.artifacts.map((artifact, key) =>
        contentArtifact(
          artifact,
          { document, section, source: artifact.provenance[0], locale, surface, profile },
          renderers,
          resourceBase,
          key,
        ),
      ),
    ),
  )
  return nativeBody ? createElement("div", { [nativeBodyAttribute]: "" }, sections) : sections
}
