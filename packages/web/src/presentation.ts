import {
  matchesCondition,
  mergePresentationItems,
  type Condition,
  type PresentationItems,
  type PresentationRegion,
} from "@docs-sdk-dev/reader"

/** Built-in placements: related links and selected metadata sit under the page title. */
export const defaultPresentationItems: PresentationItems = {
  links: { region: "article.header", variant: "buttons" },
  metadata: { region: "article.header", variant: "properties" },
}

const linkVariants = new Set(["buttons", "list", "inline"])
const builtInVariants = new Set([...linkVariants, "properties", "tags", "text"])

export interface PresentationLink {
  label: string
  href: string
  icon?: string
  description?: string
  external: boolean
}

export type PresentationValue =
  | { kind: "text"; text: string }
  | { kind: "link"; link: PresentationLink }
  | { kind: "list"; values: readonly PresentationValue[] }

export interface PresentationProperty {
  label: string
  value: PresentationValue
}

export type PresentationContent =
  | { kind: "links"; links: readonly PresentationLink[] }
  | { kind: "properties"; properties: readonly PresentationProperty[] }
  | { kind: "tags"; tags: readonly string[] }
  | { kind: "text"; text: string }
  /** The Web shows this document section in the item's place. */
  | { kind: "section"; section: string }
  /** Data only a theme renderer understands. */
  | { kind: "data" }

export interface ResolvedPresentationItem {
  id: string
  region: PresentationRegion
  variant: string
  label?: string
  replaces?: string
  before?: string
  after?: string
  /** The item's metadata value as published, for custom renderers. */
  value: unknown
  content: PresentationContent
}

export interface PresentationDocument {
  route?: string
  meta?: Readonly<Record<string, unknown>>
  showMetadata?: readonly string[]
  presentation?: { items?: PresentationItems }
  identity?: { dimensions?: Readonly<Record<string, string>> }
  contextDefaults?: Readonly<Record<string, string>>
  sections?: readonly { id: string }[]
}

export interface PresentationLayout {
  items: readonly ResolvedPresentationItem[]
  /** Items placed in a page region, in display order. */
  region(name: Exclude<PresentationRegion, "content">): readonly ResolvedPresentationItem[]
  /** Items placed directly before or after a document section. */
  around(section: string, edge: "before" | "after"): readonly ResolvedPresentationItem[]
  /** Items placed in the content region without a section position. They follow the last section. */
  trailing: readonly ResolvedPresentationItem[]
  /** Sections the Web shows through an item instead of in the article body. */
  replaced: ReadonlySet<string>
}

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value)
const text = (value: unknown): value is string => typeof value === "string" && !!value.trim()

