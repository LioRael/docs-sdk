import { canonicalJson, DocsError, nav, type NavigationDefinition, type PageInput } from "@docs-sdk-dev/core"
import type { SourceCollection, SourceInstance } from "@docs-sdk-dev/core/authoring"
import { matchesFields } from "@docs-sdk-dev/reader/collection"
import type { SourceView } from "./config.js"
import type { sourceSession } from "./source-session.js"

export function isSourceView(value: unknown): value is SourceView {
  return typeof value === "object" && value !== null && "id" in value && typeof value.id === "string"
    && "resolve" in value && typeof value.resolve === "function" && "from" in value
    && (typeof value.from === "function" || typeof value.from === "object" && value.from !== null && "from" in value.from)
}

/** Retain the source's document identity when the same source is placed in multiple views. */
export function viewCollections(views: readonly SourceView[], configured: readonly SourceCollection<any>[]) {
  const scopes = new Map<SourceInstance<any>, string>()
  for (const collection of configured) {
    for (const source of typeof collection.from === "function" ? [collection.from] : collection.from)
      if (!scopes.has(source)) scopes.set(source, collection.scope ?? collection.id)
  }
  return views.map(view => {
    const parent = typeof view.from === "function" ? undefined : view.from
    const source = typeof view.from === "function" ? view.from : undefined
    const scope = parent ? parent.scope ?? parent.id : scopes.get(source!) ?? source!.documentScope ?? source!.sourceId ?? view.id
    if (source) scopes.set(source, scope)
    const base = parent?.where
    const where = base && view.where ? (data: Record<string, unknown>) =>
      (typeof base === "function" ? base(data) : matchesFields(data, base)) && matchesFields(data, view.where!) : view.where ?? base
    return { ...parent, id: "view/" + view.id, scope, from: parent?.from ?? source!, where, sortBy: view.sortBy ?? parent?.sortBy }
  })
}

export async function placeSourceViews(session: ReturnType<typeof sourceSession>, views: readonly SourceView[],
  placements: readonly SourceCollection<any>[], direct: Awaited<ReturnType<typeof session.collect>>) {
  const navigation: Record<string, NavigationDefinition[]> = Object.create(null)
  const key = (page: PageInput) => canonicalJson([page.scope, page.id, page.dimensions ?? {}])
  const pages = new Map(direct.pages.map(page => [key(page), page]))
  for (const [i, placement] of placements.entries()) {
    const view = views[i]!
    const links = new Map<string, NavigationDefinition>()
    const output = await session.collect([placement])
    for (const page of output.pages) {
      const identity = key(page)
      const prior = pages.get(identity)
      if (prior && canonicalJson(prior) !== canonicalJson(page))
        throw new DocsError("DOCS_SOURCE_CONFLICT", "Different view sources claim the same document.", { source: page.file })
      if (!prior) {
        pages.set(identity, page)
        direct.pages.push(page)
      }
      const ref = page.scope + "/" + page.id
      links.set(ref, nav.document(ref))
    }
    for (const [path, bytes] of output.assets) {
      const previous = direct.assets.get(path)
      if (previous && !Buffer.from(previous).equals(bytes)) throw new DocsError("DOCS_SOURCE_ASSET", "Conflicting source view asset.", { source: path })
      direct.assets.set(path, bytes)
    }
    direct.entities.push(...output.entities)
    if (placement.template) for (const record of await session.select(placement)) {
      const ref = placement.scope + "/" + record.id
      links.set(ref, nav.document(ref))
    }
    navigation[view.id] = [...links.values()]
  }
  return navigation
}
