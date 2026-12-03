import {
  semanticOutline,
  selectNavigationView,
  type PublishedNavigation,
  type OutlineView,
  type OutlineDocument,
} from "@docs-sdk-dev/reader"
import { documentKey } from "./document-reader.js"
import type { EditionPolicy } from "./editions.js"
import { createEditions, type EditionSwitcher } from "./edition-model.js"
import {
  createDirectoryNavigation,
  type NavigableDocument,
  type NavigationItem,
  type NavigationGroup,
  type NavigationNode,
} from "@docs-sdk-dev/reader"
export {
  localizedText,
  localizedTitles,
  scopeLabel,
  type LocalizedText,
  type NavigableDocument,
  type NavigationItem,
  type NavigationGroup,
  type NavigationNode,
} from "@docs-sdk-dev/reader"
export interface EditionLink {
  label: string
  dimensions: Record<string, string>
  route: string
  title: string
  current: boolean
}

export interface Navigation {
  /** Exact published views available to theme regions and embedded layouts in this edition. */
  views?: Record<string, PublishedNavigation>
  groups: NavigationGroup[]
  /** The same pages as `groups`, nested by scope path. Top-level nodes are the site's sections. */
  sections: NavigationNode[]
  editions: EditionLink[]
  /** One switcher per dimension the current document's editions differ in, in the project's dimension order. */
  switchers: EditionSwitcher[]
  /** The pages before and after this one in navigation order, across groups. Absent at either end or off the navigation. */
  previous?: NavigationItem
  next?: NavigationItem
}

const sort = (left: string, right: string) => (left < right ? -1 : left > right ? 1 : 0)
export const editionLabel = (dimensions: Record<string, string>) =>
  Object.entries(dimensions)
    .sort(([left], [right]) => sort(left, right))
    .map(([, value]) => value)
    .join(" · ")

/**
 * Navigation lists each document entity once, in first-appearance order within its scope. The link targets the
 * edition sharing the most dimension values with the current document, so moving between pages keeps the reader's
 * locale and version where one exists. This is a navigation preference, not fact resolution: Readers still
 * resolve exact contexts. `editions` lists every edition of the current document when there is more than one.
 */
export function buildNavigation(
  documents: readonly NavigableDocument[],
  current: NavigableDocument,
  options: NavigationOptions = {},
): Navigation {
  return createNavigation(documents, options).for(current)
}

/**
 * Group the documents once, then compute each page's navigation from the groups. A site renders navigation for every
 * page, so regrouping per page made a build quadratic in the number of documents.
 */
export interface NavigationOptions {
  views?: readonly PublishedNavigation[]
  /** Names for scopes, by scope path. */
  labels?: Record<string, string>
  /** Dimension order for edition switchers; defaults to version, then locale, others alphabetically. */
  dimensions?: readonly string[]
  /** The project's edition policy: offered locales, fallback to the default locale, and version entry pages. */
  declarations?: readonly import("@docs-sdk-dev/reader").DimensionDeclaration[]
  editions?: EditionPolicy
}

export function createNavigation(
  documents: readonly NavigableDocument[],
  options: NavigationOptions = {},
) {
  // Switchers come from the Editions primitive, so the site, agents and embedded apps resolve editions alike.
  const editionModel = createEditions(documents, {
    dimensions: options.dimensions,
    editions: options.editions,
    declarations: options.declarations,
  })
  const names = [...new Set(options.views?.map((view) => view.name))]
  const directory = createDirectoryNavigation(documents)
  return {
    for(current: NavigableDocument): Navigation {
      const { variants: editions, ...navigation } = directory.for(current, options.labels)
      return {
        ...navigation,
        ...(options.views && {
          views: Object.fromEntries(
            names.flatMap((name) => {
              const view = selectNavigationView(options.views!, name, current.identity.dimensions)
              return view ? [[name, view]] : []
            }),
          ),
        }),
        switchers: editionModel.state(current).dimensions,
        editions:
          editions.length < 2
            ? []
            : editions.map((document) => ({
                label: editionLabel(document.identity.dimensions),
                dimensions: document.identity.dimensions,
                route: document.route,
                title: document.title,
                current: document.key === current.key,
              })),
      }
    },
  }
}

export interface ScopeBreadcrumb {
  scope: string
  label: string
  /** The first page in this scope, when it differs from the current page. */
  route?: string
}

