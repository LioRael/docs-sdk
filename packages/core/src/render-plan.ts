import { classifyLink } from "@docs-sdk-dev/reader"
/** A sanitized Web projection, retained only when a host has a server theme. */
export type RenderKind =
  | "heading"
  | "paragraph"
  | "link"
  | "image"
  | "codeBlock"
  | "inlineCode"
  | "table"
  | "tableHeader"
  | "tableBody"
  | "tableRow"
  | "tableCell"
  | "tableHeaderCell"
  | "blockquote"
  | "list"
  | "listItem"
  | "strong"
  | "emphasis"
  | "media"
  | "callout"
  | "steps"
  | "tabs"
  | "codeGroup"
  | "packageInstall"
  | "changelog"
  | "cards"
  | "accordions"
  | "fileTree"
  | "typeTable"
  | "apiReference"
  | "componentReference"
  | `component:${string}`

export interface RenderElement {
  readonly kind?: RenderKind
  /** Markup elements use their HTML tag. Generated reference fragments use "#fragment". */
  readonly tag: string
  readonly derivedFrom?: readonly string[]
  readonly island?: true
  readonly variant?: string
  readonly anchor?: string
  readonly href?: string
  readonly src?: string
  readonly alt?: string
  readonly title?: string
  readonly align?: "left" | "center" | "right"
  readonly transcript?: { readonly href: string; readonly title: string }
  readonly props?: Readonly<Record<string, import("./components.js").ComponentValue>>
  readonly value?: string
}
export interface RenderSegment extends RenderElement {
  readonly start: number
  readonly contentStart: number
  readonly contentEnd: number
  readonly end: number
  readonly children: readonly RenderSegment[]
  /** Hidden source children passed to the client mount after activation. */
  readonly slot?: { start: number; end: number }
}

export interface SemanticRenderOrigin {
  name: string
  props?: Record<string, string>
}

type HtmlNode = {
  type: string
  tagName?: string
  value?: string
  properties?: Record<string, unknown>
  children?: HtmlNode[]
  position?: { start: { offset?: number } }
}

const elements: Record<string, RenderKind | undefined> = {
  p: "paragraph",
  a: "link",
  img: "image",
  pre: "codeBlock",
  code: "inlineCode",
  ol: "list",
  ul: "list",
  li: "listItem",
  table: "table",
  thead: "tableHeader",
  tbody: "tableBody",
  tr: "tableRow",
  th: "tableHeaderCell",
  td: "tableCell",
  blockquote: "blockquote",
  strong: "strong",
  em: "emphasis",
  audio: "media",
  video: "media",
}
const components: Record<string, RenderKind | undefined> = {
  Callout: "callout",
  Steps: "steps",
  Tabs: "tabs",
  CodeGroup: "codeGroup",
  PackageInstall: "packageInstall",
  Changelog: "changelog",
  Cards: "cards",
  Accordions: "accordions",
  Files: "fileTree",
  TypeTable: "typeTable",
}

