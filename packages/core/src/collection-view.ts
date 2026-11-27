import { DocsError, type Provenance } from "./model.js"
import { resolveContext, variantId, type Context } from "./semantic.js"

/** One source-owned edition of a record. Revisions cover metadata and content read by the view. */
export interface CollectionRecord<Value> {
  id: string
  context?: Context
  revision: string
  value: Value
  provenance?: readonly Provenance[]
}

export interface CollectionQuery<Value> {
  context?: Context
  filter?: (value: Value) => boolean
  compare?: (left: Value, right: Value) => number
  groupBy?: (value: Value) => string
  offset?: number
  limit?: number
}

/** Resolve editions before filtering. Sort by record ID on ties so paging survives input reordering. */
export function queryCollection<Value>(records: Iterable<CollectionRecord<Value>>, query: CollectionQuery<Value> = {}) {
  const { context = {}, offset = 0, limit } = query
  if (!Number.isSafeInteger(offset) || offset < 0 || limit !== undefined && (!Number.isSafeInteger(limit) || limit < 0))
    throw new DocsError("DOCS_QUERY_RANGE", "Collection offset and limit must be non-negative safe integers.")
  const editions = new Map<string, { context: Context; record: CollectionRecord<Value> }[]>()
  for (const record of records) {
    let list = editions.get(record.id)
    if (!list) editions.set(record.id, list = [])
    list.push({ record, context: record.context ?? {} })
  }
  const matches: CollectionRecord<Value>[] = []
  for (const [id, variants] of editions) {
    const result = resolveContext(variants, context)
    if (result.status === "ambiguous") throw new DocsError("DOCS_QUERY_AMBIGUOUS", `Ambiguous editions of ${id}.`)
    if (result.status !== "exact") continue
    const { record } = result.value
    if (!query.filter || query.filter(record.value)) matches.push(record)
  }
  matches.sort((a, b) => query.compare?.(a.value, b.value) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const page = matches.slice(offset, limit === undefined ? undefined : offset + limit)
  const items = page.map(record => ({ id: record.id, variant: variantId(record.id, record.context), value: record.value,
    revision: record.revision, provenance: record.provenance ?? [] }))
  const groups = new Map<string, typeof items>()
  if (query.groupBy) for (const item of items) {
    const key = query.groupBy(item.value)
    let group = groups.get(key)
    if (!group) groups.set(key, group = [])
    group.push(item)
  }
  return { total: matches.length, items, groups: Array.from(groups, ([key, items]) => ({ key, items })) }
}

/** Compare two executions of the same query. Re-execution also discovers records outside the previous read set. */
export function diffCollectionViews<Value>(before: ReturnType<typeof queryCollection<Value>>, after: ReturnType<typeof queryCollection<Value>>) {
  const positions = (view: typeof before) => {
    const groups = new Map(view.groups.flatMap(group => group.items.map(item => [item.id, group.key] as const)))
    return new Map(view.items.map((item, index) => [item.id, { item, index, group: groups.get(item.id) }]))
  }
  const old = positions(before)
  const next = positions(after)
  const added: string[] = [], removed: string[] = [], updated: string[] = [], moved: string[] = []
  for (const [id, current] of next) {
    const previous = old.get(id)
    if (!previous) { added.push(id); continue }
    if (previous.item.variant !== current.item.variant || previous.item.revision !== current.item.revision) updated.push(id)
    if (previous.index !== current.index || previous.group !== current.group) moved.push(id)
  }
  for (const id of old.keys()) if (!next.has(id)) removed.push(id)
  return { added, removed, updated, moved, totalChange: after.total - before.total }
}