/** Read the active scope path from outermost to innermost using the same labels and routes as navigation. */
export function scopeBreadcrumbs(sections: readonly NavigationNode[]): ScopeBreadcrumb[] {
  const active = (node: NavigationNode) => node.active
  const breadcrumbs: ScopeBreadcrumb[] = []
  let node = sections.find(active)
  while (node) {
    const first = node.items[0]
    breadcrumbs.push({
      scope: node.scope,
      label: node.label,
      ...(first && !first.current && { route: first.route }),
    })
    node = node.children.find(active)
  }
  return breadcrumbs
}

/**
 * What a page's "On this page" list shows: each titled section, then the shallowest headings inside each section
 * (nested one level under a titled section). Deeper headings stay out so the list stays short.
 */
export interface OutlineItem {
  anchor: string
  text: string
  level: number
}
/** Works on compiled documents (headings on artifacts) and manifest entries (headings on sections). */
export function pageOutline(document: OutlineDocument): OutlineItem[] {
  const decorated = document.sections.some(
    (section) =>
      section.outline?.length || section.artifacts?.some((source) => source.outline?.length),
  )
  const entries = decorated ? semanticOutline(document) : undefined
  const labels = entries && new Map(entries.map((entry) => [entry.anchor, entry.text]))
  const compact = document.sections.some((section) =>
    (section.artifacts ?? [section]).some((source) =>
      source.outline?.some((item) => item.position),
    ),
  )
    ? semanticOutline(document, { mode: "compact" })
    : undefined
  return document.sections.flatMap((section) => {
    const headings =
      section.artifacts?.flatMap((artifact) => artifact.headings ?? []) ?? section.headings ?? []
    const sources = section.artifacts ?? [section]
    const contributed = sources.some((source) => source.outline?.some((item) => item.position))
    if (contributed) {
      const selected = compact!.filter((item) => item.section === section.id)
      const depth = new Map<string, number>()
      return selected.map((item) => {
        const level = (item.parent ? (depth.get(item.parent) ?? 0) : 0) + 1
        depth.set(item.anchor, level)
        return { anchor: item.anchor, text: item.text, level }
      })
    }
    const top = Math.min(...headings.map((heading) => heading.depth))
    const inner = headings
      .filter((heading) => heading.depth === top)
      .map((heading) => ({
        anchor: heading.id,
        text: labels?.get(heading.id) ?? heading.text,
        level: section.title ? (2 as const) : (1 as const),
      }))
    return section.title
      ? [
          { anchor: section.id, text: labels?.get(section.id) ?? section.title, level: 1 as const },
          ...inner,
        ]
      : inner
  })
}

/**
 * Language alternates for each page: the editions of the same document that differ from it only in `locale`. Pages
 * with one locale have none. Search engines use these (`hreflang`) to send readers to their language's edition.
 */
export function localeAlternates(documents: readonly NavigableDocument[]) {
  const groups = new Map<string, NavigableDocument[]>()
  for (const document of documents) {
    if (!document.identity.dimensions.locale) continue
    const { locale: _locale, ...rest } = document.identity.dimensions
    const key = documentKey({ ...document.identity, dimensions: rest })
    const group = groups.get(key)
    if (group) group.push(document)
    else groups.set(key, [document])
  }
  const alternates = new Map<string, { locale: string; route: string }[]>()
  for (const group of groups.values()) {
    if (new Set(group.map((document) => document.identity.dimensions.locale)).size < 2) continue
    const links = group
      .map((document) => ({ locale: document.identity.dimensions.locale!, route: document.route }))
      .sort((left, right) => sort(left.locale, right.locale))
    for (const document of group) alternates.set(document.key, links)
  }
  return alternates
}

/** The project file a person edits to change a page: its entry source, never a package template. */
export function editSource(document: {
  provenance: readonly { source: string; layer?: string; git?: { ownership: "upstream" } }[]
}) {
  return document.provenance.find(
    (item) => item.layer === "entry" && !item.git && !item.source.startsWith("@"),
  )?.source
}

export function documentParts(
  document: NavigableDocument & Parameters<typeof pageOutline>[0],
  navigation: ReturnType<typeof createNavigation>,
  view?: OutlineView,
) {
  return {
    navigation: navigation.for(document),
    outline: view ? semanticOutline(document as OutlineDocument, view) : pageOutline(document),
  }
}
