import { previewHostAttributes } from "@docs-sdk-dev/web/internal/preview-host"
import { englishLabels, type Labels } from "@docs-sdk-dev/web/client-labels"
import {
  Children,
  cloneElement,
  createElement,
  Fragment,
  isValidElement,
  Suspense,
  use,
  type ReactNode,
} from "react"
import { parseFragment, serialize, type DefaultTreeAdapterTypes as Html } from "parse5"
import { contentProperties as properties } from "./content-properties.js"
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
import type { ExampleStatusProps } from "@docs-sdk-dev/web/theme"
import {
  annotatedCodeLines,
  codeAnnotationAttribute,
  codeCopyPlacement,
  codeCopyText,
  codeFrameAttribute,
  defaultCodeLineNumbers,
  isPlainCode,
  type CodeAnnotations,
} from "@docs-sdk-dev/web/code-block"
import { CopyCode } from "./copy.js"
import { CodeTypes } from "./code-types.js"
import { contentTabValue, createContentTabsModel } from "@docs-sdk-dev/web/choices"
import { ProgressiveAccordion, type Disclosure } from "./progressive-accordion.js"
import { ProgressiveTabs } from "./progressive-tabs.js"
import { ApiRequestWidget } from "./api-request-widget.js"
import { BoundCase } from "./context.js"
import { ResourcePreviewControl } from "./resource-preview.js"

import {
  renderIslandPreview,
  type IslandPreview,
  type IslandPreviewSnapshot,
} from "@docs-sdk-dev/web/island-preview"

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

export type IslandPreviews = Readonly<Record<string, IslandPreview>>

function previewContent(
  snapshot: IslandPreviewSnapshot | undefined,
  inline: boolean,
  fallback: ReactNode,
) {
  return snapshot
    ? createElement(inline ? "span" : "div", {
        key: "preview",
        ...snapshot.attributes,
        dangerouslySetInnerHTML: { __html: snapshot.html },
      })
    : fallback
}

function AsyncIslandPreview({
  preview,
  inline,
  fallback,
}: {
  preview: Promise<IslandPreviewSnapshot | undefined>
  inline: boolean
  fallback: ReactNode
}) {
  return previewContent(use(preview), inline, fallback)
}

type RenderableArtifact = Pick<
  Artifact,
  | "html"
  | "renderPlan"
  | "renderKinds"
  | "derivedFrom"
  | "embeddedExamples"
  | "islands"
  | "codeAnnotations"
  | "exampleVerifications"
>
/** Renders an example's status after it, given the example's ID; a theme's ExampleStatus supplies it. */
type ExampleStatusOf = (example: string) => ReactNode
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
  // Annotated code arrives already split into numbered lines.
  if (
    !isValidElement<{ children?: ReactNode }>(code) ||
    code.type !== "code" ||
    typeof code.props.children !== "string"
  )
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

/**
 * The children of an annotated code block: identifiers carry their types for the client tooltip, expected errors are
 * underlined, and queried types and error messages follow their line in spans that copying leaves out.
 */
function annotatedCode(annotations: CodeAnnotations, numbered: boolean): ReactNode[] {
  const gutter = (line: number | "") =>
    numbered ? createElement("span", { "aria-hidden": true, "data-docs-line": line }) : null
  return annotatedCodeLines(annotations).flatMap(({ pieces, notes }, index) => [
    ...(index ? ["\n"] : []),
    gutter(index + 1),
    ...pieces.map((piece) => {
      let node: ReactNode = piece.text
      if (piece.error) node = createElement("span", { "data-docs-code-error": "" }, node)
      if (piece.type)
        node = createElement(
          "span",
          { "data-docs-type": piece.type.text, "data-docs-type-docs": piece.type.docs },
          node,
        )
      return node
    }),
    ...notes.map((note) =>
      createElement(
        "span",
        { [codeAnnotationAttribute]: "", "data-docs-code-note": note.kind },
        ...note.lines.flatMap((line) => ["\n", gutter(""), line]),
      ),
    ),
  ])
}

function codeCopyLabels({
  copyCodeLabel: label,
  copied,
  copyFailed: failed,
}: Labels = englishLabels) {
  return { label, copied, failed }
}

