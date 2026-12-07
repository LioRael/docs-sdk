import type { NavigableDocument, NavigationGroup, NavigationNode } from "./directory-navigation.js"

export const scopeLabel = (scope: string) => {
  const text = scope.slice(scope.lastIndexOf("/") + 1).replace(/[-_.]+/g, " ")
  return text.charAt(0).toUpperCase() + text.slice(1)
}
export const entityKey = (document: NavigableDocument) =>
  `document:${document.identity.scope}/${document.identity.id}`

export function indexDirectory<D extends NavigableDocument>(documents: readonly D[]) {
  const entities = new Map<string, D[]>()
  for (const document of documents) {
    const key = entityKey(document)
    const editions = entities.get(key)
    if (editions) editions.push(document)
    else entities.set(key, [document])
  }
  return entities
}

export function selectDirectory<D extends NavigableDocument>(
  entities: ReadonlyMap<string, D[]>,
  current: NavigableDocument,
  labels?: Record<string, string>,
  scopeOf?: (document: D) => string,
  include?: (document: D) => boolean,
) {
  const currentEntity = entityKey(current)
  let here = current.identity.scope
  const shared = (document: NavigableDocument) => {
    let count = 0
    for (const key in document.identity.dimensions)
      if (current.identity.dimensions[key] === document.identity.dimensions[key]) count++
    return count
  }
  const groups = new Map<string, NavigationGroup>()
  for (const [entity, all] of entities) {
    let target: D | undefined
    for (const document of all) {
      if (include && !include(document)) continue
      if (document.key === current.key) {
        target = document
        break
      }
      if (!target || shared(document) > shared(target)) target = document
    }
    if (!target) continue
    const scope = scopeOf?.(target) ?? target.identity.scope
    if (target.key === current.key) here = scope
    if (target.navigationHidden) continue
    let group = groups.get(scope)
    if (!group)
      groups.set(scope, (group = { scope, label: labels?.[scope] ?? scopeLabel(scope), items: [] }))
    const isCurrent = entity === currentEntity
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
  return { groups: ordered, sections }
}
