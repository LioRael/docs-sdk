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
  const text = (scope.split("/").at(-1) ?? scope).replace(/[-_.]+/g, " ")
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
  const order = [...entities]
  return {
    for(current: NavigableDocument, labels?: Record<string, string>) {
      const currentEntity = entityKey(current)
      let here = current.identity.scope
      const shared = (document: NavigableDocument) => {
        let count = 0
        for (const key in document.identity.dimensions)
          if (current.identity.dimensions[key] === document.identity.dimensions[key]) count++
        return count
      }
      const groups = new Map<string, NavigationGroup>()
      let selection: { group: NavigationGroup; position: number } | undefined
      for (const [entity, editions] of order) {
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
        if (isCurrent) selection = { group, position: group.items.length }
        group.items.push({ entity, title: target.title, route: target.route, current: isCurrent })
      }
      // Nest groups by scope path, in first-appearance order; a parent appears where its first nested scope does.
      const nodes = new Map<string, NavigationNode>()
      const sections: NavigationNode[] = []
      const node = (scope: string): NavigationNode => {
        const found = nodes.get(scope)
        if (found) return found
        const parent = scope.includes("/")
          ? node(scope.slice(0, scope.lastIndexOf("/")))
          : undefined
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
      let previous: NavigationItem | undefined
      let next: NavigationItem | undefined
      if (selection) {
        const { group, position } = selection
        const groupIndex = ordered.indexOf(group)
        previous = position > 0 ? group.items[position - 1] : ordered[groupIndex - 1]?.items.at(-1)
        next = group.items[position + 1] ?? ordered[groupIndex + 1]?.items[0]
      }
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