export function planWebContent(
  root: HtmlNode,
  stringify: (node: HtmlNode) => string,
  mdx: ReadonlyMap<number, SemanticRenderOrigin>,
) {
  const origins = new Map(mdx)
  const parts: string[] = []
  let offset = 0
  function append(html: string) {
    parts.push(html)
    offset += html.length
    return offset
  }
  function visit(node: HtmlNode, segments: RenderSegment[], parent?: string, grouped = false) {
    const tag = node.tagName
    if (!tag) {
      append(stringify(node))
      return
    }
    const attrs = node.properties ?? {}
    const start = node.position?.start.offset
    const origin = start === undefined ? undefined : origins.get(start)
    const name = origin?.name
    if (name && start !== undefined) origins.delete(start)
    const heading = /^h[1-6]$/.test(tag)
    // The compiler's figure owns its title/caption and body as one semantic block.
    const figureBody =
      tag === "figure"
        ? node.children?.find(
            (child) =>
              child.tagName === "pre" || child.tagName === "audio" || child.tagName === "video",
          )
        : undefined
    const caption = figureBody && node.children?.find((child) => child.tagName === "figcaption")
    const media =
      figureBody?.tagName === "audio" || figureBody?.tagName === "video" ? figureBody : undefined
    const kind = grouped
      ? undefined
      : typeof attrs.dataDocsType === "string"
        ? (`component:${attrs.dataDocsType}` as const)
        : typeof attrs.dataDocsComponent === "string"
          ? (`component:${attrs.dataDocsComponent}` as const)
          : name && Object.hasOwn(components, name)
            ? components[name]
            : media
              ? "media"
              : figureBody?.tagName === "pre"
                ? "codeBlock"
                : heading
                  ? "heading"
                  : parent === "pre" && tag === "code"
                    ? undefined
                    : elements[tag]
    const href = typeof attrs.href === "string" ? attrs.href : undefined
    const pre = tag === "pre" ? node : figureBody?.tagName === "pre" ? figureBody : undefined
    const code = pre?.children?.find((child) => child.tagName === "code")
    const classes = code?.properties?.className
    const language = Array.isArray(classes)
      ? (classes as unknown[])
          .find(
            (token): token is string => typeof token === "string" && token.startsWith("language-"),
          )
          ?.slice(9)
      : undefined
    const variant =
      kind === "callout"
        ? (origin?.props?.type ?? "note")
        : kind === "media"
          ? (media?.tagName ?? tag)
          : heading
            ? tag.slice(1)
            : href
              ? classifyLink(href)
              : language
    const src = media?.properties?.src ?? attrs.src
    const title =
      media?.properties?.ariaLabel ?? (pre && caption?.children?.[0]?.value) ?? attrs.title
    const transcript = media && caption?.children?.filter((child) => child.tagName === "a")[1]
    const shell = stringify({ ...node, children: [] })
    const close = shell.endsWith(`</${tag}>`) ? `</${tag}>` : ""
    const startOffset = offset
    const contentStart = append(close ? shell.slice(0, -close.length) : shell)
    const children: RenderSegment[] = []
    const island = Object.hasOwn(attrs, "dataDocsIsland")
    let slot: RenderSegment["slot"]
    for (const child of node.children ?? []) {
      const childStart = offset
      visit(child, children, tag, child === figureBody)
      if (island && child.properties && Object.hasOwn(child.properties, "dataDocsChildren"))
        slot = { start: childStart, end: offset }
    }
    const contentEnd = offset
    const end = append(close)
    if (!kind) {
      for (const child of children) segments.push(child)
      return
    }
    kinds.add(kind)
    segments.push({
      kind,
      tag,
      ...(variant && { variant }),
      ...(typeof attrs.id === "string" && { anchor: attrs.id }),
      ...(href && { href }),
      ...(origin?.props && { props: origin.props }),
      ...(typeof attrs.dataDocsProps === "string" && {
        props: JSON.parse(attrs.dataDocsProps) as Record<string, string>,
      }),
      ...(typeof src === "string" && { src }),
      ...(typeof title === "string" && { title }),
      ...((attrs.align === "left" || attrs.align === "right" || attrs.align === "center") && {
        align: attrs.align,
      }),
      ...(typeof transcript?.properties?.href === "string" && {
        transcript: {
          href: transcript.properties.href,
          title: transcript.children?.[0]?.value ?? "",
        },
      }),
      ...(typeof attrs.alt === "string" && { alt: attrs.alt }),
      ...(code && { value: (code.children?.[0]?.value ?? "").replace(/\n$/, "") }),
      ...(island && { island: true as const }),
      ...(slot && { slot }),
      start: startOffset,
      contentStart,
      contentEnd,
      end,
      children,
    })
  }
  const renderPlan: RenderSegment[] = []
  const kinds = new Set<RenderKind>()
  for (const child of root.children ?? []) visit(child, renderPlan)
  return { html: parts.join(""), renderPlan, renderKinds: [...kinds] }
}
