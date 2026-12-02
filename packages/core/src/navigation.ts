import { semanticOutline, type OutlineView, type OutlineDocument } from "@docs-sdk-dev/reader"
import { documentKey } from "./document-reader.js"
import type { EditionPolicy } from "./editions.js"
import { createEditions, type EditionSwitcher } from "./edition-model.js"
/** Text for every language, or one text per locale such as `{ "en": "Guides", "fr": "Guides pratiques" }`. */
export type LocalizedText = string | Readonly<Record<string, string>>

/**
 * The text for a locale: its exact locale, then its language (`fr-CA` reads `fr`), then `fallback` (the project's
 * default locale), then the first one given. Plain text reads the same in every locale.
 */
export function localizedText(text: LocalizedText, locale: string | undefined, fallback?: string): string {
  if (typeof text === "string") return text
  const language = locale?.split("-")[0]
  for (const key of [locale, language, fallback]) if (key && Object.hasOwn(text, key)) return text[key]!
  return Object.values(text)[0]!
}

/** Section and folder titles resolved for one locale. */
export const localizedTitles = (titles: Readonly<Record<string, LocalizedText>> | undefined, locale: string | undefined, fallback?: string) =>
  titles && Object.fromEntries(Object.entries(titles).map(([scope, title]) => [scope, localizedText(title, locale, fallback)]))

/** The document fields navigation needs. Both compiled documents and manifest entries satisfy it. */
export interface NavigableDocument {
  key: string
  route: string
  title: string
  identity: { scope: string; id: string; dimensions: Record<string, string> }
}

export interface NavigationItem {
  /** The document entity, shared by all editions. */
  entity: string
  title: string
  route: string
  current: boolean
}
export interface NavigationGroup { scope: string; label: string; items: NavigationItem[] }
/**
 * A scope in the navigation tree: its own pages, then the scopes nested in it (`reference/pets` sits under
 * `reference`). `active` marks the scopes on the current page's path. A scope with no pages of its own still appears
 * when scopes nest under it.
 */
export interface NavigationNode { scope: string; label: string; items: NavigationItem[]; children: NavigationNode[]; active: boolean }
export interface EditionLink { label: string; dimensions: Record<string, string>; route: string; title: string; current: boolean }