const builtInCodeBlock: ContentRenderer<ReactNode> = ({
  node,
  context,
  children,
  renderDefault,
}) => {
  const body = renderDefault()
  const text = node.value
  if (text === undefined) return body
  const button = createElement(CopyCode, {
    text,
    ...codeCopyLabels(context.labels),
    icon: true,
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

const localUrlAttributes = new Set(["href", "src", "poster", "action", "formaction"])

function mountUrl(url: string, base: string) {
  return url.startsWith("/") && !url.startsWith("//") ? base + url : url
}

function mountContentUrls(node: Html.Node, base: string) {
  if ("attrs" in node)
    for (const attr of node.attrs)
      if (localUrlAttributes.has(attr.name)) attr.value = mountUrl(attr.value, base)
  if ("content" in node) mountContentUrls(node.content, base)
  if ("childNodes" in node) for (const child of node.childNodes) mountContentUrls(child, base)
}

function mountArtifactHtml(html: string, base?: string) {
  if (!base) return html
  const fragment = parseFragment(html)
  mountContentUrls(fragment, base)
  return serialize(fragment)
}

function mountSegment(segment: RenderSegment, base: string): RenderSegment {
  const { href, src, transcript } = segment
  return {
    ...segment,
    ...(href && { href: mountUrl(href, base) }),
    ...(src && { src: mountUrl(src, base) }),
    ...(transcript && { transcript: { ...transcript, href: mountUrl(transcript.href, base) } }),
  }
}

function ownsIslandBoundary(node: Html.ChildNode): boolean {
  return (
    "tagName" in node &&
    (node.attrs.some(
      ({ name }) => name === "id" || name === "data-docs-island" || name === "data-docs-example",
    ) ||
      node.childNodes.some(ownsIslandBoundary))
  )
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

const tableStructure = new Set(["table", "thead", "tbody", "tfoot", "tr", "colgroup"])

export function renderArtifact(
  artifact: RenderableArtifact,
  context: ContentRenderContext,
  renderers: Renderers = defaultRenderers,
  resourceBase?: string,
  restricted?: true,
  previews?: IslandPreviews,
  exampleStatus?: ExampleStatusOf,
): ReactNode | undefined {
  const fragment = referenceFragment(artifact, context)
  const reference = fragment && rendererFor(renderers, fragment)
  const resources =
    resourceBase !== undefined &&
    artifact.embeddedExamples?.some((example) =>
      example.variants?.some((variant) => variant.resource),
    )
  const serverPreviews =
    !restricted && previews && artifact.islands?.some(({ name }) => Object.hasOwn(previews, name))
      ? previews
      : undefined
  if (
    !reference &&
    !resources &&
    !serverPreviews &&
    !artifact.html.includes('data-docs-widget="api-request"') &&
    !artifact.html.includes("data-docs-bound-") &&
    !artifact.html.includes("<table") &&
    !artifact.codeAnnotations &&
    !exampleStatus &&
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
  if (resourceBase) mountContentUrls(root, resourceBase)
  function resourceControl(node: Html.ChildNode, key: number, fallback?: ReactNode) {
    if (!resources || !("tagName" in node)) return undefined
    const attributes = properties(node)
    if (typeof attributes["data-docs-example-variants"] !== "string") return undefined
    const variants = JSON.parse(attributes["data-docs-example-variants"]) as ExampleVariant[]
    if (!variants.some((variant) => variant.resource)) return undefined
    const initial = attributes["data-docs-example-context"]
    const scope = attributes["data-docs-example-scope"]
    const groupFallback = attributes["data-docs-example-group-fallback"]
    const example = attributes["data-docs-example-name"]
    return createElement(ResourcePreviewControl, {
      key,
      variants: resourceBase
        ? variants.map((variant) =>
            variant.fallbackHtml === undefined
              ? variant
              : { ...variant, fallbackHtml: mountArtifactHtml(variant.fallbackHtml, resourceBase) },
          )
        : variants,
      base: resourceBase!,
      labels: context.labels && {
        runExample: context.labels.runExample,
        exampleSource: context.labels.exampleSource,
        exampleSourceLoading: context.labels.exampleSourceLoading,
        exampleSourceFailed: context.labels.exampleSourceFailed,
      },
      fallback,
      restricted,
      initial: typeof initial === "string" ? (JSON.parse(initial) as Context) : {},
      scope: typeof scope === "string" ? (JSON.parse(scope) as ContentScope) : undefined,
      identity: {
        section: context.section.id,
        example: typeof example === "string" ? example : undefined,
      },
      groupFallback:
        typeof groupFallback === "string"
          ? mountArtifactHtml(groupFallback, resourceBase)
          : undefined,
    })
  }

  // An example's status follows the element that carries its name, as on the Site.
  const withStatus = (node: Html.ChildNode, rendered: ReactNode, key: number): ReactNode => {
    const name = exampleStatus && "tagName" in node && properties(node)["data-docs-example-name"]
    if (typeof name !== "string") return rendered
    const status = exampleStatus!(name)
    return status ? createElement(Fragment, { key }, rendered, status) : rendered
  }
  function renderChildren(nodes: readonly Html.ChildNode[]) {
    if (!resources) return nodes.map((node, index) => withStatus(node, render(node, index), index))
    const output: ReactNode[] = []
    for (const [index, node] of nodes.entries()) {
      const previous = nodes[index - 1]
      const hasFallback =
        previous &&
        "attrs" in previous &&
        previous.attrs.some((attr) => attr.name === "data-docs-example-fallback")
      const control = resourceControl(node, index, hasFallback ? output.at(-1) : undefined)
      if (control && hasFallback) output.length--
      output.push(withStatus(node, control ?? render(node, index), index))
    }
    return output
  }

  function render(node: Html.ChildNode, key: number): ReactNode {
    if ("value" in node) {
      const parent = node.parentNode
      // React cannot hydrate whitespace text directly in table structure.
      if (
        parent &&
        "tagName" in parent &&
        tableStructure.has(parent.tagName) &&
        /^[\t\n\f\r ]*$/.test(node.value)
      )
        return null
      return node.value
    }
    if (!("tagName" in node)) return null
    const childNodes =
      "content" in node ? (node as Html.Template).content.childNodes : node.childNodes
    const attrs = properties(node)
    const inline = node.tagName === "span"
    const element = (children: ReactNode[]) => {
      const body = createElement(node.tagName, { ...attrs, key }, ...children)
      if (node.tagName !== "table" || Object.hasOwn(attrs, "data-docs-type-table")) return body
      return createElement(
        "div",
        {
          key,
          className: "table-scroll",
          role: "region",
          tabIndex: 0,
          "aria-label": (context.labels ?? englishLabels).table,
        },
        body,
      )
    }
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
        identity: { section: context.section.id },
        grant: String(attrs["data-docs-bound-grant"] ?? "Tabs"),
        when: JSON.parse(attrs["data-docs-bound-case"]) as Record<string, string>,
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
          identity: { section: context.section.id },
          code: install || Object.hasOwn(attrs, "data-docs-code-tabs"),
          install,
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
    const slotIndex = childNodes.findIndex(
      (child) => "attrs" in child && child.attrs.some((attr) => attr.name === "data-docs-children"),
    )
    const fallbackNodes = slotIndex < 0 ? childNodes : childNodes.slice(0, slotIndex)
    function withPreview(portable: ReactNode[], retained: ReactNode[]) {
      const name = attrs["data-docs-component"]
      const definition =
        typeof name === "string" && serverPreviews && Object.hasOwn(serverPreviews, name)
          ? serverPreviews[name]
          : undefined
      if (
        !definition ||
        !Object.hasOwn(attrs, "data-docs-island") ||
        Object.hasOwn(attrs, "data-docs-bindings") ||
        fallbackNodes.some(ownsIslandBoundary)
      )
        return [...portable, ...retained]
      const preview = renderIslandPreview(
        definition,
        typeof attrs["data-docs-props"] === "string" ? attrs["data-docs-props"] : undefined,
      )
      const fallback = createElement(Fragment, { key: "preview" }, ...portable)
      const view =
        preview instanceof Promise
          ? createElement(
              Suspense,
              { key: "preview", fallback },
              createElement(AsyncIslandPreview, { preview, inline, fallback }),
            )
          : previewContent(preview, inline, fallback)
      return [view, ...retained]
    }
    const annotations =
      node.tagName === "pre" && Object.hasOwn(attrs, "data-docs-twoslash")
        ? artifact.codeAnnotations?.[node.sourceCodeLocation?.startOffset ?? -1]
        : undefined
    const code = annotations && childNodes.find((child) => "tagName" in child)
    const portable =
      code && "tagName" in code
        ? (() => {
            const numbered = defaultCodeLineNumbers(segment?.variant, annotations.code)
            if (numbered)
              attrs.style = {
                "--docs-line-digits": `${String(annotations.code.split("\n").length).length}ch`,
              }
            return [
              createElement(
                "code",
                { ...properties(code), key: 0 },
                ...annotatedCode(annotations, numbered),
                "\n",
              ),
            ]
          })()
        : renderChildren(fallbackNodes)
    const retained =
      slotIndex < 0
        ? []
        : childNodes.slice(slotIndex).map((child, index) => render(child, slotIndex + index))
    if (!segment || !renderer) {
      const body = element(withPreview(portable, retained))
      if (
        node.tagName === "pre" &&
        Object.hasOwn(attrs, "data-docs-bound-code") &&
        renderers.codeBlock === builtInCodeBlock
      ) {
        const button = createElement(CopyCode, {
          text: codeCopyText(contentText(node), true),
          ...codeCopyLabels(context.labels),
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
    const children = withPreview(portable, retained)
    const mounted = resourceBase ? mountSegment(segment, resourceBase) : segment
    return createElement(
      Fragment,
      { key },
      renderer({
        // Copying an annotated block copies the code readers see, without cut setup lines or query markers.
        node: annotations ? { ...mounted, value: annotations.code } : mounted,
        context,
        children,
        renderDefault: () => element(children),
        ...(segment.island && {
          renderIslandFallback: (replacement: (nodes: ReactNode) => ReactNode) =>
            element([replacement(portable), ...retained]),
        }),
      }),
      annotations && createElement(CodeTypes),
    )
  }
  const children = renderChildren(root.childNodes)
  return fragment && reference
    ? reference({ node: fragment, context, children, renderDefault: () => children })
    : children
}

function contentArtifact(
  artifact: RenderableArtifact & Pick<Artifact, "example">,
  context: ContentRenderContext,
  renderers?: Renderers,
  resourceBase?: string,
  key?: number,
  restricted?: true,
  previews?: IslandPreviews,
  ExampleStatus?: (props: ExampleStatusProps) => ReactNode,
) {
  const verifications = ExampleStatus && artifact.exampleVerifications
  const placed = new Set<string>()
  const exampleStatus =
    verifications &&
    ((example: string) => {
      const recorded = verifications[example]
      if (!recorded || placed.has(example)) return null
      placed.add(example)
      return ExampleStatus({
        example,
        verifications: recorded,
        locale: context.locale,
        labels: context.labels,
      })
    })
  const body = renderArtifact(
    artifact,
    context,
    renderers,
    resourceBase,
    restricted,
    previews,
    exampleStatus || undefined,
  )
  const example = !restricted && !resourceBase && artifact.example
  const prose = { key: exampleStatus ? undefined : key, className: "prose" }
  const container = {
    ...(!example && prose),
    "data-docs-example-fallback": example ? "" : undefined,
  }
  const content =
    body === undefined
      ? createElement("div", {
          ...container,
          dangerouslySetInnerHTML: { __html: mountArtifactHtml(artifact.html, resourceBase) },
        })
      : createElement("div", container, body)
  const rendered = example
    ? createElement(
        "div",
        prose,
        createElement(
          "div",
          { "data-docs-example-frame": "", className: "example" },
          content,
          createElement("div", previewHostAttributes(example)),
        ),
      )
    : content
  if (!exampleStatus) return rendered
  // An example the artifact shows without a named element, such as a generated example entry, gets its status after it.
  const rest = Object.keys(verifications).map((example) => exampleStatus(example))
  return createElement(Fragment, { key }, rendered, ...rest)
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
  labels,
  profile,
  surface = "page",
  resourceBase,
  nativeBody,
  section,
  restricted,
  previews,
  ExampleStatus,
}: {
  document: Document
  section?: string
  renderers?: Renderers
  locale?: string
  labels?: Labels
  profile?: string
  surface?: ContentRenderContext["surface"]
  resourceBase?: string
  nativeBody?: boolean
  restricted?: true
  previews?: IslandPreviews
  /** Renders after each example whose verification the publication recorded, such as `verifiedExamplesTheme`'s badge. */
  ExampleStatus?: (props: ExampleStatusProps) => ReactNode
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
        "data-docs-context-section": section.id,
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
          { document, section, source: artifact.provenance[0], locale, labels, surface, profile },
          renderers,
          resourceBase,
          key,
          restricted,
          previews,
          ExampleStatus,
        ),
      ),
    ),
  )
  return nativeBody ? createElement("div", { [nativeBodyAttribute]: "" }, sections) : sections
}
