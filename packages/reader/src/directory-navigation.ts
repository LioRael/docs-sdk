import { availableForContext } from "./dimension-runtime.js"
import type { Context } from "./semantic.js"

/** Text for every language, or one text per locale such as `{ "en": "Guides", "fr": "Guides pratiques" }`. */
export type LocalizedText = string | Readonly<Record<string, string>>

/**
 * The text for a locale: its exact locale, then its language (`fr-CA` reads `fr`), then `fallback` (the project's
 * default locale), then the first one given. Plain text reads the same in every locale.
 */
export function localizedText(
  text: LocalizedText,
  locale: string | undefined,
  fallback?: string,
): string {
  if (typeof text === "string") return text
  const language = locale?.split("-")[0]
  for (const key of [locale, language, fallback])
    if (key && Object.hasOwn(text, key)) return text[key]!
  return Object.values(text)[0]!
}

/** Section and folder titles resolved for one locale. */
export const localizedTitles = (
  titles: Readonly<Record<string, LocalizedText>> | undefined,
  locale: string | undefined,
  fallback?: string,
) =>
  titles &&
  Object.fromEntries(
    Object.entries(titles).map(([scope, title]) => [scope, localizedText(title, locale, fallback)]),
  )

/** The document fields navigation needs. Both compiled documents and manifest entries satisfy it. */
export interface NavigableDocument {
  key: string
  route: string
  title: string
  navigationHidden?: boolean
  availability?: Context
  identity: { scope: string; id: string; dimensions: Record<string, string> }
}

export interface NavigationItem {
  /** The document entity, shared by all editions. */
  entity: string
  title: string
  route: string
  current: boolean
}
export interface NavigationGroup {
  scope: string
  label: string
  items: NavigationItem[]
}
/**
 * A scope in the navigation tree: its own pages, then the scopes nested in it (`reference/pets` sits under
 * `reference`). `active` marks the scopes on the current page's path. A scope with no pages of its own still appears
 * when scopes nest under it.
 */
export interface NavigationNode {
  scope: string
  label: string
  items: NavigationItem[]
  children: NavigationNode[]
  active: boolean
}
export const scopeLabel = (scope: string) => {
  const text = scope.slice(scope.lastIndexOf("/") + 1).replace(/[-_.]+/g, " ")
  return text.charAt(0).toUpperCase() + text.slice(1)
}
const entityKey = (document: NavigableDocument) =>
  `document:${document.identity.scope}/${document.identity.id}`

/** Index directory order and edition variants once, then select the closest routes for a page. */
export function createDirectoryNavigation<D extends NavigableDocument>(
  documents: readonly D[],
  scopeOf?: (document: D) => string,
) {
  const entities = new Map<string, D[]>()
  for (const document of documents) {
    const key = entityKey(document)
    const editions = entities.get(key)
    if (editions) editions.push(document)
    else entities.set(key, [document])
  }
  return {
    for(current: NavigableDocument, labels?: Record<string, string>, context?: Context) {
      const currentEntity = entityKey(current)
      let here = current.identity.scope
      const shared = (document: NavigableDocument) => {
        let count = 0
        for (const key in document.identity.dimensions)
          if (current.identity.dimensions[key] === document.identity.dimensions[key]) count++
        return count
      }
      const groups = new Map<string, NavigationGroup>()
      let selected: NavigationGroup | undefined
      let position = 0
      for (const [entity, all] of entities) {
        const editions = context
          ? all.filter((page) => availableForContext(page.availability, context))
          : all
        if (!editions.length) continue
        const target =
          editions.length === 1
            ? editions[0]!
            : (editions.find((document) => document.key === current.key) ??
              editions.reduce((best, document) =>
                shared(document) > shared(best) ? document : best,
              ))
        const scope = scopeOf?.(target) ?? target.identity.scope
        if (target.key === current.key) here = scope
        if (target.navigationHidden) continue
        let group = groups.get(scope)
        if (!group)
          groups.set(
            scope,
            (group = { scope, label: labels?.[scope] ?? scopeLabel(scope), items: [] }),
          )
        const isCurrent = entity === currentEntity
        if (isCurrent) {
          selected = group
          position = group.items.length
        }
        group.items.push({ entity, title: target.title, route: target.route, current: isCurrent })
      }
      // Nest groups by scope path, in first-appearance order; a parent appears where its first nested scope does.
      const nodes = new Map<string, NavigationNode>()
      const sections: NavigationNode[] = []
      const node = (scope: string): NavigationNode => {
        const found = nodes.get(scope)
        if (found) return found
        const separator = scope.lastIndexOf("/")
        const parent = separator < 0 ? undefined : node(scope.slice(0, separator))
        const created: NavigationNode = {
          scope,
          label: labels?.[scope] ?? scopeLabel(scope),
          items: [],
          children: [],
          active: here === scope || here.startsWith(`${scope}/`),
        }
        nodes.set(scope, created)
        ;(parent ? parent.children : sections).push(created)
        return created
      }
      const ordered = [...groups.values()]
      for (const group of ordered) node(group.scope).items = group.items
      const index = selected ? ordered.indexOf(selected) : -1
      const previous =
        selected && (selected.items[position - 1] ?? ordered[index - 1]?.items.at(-1))
      const next = selected && (selected.items[position + 1] ?? ordered[index + 1]?.items[0])
      return {
        variants: entities.get(currentEntity) ?? [current],
        groups: ordered,
        sections,
        ...(previous && { previous }),
        ...(next && { next }),
      }
    },
  }
}
