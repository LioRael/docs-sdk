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
export interface EditionLink { label: string; dimensions: Record<string, string>; route: string; title: string; current: boolean }
export interface Navigation { groups: NavigationGroup[]; editions: EditionLink[] }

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
  options: { labels?: Record<string, string> } = {}): Navigation {
  const entityKey = (document: NavigableDocument) => `document:${document.identity.scope}/${document.identity.id}`
  const shared = (document: NavigableDocument) => Object.entries(document.identity.dimensions)
    .filter(([key, value]) => current.identity.dimensions[key] === value).length
  const entities = new Map<string, NavigableDocument[]>()
  for (const document of documents) entities.set(entityKey(document), [...entities.get(entityKey(document)) ?? [], document])

  const groups = new Map<string, NavigationGroup>()
  for (const [entity, editions] of entities) {
    const target = editions.find(document => document.key === current.key)
      ?? editions.reduce((best, document) => shared(document) > shared(best) ? document : best)
    const scope = target.identity.scope
    let group = groups.get(scope)
    if (!group) groups.set(scope, group = { scope, label: options.labels?.[scope] ?? scopeLabel(scope), items: [] })
    group.items.push({ entity, title: target.title, route: target.route, current: entity === entityKey(current) })
  }
  const editions = entities.get(entityKey(current)) ?? [current]
  return {
    groups: [...groups.values()],
    editions: editions.length < 2 ? [] : editions.map(document => ({ label: editionLabel(document.identity.dimensions),
      dimensions: document.identity.dimensions, route: document.route, title: document.title, current: document.key === current.key })),
  }
}
