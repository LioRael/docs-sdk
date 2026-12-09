import {
  automaticSidebar,
  semanticOutline,
  outlineViews,
  selectNavigationView,
  filterNavigationView,
  type Context,
  type PublishedNavigation,
  type OutlineView,
  type OutlineDocument,
  type OutlineEntry,
} from "@docs-sdk-dev/reader"
import { createLocaleResolver, localeGroupKey } from "./locale-editions.js"
import type { EditionPolicy } from "./editions.js"
export { isSourceAssetPath } from "./source-path.js"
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
  /** The directory sidebar selected in the same reading context as the page. */
  automaticSidebar?: PublishedNavigation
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
  dimensionPlacements?: Readonly<Record<string, Context>>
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
    dimensionPlacements: options.dimensionPlacements,
  })
  const names = [...new Set(options.views?.map((view) => view.name))]
  const directory = createDirectoryNavigation(documents)
  const byRoute = new Map(documents.map((document) => [document.route, document]))
  const conditionalEditions = documents.filter(({ identity }) =>
    editionModel.runtime.registry
      .definitions(identity)
      .some(
        (axis) =>
          Object.hasOwn(identity.dimensions, axis.name) && (axis.when || axis.valueConditions),
      ),
  )
  return {
    for(current: NavigableDocument, requested?: Context): Navigation {
      const context =
        requested ??
        editionModel.runtime.inspect(current.identity, { edition: current.identity.dimensions })
          .effective
      const excluded = new Set(
        conditionalEditions
          .filter((page) => !editionModel.runtime.includesEdition(page, context))
          .map((page) => page.key),
      )
      const visible = excluded.size
        ? createDirectoryNavigation(documents.filter(({ key }) => !excluded.has(key)))
        : directory
      const { variants: _variants, ...navigation } = visible.for(current, options.labels, context)
      const editionState = editionModel.state(current, context)
      let sidebar: PublishedNavigation | undefined
      return {
        ...navigation,
        get automaticSidebar() {
          return (sidebar ??= automaticSidebar(
            navigation.sections,
            current.identity.dimensions,
            byRoute,
          ))
        },
        ...(options.views && {
          views: Object.fromEntries(
            names.flatMap((name) => {
              const view = selectNavigationView(options.views!, name, current.identity.dimensions)
              return view
                ? [
                    [
                      name,
                      filterNavigationView(
                        view,
                        context,
                        (node) => !node.document || !excluded.has(node.document),
                      ),
                    ],
                  ]
                : []
            }),
          ),
        }),
        switchers: editionState.dimensions,
        editions: editionState.editions.map(({ document, dimensions, current }) => ({
          label: editionLabel(dimensions),
          dimensions,
          route: document.route,
          title: document.title,
          current,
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
  /** The heading is in a document State branch that starts hidden. Hosts show the entry with its heading. */
  hidden?: true
}
type OutlineSection = OutlineDocument["sections"][number]
type BranchSource = NonNullable<OutlineSection["artifacts"]>[number] & {
  conditionalHeadings?: readonly { id: string; text: string; depth: number; index: number }[]
}
type BranchDocument = Omit<OutlineDocument, "sections"> & {
  sections: readonly (Omit<OutlineSection, "artifacts"> & { artifacts?: readonly BranchSource[] })[]
}

/** Place the headings of hidden State branches in document order so every branch shares one outline. */
function withStateBranches(document: BranchDocument) {
  const hidden = new Set<string>()
  const sections = document.sections.map((section) => {
    if (!section.artifacts?.some((artifact) => artifact.conditionalHeadings?.length)) return section
    const artifacts = section.artifacts.map(({ conditionalHeadings: branches, ...artifact }) => {
      if (!branches?.length) return artifact
      const visible = artifact.headings ?? []
      const headings: { id: string; text: string; depth: number }[] = []
      const shifted: number[] = []
      let next = 0
      for (let index = 0; index <= visible.length; index++) {
        while (branches[next]?.index === index) {
          const { index: _index, ...heading } = branches[next++]!
          hidden.add(heading.id)
          headings.push(heading)
        }
        shifted.push(headings.length)
        if (index < visible.length) headings.push(visible[index]!)
      }
      return {
        ...artifact,
        headings,
        ...(artifact.outline && {
          outline: artifact.outline.map((item) =>
            item.position
              ? { ...item, position: { ...item.position, index: shifted[item.position.index]! } }
              : item,
          ),
        }),
      }
    })
    return { ...section, artifacts }
  })
  return { document: hidden.size ? { ...document, sections } : document, hidden }
}

/**
 * Works on compiled documents (headings on artifacts) and manifest entries (headings on sections). The Web outline
 * includes headings from every document State branch, and entries whose headings start hidden have `hidden: true`.
 * Pass an outline view to select entries from the full outline instead.
 */
export function pageOutline(document: BranchDocument): OutlineItem[]
export function pageOutline(
  document: BranchDocument,
  view?: OutlineView,
): OutlineItem[] | (OutlineEntry & { hidden?: true })[]
export function pageOutline(document: BranchDocument, view?: OutlineView) {
  const { document: branches, hidden } = withStateBranches(document)
  const mark = <Entry extends { anchor: string }>(entry: Entry): Entry & { hidden?: true } =>
    hidden.has(entry.anchor) ? { ...entry, hidden: true } : entry
  if (view) return semanticOutline(branches, view).map(mark)
  const levels = new Map<string, number>()
  return semanticOutline(branches, outlineViews.compact).map(({ anchor, text, parent }) => {
    const level = (parent ? (levels.get(parent) ?? 0) : 0) + 1
    levels.set(anchor, level)
    return mark<OutlineItem>({ anchor, text, level })
  })
}

/**
 * Language alternates for each page: the editions of the same document that differ from it only in `locale`. Pages
 * with one locale have none. Search engines use these (`hreflang`) to send readers to their language's edition.
 */
export function localeAlternates(
  documents: readonly NavigableDocument[],
  localeKey = "locale",
  defaultLocale?: string,
) {
  const localeFor = createLocaleResolver(documents, localeKey, defaultLocale)
  const groups = new Map<string, NavigableDocument[]>()
  for (const document of documents) {
    if (!localeFor(document)) continue
    const key = localeGroupKey(document, localeKey)
    const group = groups.get(key)
    if (group) group.push(document)
    else groups.set(key, [document])
  }
  const alternates = new Map<string, { locale: string; route: string }[]>()
  for (const group of groups.values()) {
    if (new Set(group.map(localeFor)).size < 2) continue
    const links = group
      .map((document) => ({
        locale: localeFor(document)!,
        route: document.route,
      }))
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
  requested?: Context,
) {
  return {
    navigation: navigation.for(document, requested),
    outline: pageOutline(
      document,
      (document.outlineView === undefined ? view : document.outlineView) ?? undefined,
    ),
  }
}