/** Accept Web, mail and page-relative destinations. Script and data URLs never become links. */
export function presentationHref(href: string, route = "/") {
  const value = href.trim()
  if (!value || /[\s<>"]/.test(value) || value.startsWith("//") || value.startsWith("\\")) return
  if (/^[a-z][a-z0-9+.-]*:/i.test(value))
    return /^(?:https?|mailto):/i.test(value) ? value : undefined
  if (value.startsWith("/") || value.startsWith("#") || value.startsWith("?")) return value
  const base = new URL(route.endsWith("/") ? route : route + "/", "https://docs.invalid")
  const url = new URL(value, base)
  return url.pathname + url.search + url.hash
}

function presentationLink(
  value: unknown,
  route: string | undefined,
  context: Readonly<Record<string, string>>,
): PresentationLink | undefined {
  if (!record(value)) return
  if (value.when !== undefined && !matchesCondition(value.when as Condition, context)) return
  const label = [value.label, value.title, value.text].find(text)
  const target = [value.href, value.url].find(text)
  const href = target && presentationHref(target, route)
  if (!label || !href) return
  return {
    label: label.trim(),
    href,
    ...(text(value.icon) && { icon: value.icon.trim() }),
    ...(text(value.description) && { description: value.description.trim() }),
    external: /^https?:\/\//i.test(href),
  }
}

function presentationValue(
  value: unknown,
  route: string | undefined,
  context: Readonly<Record<string, string>>,
): PresentationValue | undefined {
  if (value === null || value === undefined || value === "") return
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean")
    return { kind: "text", text: String(value) }
  if (Array.isArray(value)) {
    const values = value.flatMap((item) => presentationValue(item, route, context) ?? [])
    return values.length ? { kind: "list", values } : undefined
  }
  const link = presentationLink(value, route, context)
  if (link) return { kind: "link", link }
  return { kind: "text", text: JSON.stringify(value) }
}

function itemContent(
  variant: string | undefined,
  value: unknown,
  route: string | undefined,
  context: Readonly<Record<string, string>>,
): { variant: string; content: PresentationContent } | undefined {
  const links = () => {
    const items = (Array.isArray(value) ? value : [value]).flatMap(
      (item) => presentationLink(item, route, context) ?? [],
    )
    return items.length ? { kind: "links" as const, links: items } : undefined
  }
  const properties = () => {
    if (!record(value)) return
    const entries = Object.entries(value).flatMap(([label, item]) => {
      const resolved = presentationValue(item, route, context)
      return resolved ? [{ label, value: resolved }] : []
    })
    return entries.length ? { kind: "properties" as const, properties: entries } : undefined
  }
  const tags = () => {
    const items = (Array.isArray(value) ? value : [value]).flatMap((item) =>
      typeof item === "string" || typeof item === "number" ? [String(item)] : [],
    )
    return items.filter(text).length
      ? { kind: "tags" as const, tags: items.filter(text) }
      : undefined
  }
  const plain = () =>
    typeof value === "string" || typeof value === "number"
      ? { kind: "text" as const, text: String(value) }
      : undefined
  if (variant && linkVariants.has(variant)) {
    const content = links()
    return content && { variant, content }
  }
  if (variant === "properties") {
    const content = properties()
    return content && { variant, content }
  }
  if (variant === "tags") {
    const content = tags()
    return content && { variant, content }
  }
  if (variant === "text") {
    const content = plain()
    return content && { variant, content }
  }
  // Infer a display from the data, and let a theme renderer interpret anything else.
  const isLinkList =
    Array.isArray(value) && value.some((item) => record(item) && (item.href || item.url))
  const inferred = isLinkList
    ? { variant: "buttons", content: links() }
    : record(value)
      ? { variant: "properties", content: properties() }
      : Array.isArray(value)
        ? { variant: "tags", content: tags() }
        : { variant: "text", content: plain() }
  return inferred.content && (inferred as { variant: string; content: PresentationContent })
}

/**
 * Resolve where each presentation item appears. Layers go from broadest to most specific: built-in defaults, theme
 * layers, site configuration and finally the document's own merged settings. Items without data render nothing.
 */
export function resolvePresentationLayout(
  document: PresentationDocument,
  options: {
    layers?: readonly (PresentationItems | undefined)[]
    /** Names of theme renderers, so a custom variant receives data a built-in display cannot show. */
    renderers?: readonly string[]
  } = {},
): PresentationLayout {
  const settings =
    mergePresentationItems(
      defaultPresentationItems,
      ...(options.layers ?? []),
      document.presentation?.items,
    ) ?? {}
  const context = { ...document.contextDefaults, ...document.identity?.dimensions }
  const sections = new Set(document.sections?.map((section) => section.id))
  const renderers = new Set(options.renderers)
  const ordered: { item: ResolvedPresentationItem; order: number; index: number }[] = []
  for (const [index, [id, setting]] of Object.entries(settings).entries()) {
    if (!setting) continue
    const region = setting.region ?? "outline.after"
    const field = setting.field ?? id
    const value =
      id === "metadata" && setting.field === undefined
        ? metadataSelection(document)
        : document.meta?.[field]
    const variant = setting.variant
    const custom = variant !== undefined && !builtInVariants.has(variant)
    const rendered = custom && (renderers.has(variant) || renderers.has(id))
    let resolved: { variant: string; content: PresentationContent } | undefined
    if (value !== undefined) {
      // A custom variant needs a theme renderer. Without one, the data picks a built-in display.
      resolved = itemContent(custom ? undefined : variant, value, document.route, context)
      if (rendered) resolved = { variant, content: resolved?.content ?? { kind: "data" } }
    }
    if (!resolved && setting.replaces && sections.has(setting.replaces))
      resolved = {
        variant: rendered ? variant : "section",
        content: { kind: "section", section: setting.replaces },
      }
    if (!resolved) continue
    ordered.push({
      index,
      order: setting.order ?? Number.POSITIVE_INFINITY,
      item: {
        id,
        region,
        variant: resolved.variant,
        ...(setting.label && { label: setting.label }),
        ...(setting.replaces && sections.has(setting.replaces) && { replaces: setting.replaces }),
        ...(setting.before && { before: setting.before }),
        ...(setting.after && { after: setting.after }),
        value,
        content: resolved.content,
      },
    })
  }
  const items = ordered
    .sort((a, b) => a.order - b.order || a.index - b.index)
    .map(({ item }) => item)
  const replaced = new Set(items.flatMap((item) => (item.replaces ? [item.replaces] : [])))
  const placed = (item: ResolvedPresentationItem) =>
    item.region === "content" &&
    ((item.before && sections.has(item.before)) || (item.after && sections.has(item.after)))
  return {
    items,
    region: (name) => items.filter((item) => item.region === name),
    around: (section, edge) =>
      items.filter((item) => item.region === "content" && item[edge] === section && placed(item)),
    trailing: items.filter((item) => item.region === "content" && !placed(item)),
    replaced,
  }
}

/** Fields the author selected with `showMetadata`, in order, as a properties object. */
function metadataSelection(document: PresentationDocument) {
  const meta = document.meta
  const fields = document.showMetadata
  if (!meta || !fields?.length) return
  const selected = Object.fromEntries(
    [...new Set(fields)].flatMap((key) =>
      Object.hasOwn(meta, key) && meta[key] !== undefined ? [[key, meta[key]]] : [],
    ),
  )
  return Object.keys(selected).length ? selected : undefined
}

/** A short, readable label for a link destination's host, such as github.com. */
export function presentationLinkHost(link: PresentationLink) {
  if (!link.external) return
  try {
    return new URL(link.href).hostname.replace(/^www\./, "")
  } catch {
    return
  }
}
