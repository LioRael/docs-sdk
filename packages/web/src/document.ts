import type { Identity, Provenance } from "@docs-sdk-dev/core"
import { editSource } from "@docs-sdk-dev/core/internal/navigation"
import { documentKey, type Manifest } from "@docs-sdk-dev/reader"
import { fragmentAnchor, isPrimaryNavigation } from "./anchor-navigation.js"
import type { DocsRuntime } from "./runtime.js"

export interface DocumentDetails {
  title: string
  description?: string
  meta?: Record<string, unknown>
  showMetadata?: readonly string[]
  provenance: readonly Provenance[]
  sections: readonly {
    id: string
    title?: string
    provenance?: readonly Provenance[]
    artifacts?: readonly { provenance: readonly Provenance[] }[]
  }[]
}

export function documentSection<D extends DocumentDetails>(
  document: D,
  id: string,
): D["sections"][number] | undefined {
  return document.sections.find((section) => section.id === id)
}

export function documentSources(document: DocumentDetails, section?: string) {
  if (section === undefined) return document.provenance
  const selected = documentSection(document, section)
  return (
    selected?.provenance ?? selected?.artifacts?.flatMap((artifact) => artifact.provenance) ?? []
  )
}

export function sourceLabel({ source, range }: Provenance) {
  if (!range) return source
  return source + ":" + range.start + (range.end === range.start ? "" : "–" + range.end)
}

export function documentUpdated<D extends DocumentDetails>(
  document: D,
  when?: (document: D) => Date | string | undefined,
) {
  const raw = when ? when(document) : document.meta?.updatedAt
  const date = raw instanceof Date ? raw : typeof raw === "string" ? new Date(raw) : undefined
  return date && Number.isFinite(date.valueOf()) ? date : undefined
}

export function documentEditHref<D extends DocumentDetails>(
  document: D,
  href: (source: string, document: D) => string | undefined,
) {
  const source = editSource(document)
  return source ? href(source, document) : undefined
}

/** Select custom metadata in author or theme order, skipping absent fields. */
export function documentMetadataEntries(
  document: Pick<DocumentDetails, "meta" | "showMetadata">,
  fields = document.showMetadata,
): readonly (readonly [string, unknown])[] {
  const meta = document.meta
  if (!meta || !fields?.length) return []
  return [...new Set(fields)].flatMap((key) =>
    Object.hasOwn(meta, key) && meta[key] !== undefined ? [[key, meta[key]] as const] : [],
  )
}

export function metadataLabel(value: unknown) {
  return typeof value === "string" ? value : JSON.stringify(value)
}

export { documentAnchorId } from "./anchor-navigation.js"
export {
  defaultPresentationItems,
  presentationHref,
  presentationLinkHost,
  resolvePresentationLayout,
  type PresentationContent,
  type PresentationDocument,
  type PresentationLayout,
  type PresentationLink,
  type PresentationProperty,
  type PresentationValue,
  type ResolvedPresentationItem,
} from "./presentation.js"

type PortablePage = Manifest["documents"][number]

/** Place anchors in the portable text at the same offsets used by Reader excerpts. */
export function anchoredMarkdown(page: PortablePage, markdown: string, sectionId?: string) {
  const targets = new Map<number, string[]>()
  const add = (offset: number, anchor: string) => {
    if (!Number.isSafeInteger(offset) || offset < 0 || offset >= markdown.length) return
    const existing = targets.get(offset)
    if (existing) existing.push(anchor)
    else targets.set(offset, [anchor])
  }
  for (const section of page.sections) {
    if (sectionId !== undefined && section.id !== sectionId) continue
    const offset = sectionId === undefined ? section.documentOffset : 0
    if (offset === undefined) continue
    if (sectionId === undefined) add(offset, section.id)
    section.headingRanges?.forEach(([start], index) => {
      const heading = section.headings?.[index]
      if (heading) add(offset + start, heading.id)
    })
    for (const [anchor, [start]] of Object.entries(section.outlineRanges ?? {}))
      add(offset + start, anchor)
  }
  let last = 0
  const parts: { offset: number; text: string; anchors: readonly string[] }[] = []
  for (const [offset, anchors] of [...targets].sort(([a], [b]) => a - b)) {
    if (offset > last) parts.push({ offset: last, text: markdown.slice(last, offset), anchors: [] })
    parts.push({ offset, text: "", anchors })
    last = offset
  }
  if (last < markdown.length) parts.push({ offset: last, text: markdown.slice(last), anchors: [] })
  return parts
}

type OutlineEntry = import("@docs-sdk-dev/reader").OutlineEntry
type OutlineItem = import("@docs-sdk-dev/core").OutlineItem

export type OutlineLayout =
  { entry: OutlineItem; children: OutlineLayout[] } | { group: string; children: OutlineLayout[] }

