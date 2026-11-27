import type { EditionPolicy } from "./editions.js"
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
/** One value of a dimension: the edition that changes only this dimension, or no route when that edition does not exist. */
export interface EditionChoice {
  value: string
  route?: string
  current: boolean
  /**
   * How the route was found when no edition changes only this dimension: `fallback` is the original in the default
   * locale (named by `fallback`), `entry` is the other version's entry page.
   */
  via?: "fallback" | "entry"
  fallback?: string
}
/**
 * A switcher for one dimension of the current document, as in Lenso Docs: each value links to the edition that
 * keeps the other dimensions, and a value without one is listed without a link.
 */
export interface EditionSwitcher { dimension: string; choices: EditionChoice[] }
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

/** Values sort as people read them: v2 before v10. */
const natural = (left: string, right: string) => left.localeCompare(right, "en", { numeric: true })

const editionKey = (scope: string, id: string, dimensions: Record<string, string>) =>
  `${scope}/${id}@${Object.entries(dimensions).sort(([left], [right]) => sort(left, right)).map(([key, value]) => `${key}=${value}`).join(",")}`

function switchers(editions: readonly NavigableDocument[], current: NavigableDocument, order: readonly string[],
  policy: EditionPolicy, find: (scope: string, id: string, dimensions: Record<string, string>) => NavigableDocument | undefined,
  scopeVersions: readonly string[]): EditionSwitcher[] {
  // Offered locales, or other versions of the section, make a switcher even for a page with one edition.
  const versioned = current.identity.dimensions.version !== undefined && scopeVersions.length > 1
  if (editions.length < 2 && !(policy.locales && current.identity.dimensions.locale) && !versioned) return []
  const rank = (key: string) => { const index = order.indexOf(key); return index === -1 ? order.length : index }
  const dimensions = [...new Set([...editions.flatMap(document => Object.keys(document.identity.dimensions)), ...versioned ? ["version"] : []])]
    .sort((left, right) => rank(left) - rank(right) || sort(left, right))
  const same = (left: Record<string, string>, right: Record<string, string>, except: string) =>
    [...new Set([...Object.keys(left), ...Object.keys(right)])].every(key => key === except || left[key] === right[key])
  const mine = current.identity.dimensions
  const { scope, id } = current.identity
  return dimensions.flatMap(dimension => {
    // Versions are those the section publishes, so a page missing from one can still lead to that version's home;
    // languages are the page's own, plus the ones the project offers.
    const values = [...new Set([...editions.flatMap(document => document.identity.dimensions[dimension] ?? []),
      ...dimension === "locale" && policy.locales ? policy.locales : [], ...dimension === "version" ? scopeVersions : []])].sort(natural)
    if (values.length < 2) return []
    return [{ dimension, choices: values.map((value): EditionChoice => {
      const choice = { value, current: mine[dimension] === value }
      const target = editions.find(document => document.identity.dimensions[dimension] === value && same(document.identity.dimensions, mine, dimension))
      if (target) return { ...choice, route: target.route }
      // A missing translation: the same version's original, when the project falls back to its default locale.
      if (dimension === "locale" && policy.fallbackToDefaultLocale && policy.defaultLocale && value !== policy.defaultLocale) {
        const original = editions.find(document => document.identity.dimensions.locale === policy.defaultLocale && same(document.identity.dimensions, mine, "locale"))
        if (original) return { ...choice, route: original.route, via: "fallback", fallback: policy.defaultLocale }
      }
      // A page missing from another version: that version's entry page, in the reader's other dimensions.
      if (dimension === "version") {
        const home = find(scope, policy.entry ?? "index", { ...mine, version: value })
        if (home && home.identity.id !== id) return { ...choice, route: home.route, via: "entry" }
      }
      return choice
    }) }]
  })
}

export function createNavigation(documents: readonly NavigableDocument[], options: NavigationOptions = {}) {
  const byEdition = new Map(documents.map(document => [editionKey(document.identity.scope, document.identity.id, document.identity.dimensions), document]))
  const find = (scope: string, id: string, dimensions: Record<string, string>) => byEdition.get(editionKey(scope, id, dimensions))
  const versionsOf = new Map<string, Set<string>>()
  for (const document of documents) if (document.identity.dimensions.version !== undefined) {
    const versions = versionsOf.get(document.identity.scope) ?? new Set<string>()
    versions.add(document.identity.dimensions.version)
    versionsOf.set(document.identity.scope, versions)
  }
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
        switchers: switchers(editions, current, options.dimensions ?? ["version", "locale"], options.editions ?? {}, find,
          [...versionsOf.get(current.identity.scope) ?? []]),
        editions: editions.length < 2 ? [] : editions.map(document => ({ label: editionLabel(document.identity.dimensions),
          dimensions: document.identity.dimensions, route: document.route, title: document.title, current: document.key === current.key })),
      }
    },
  }
}

/**
 * What a page's "On this page" list shows: each titled section, then the shallowest headings inside each section
 * (nested one level under a titled section). Deeper headings stay out so the list stays short.
 */
export interface OutlineItem { anchor: string; text: string; level: 1 | 2 }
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
    const key = `${entityKey(document)}@${editionLabel(rest)}|${Object.keys(rest).sort().join(",")}`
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
export function editSource(document: { provenance: readonly { source: string; layer?: string }[] }) {
  return document.provenance.find(item => item.layer === "entry" && !item.source.startsWith("@"))?.source
}