export interface Navigation {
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

const sort = (left: string, right: string) => left < right ? -1 : left > right ? 1 : 0
export const scopeLabel = (scope: string) => {
  const text = (scope.split("/").at(-1) ?? scope).replace(/[-_.]+/g, " ")
  return text.charAt(0).toUpperCase() + text.slice(1)
}
export const editionLabel = (dimensions: Record<string, string>) =>
  Object.entries(dimensions).sort(([left], [right]) => sort(left, right)).map(([, value]) => value).join(" · ")

/**
 * Navigation lists each document entity once, in first-appearance order within its scope. The link targets the
 * edition sharing the most dimension values with the current document, so moving between pages keeps the reader's
 * locale and version where one exists. This is a navigation preference, not fact resolution: Readers still
 * resolve exact contexts. `editions` lists every edition of the current document when there is more than one.
 */
export function buildNavigation(documents: readonly NavigableDocument[], current: NavigableDocument,
  options: NavigationOptions = {}): Navigation {
  return createNavigation(documents, options).for(current)
}

const entityKey = (document: NavigableDocument) => `document:${document.identity.scope}/${document.identity.id}`

/**
 * Group the documents once, then compute each page's navigation from the groups. A site renders navigation for every
 * page, so regrouping per page made a build quadratic in the number of documents.
 */
export interface NavigationOptions {
  /** Names for scopes, by scope path. */
  labels?: Record<string, string>
  /** Dimension order for edition switchers; defaults to version, then locale, others alphabetically. */
  dimensions?: readonly string[]
  /** The project's edition policy: offered locales, fallback to the default locale, and version entry pages. */
  editions?: EditionPolicy
}

export function createNavigation(documents: readonly NavigableDocument[], options: NavigationOptions = {}) {
  // Switchers come from the Editions primitive, so the site, agents and embedded apps resolve editions alike.
  const editionModel = createEditions(documents, { dimensions: options.dimensions, editions: options.editions })
  const entities = new Map<string, NavigableDocument[]>()
  for (const document of documents) {
    const key = entityKey(document)
    const editions = entities.get(key)
    if (editions) editions.push(document)
    else entities.set(key, [document])
  }
  const order = [...entities]
  return {
    for(current: NavigableDocument): Navigation {
      const currentEntity = entityKey(current)
      const shared = (document: NavigableDocument) => {
        let count = 0
        for (const key in document.identity.dimensions) if (current.identity.dimensions[key] === document.identity.dimensions[key]) count++
        return count
      }
      const groups = new Map<string, NavigationGroup>()
      for (const [entity, editions] of order) {
        const target = editions.length === 1 ? editions[0]! : editions.find(document => document.key === current.key)
          ?? editions.reduce((best, document) => shared(document) > shared(best) ? document : best)
        const scope = target.identity.scope
        let group = groups.get(scope)
        if (!group) groups.set(scope, group = { scope, label: options.labels?.[scope] ?? scopeLabel(scope), items: [] })
        group.items.push({ entity, title: target.title, route: target.route, current: entity === currentEntity })
      }
      const editions = entities.get(currentEntity) ?? [current]
      // Nest groups by scope path, in first-appearance order; a parent appears where its first nested scope does.
      const nodes = new Map<string, NavigationNode>()
      const sections: NavigationNode[] = []
      const here = current.identity.scope
      const node = (scope: string): NavigationNode => {
        const found = nodes.get(scope)
        if (found) return found
        const parent = scope.includes("/") ? node(scope.slice(0, scope.lastIndexOf("/"))) : undefined
        const created: NavigationNode = { scope, label: options.labels?.[scope] ?? scopeLabel(scope), items: [], children: [],
          active: here === scope || here.startsWith(`${scope}/`) }
        nodes.set(scope, created)
        ;(parent ? parent.children : sections).push(created)
        return created
      }
      for (const group of groups.values()) node(group.scope).items = group.items
      const items = [...groups.values()].flatMap(group => group.items)
      const position = items.findIndex(item => item.current)
      return {
        groups: [...groups.values()],
        sections,
        ...(position > 0 ? { previous: items[position - 1] } : {}),
        ...(position !== -1 && position < items.length - 1 ? { next: items[position + 1] } : {}),
        switchers: editionModel.state(current).dimensions,
        editions: editions.length < 2 ? [] : editions.map(document => ({ label: editionLabel(document.identity.dimensions),
          dimensions: document.identity.dimensions, route: document.route, title: document.title, current: document.key === current.key })),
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
    breadcrumbs.push({ scope: node.scope, label: node.label, ...(first && !first.current && { route: first.route }) })
    node = node.children.find(active)
  }
  return breadcrumbs
}

/**
 * What a page's "On this page" list shows: each titled section, then the shallowest headings inside each section
 * (nested one level under a titled section). Deeper headings stay out so the list stays short.
 */
export interface OutlineItem { anchor: string; text: string; level: number }
type Heading = { id: string; text: string; depth: number }
/** Works on compiled documents (headings on artifacts) and manifest entries (headings on sections). */
export function pageOutline(document: { sections: readonly ({ id: string; title?: string } &
  ({ artifacts: readonly { headings?: readonly Heading[] }[] } | { headings?: readonly Heading[] }))[] }): OutlineItem[] {
  return document.sections.flatMap(section => {
    const headings = "artifacts" in section ? section.artifacts.flatMap(artifact => artifact.headings ?? []) : section.headings ?? []
    const top = Math.min(...headings.map(heading => heading.depth))
    const inner = headings.filter(heading => heading.depth === top)
      .map(heading => ({ anchor: heading.id, text: heading.text, level: section.title ? 2 as const : 1 as const }))
    return section.title ? [{ anchor: section.id, text: section.title, level: 1 as const }, ...inner] : inner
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
    if (new Set(group.map(document => document.identity.dimensions.locale)).size < 2) continue
    const links = group.map(document => ({ locale: document.identity.dimensions.locale!, route: document.route }))
      .sort((left, right) => sort(left.locale, right.locale))
    for (const document of group) alternates.set(document.key, links)
  }
  return alternates
}

/** The project file a person edits to change a page: its entry source, never a package template. */
export function editSource(document: { provenance: readonly { source: string; layer?: string; git?: { ownership: "upstream" } }[] }) {
  return document.provenance.find(item => item.layer === "entry" && !item.git && !item.source.startsWith("@"))?.source
}

export function documentParts(document: NavigableDocument & Parameters<typeof pageOutline>[0],
  navigation: ReturnType<typeof createNavigation>, view?: OutlineView) {
  return { navigation: navigation.for(document), outline: view ? semanticOutline(document as OutlineDocument, view) : pageOutline(document) }
}