/** Group siblings within their semantic parent. Groups have labels and never introduce anchors. */
export function outlineLayout(entries: readonly (OutlineItem | OutlineEntry)[]): OutlineLayout[] {
  const tree: OutlineLayout[] = []
  const branches = new Map<string, OutlineLayout[]>()
  const groups = new Map<OutlineLayout[], Map<string, OutlineLayout[]>>()
  const compact: { level: number; children: OutlineLayout[] }[] = []
  for (const entry of entries) {
    let siblings = tree
    let group: string | undefined
    if ("kind" in entry) {
      if (entry.parent) siblings = branches.get(entry.parent) ?? tree
      group = entry.group
    } else {
      while (compact.length && compact.at(-1)!.level >= entry.level) compact.pop()
      siblings = compact.at(-1)?.children ?? tree
    }
    if (group) {
      let byName = groups.get(siblings)
      if (!byName) groups.set(siblings, (byName = new Map()))
      let children = byName.get(group)
      if (!children) {
        children = []
        byName.set(group, children)
        siblings.push({ group, children })
      }
      siblings = children
    }
    const children: OutlineLayout[] = []
    siblings.push({ entry, children })
    branches.set(entry.anchor, children)
    if (!("kind" in entry)) compact.push({ level: entry.level, children })
  }
  return tree
}

export type DocumentSurface = "page" | "embedded" | "panel" | "dialog" | "inline"

export function documentSurface(surface: DocumentSurface = "embedded") {
  return {
    kind: surface,
    layout: surface === "page" ? ("page" as const) : ("embedded" as const),
    local: surface !== "page",
    navigation: surface !== "inline",
    search: surface !== "inline",
    outline: surface !== "inline",
  }
}

export type DocumentLocation = { identity: Identity | string; anchor?: string }

export function createDocumentInstance(initial: DocumentLocation) {
  const history = [initial]
  const preferences = new Map<string, string>()
  let position = 0
  return {
    current: () => history[position]!,
    canBack: () => position > 0,
    reading(axes: () => readonly import("@docs-sdk-dev/reader").RegisteredDimension[]) {
      if (!preferences.size) return {}
      return Object.fromEntries(
        axes().flatMap(({ name, id }) => {
          const value = preferences.get(id)
          return value === undefined ? [] : [[name, value]]
        }),
      )
    },
    selectReading(id: string, value: string) {
      preferences.set(id, value)
    },
    back() {
      if (position > 0) position--
      return history[position]!
    },
    navigate(location: DocumentLocation) {
      history.splice(++position, history.length, location)
      return location
    },
  }
}

export function documentLocation(
  runtime: DocsRuntime,
  route: string,
): DocumentLocation | undefined {
  if (!route.startsWith("/") || route.startsWith("//") || route.includes("\\")) return
  const url = new URL(route, "https://docs.invalid")
  const result = runtime.reader.route(url.pathname)
  if (result.status === "redirect" && result.to.startsWith("/") && !result.to.startsWith("//")) {
    const next = runtime.reader.route(result.to)
    if (next.status === "document")
      return { identity: next.document.identity, anchor: fragmentAnchor(url.hash) }
  }
  if (result.status === "document")
    return { identity: result.document.identity, anchor: fragmentAnchor(url.hash) }
}

export function documentLocationKey(identity: Identity | string) {
  return typeof identity === "string" ? identity : documentKey(identity)
}

export type { SurfaceMarkup } from "./surface-content.js"

export async function readDocumentBody(
  page: import("./runtime.js").ResolvedDocument,
  {
    section,
    prefix,
    format,
    renderPlan,
    signal,
  }: {
    section?: string
    prefix?: string
    format?: "auto" | "markdown"
    renderPlan?: boolean
    signal?: AbortSignal
  },
) {
  if (format === "auto" && page.capabilities.compiled) {
    const document = await page.loadCompiledDocument({ signal })
    if (document && (document.sections.length || !document.nativeView)) {
      signal?.throwIfAborted()
      const { surfaceContent } = await import("./surface-content.js")
      signal?.throwIfAborted()
      const sections = surfaceContent(document, section, prefix, renderPlan === true)
      return sections.length ? { kind: "compiled" as const, sections } : undefined
    }
  }
  const result = await page.read(section, { signal })
  return result ? { kind: "markdown" as const, markdown: result.markdown } : undefined
}

export type SurfaceIslandRegistry = Readonly<
  Record<string, import("./island-adapter.js").IslandLoader>
>

export function publicationRoute(runtime: DocsRuntime, route: string) {
  const base = runtime.manifest.basePath
  if (!base || !route.startsWith("/") || route.startsWith("//") || route.startsWith(base + "/"))
    return route
  return base + route
}

export function navigateDocumentRoute(
  runtime: DocsRuntime,
  route: string,
  options: {
    host?(href: string): boolean
    local?(location: DocumentLocation): void
  },
) {
  const href = publicationRoute(runtime, route)
  if (options.host?.(href)) return true
  const next = documentLocation(runtime, href)
  if (!next) return false
  const router = runtime.router
  if (router?.navigate) {
    const mapped = router.href ? router.href(href) : href
    if (mapped !== undefined) {
      router.navigate(mapped)
      return true
    }
  }
  if (!options.local) return false
  options.local(next)
  return true
}

export function handleDocumentSurfaceLink(
  event: MouseEvent,
  root: HTMLElement,
  navigate: (route: string) => boolean,
) {
  if (event.defaultPrevented || !isPrimaryNavigation(event)) return
  const win = root.ownerDocument.defaultView!
  const link =
    event.target instanceof win.Element
      ? event.target.closest<HTMLAnchorElement>("a[href^='/']")
      : null
  if (
    !link ||
    !root.contains(link) ||
    link.closest("[data-docs-experience]") !== root ||
    link.closest("[data-docs-page]")?.parentElement?.closest("[data-docs-page]") ||
    link.hasAttribute("download") ||
    (link.target && link.target !== "_self")
  )
    return
  if (navigate(link.getAttribute("href")!)) event.preventDefault()
}
