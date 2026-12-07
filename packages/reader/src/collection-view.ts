import type { ListBlock } from "./content-schema.js"
import type { LocalizedText } from "./directory-navigation.js"
import { DocsError, type Provenance } from "./model.js"
import type { ViewPlacement } from "./composition.js"
import { resolveContext, variantId, type Context } from "./semantic.js"

/** One source-owned edition of a record. Revisions cover metadata and content read by the view. */
export interface CollectionRecord<Value> {
  id: string
  context?: Context
  priority?: number
  revision: string
  value: Value
  provenance?: readonly Provenance[]
}

export interface CollectionQueryHost<Value> {
  /** Project the selected record under host authority. Omit a denied record entirely. */
  project?(record: Readonly<CollectionRecord<Value>>): { value: Value } | undefined
}

export interface CollectionQuery<Value> {
  context?: Context
  filter?: (value: Value) => boolean
  compare?: (left: Value, right: Value) => number
  groupBy?: (value: Value) => string | readonly string[]
  offset?: number
  limit?: number
}

/** Group an already selected page. Preserve first-seen group order and item order within each group. */
export function groupCollectionItems<Item>(
  items: readonly Item[],
  keysFor: (item: Item) => string | readonly string[],
) {
  const groups = new Map<string, Item[]>()
  for (const item of items) {
    const keys = keysFor(item)
    for (const key of typeof keys === "string" ? [keys] : new Set(keys)) {
      let group = groups.get(key)
      if (!group) groups.set(key, (group = []))
      group.push(item)
    }
  }
  return Array.from(groups, ([key, items]) => ({ key, items }))
}

/** Resolve editions before filtering. Sort by record ID on ties so paging survives input reordering. */
export function queryCollection<Value>(
  records: Iterable<CollectionRecord<Value>>,
  query: CollectionQuery<Value> = {},
  host: CollectionQueryHost<Value> = {},
) {
  const { context = {}, offset = 0, limit } = query
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    (limit !== undefined && (!Number.isSafeInteger(limit) || limit < 0))
  )
    throw new DocsError(
      "DOCS_QUERY_RANGE",
      "Collection offset and limit must be non-negative safe integers.",
    )
  const editions = new Map<
    string,
    { context: Context; priority?: number; record: CollectionRecord<Value> }[]
  >()
  for (const record of records) {
    let list = editions.get(record.id)
    if (!list) editions.set(record.id, (list = []))
    list.push({ record, context: record.context ?? {}, priority: record.priority })
  }
  const matches: CollectionRecord<Value>[] = []
  for (const [id, variants] of editions) {
    const result = resolveContext(variants, context)
    if (result.status === "ambiguous")
      throw new DocsError("DOCS_QUERY_AMBIGUOUS", `Ambiguous editions of ${id}.`)
    if (result.status !== "exact") continue
    const { record } = result.value
    const projection = host.project ? host.project(record) : { value: record.value }
    if (!projection || (query.filter && !query.filter(projection.value))) continue
    matches.push({ ...record, value: projection.value })
  }
  matches.sort(
    (a, b) => query.compare?.(a.value, b.value) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  )
  const page = matches.slice(offset, limit === undefined ? undefined : offset + limit)
  const items = page.map((record) => ({
    id: record.id,
    variant: variantId(record.id, record.context),
    value: record.value,
    revision: record.revision,
    provenance: record.provenance ?? [],
  }))
  const { groupBy } = query
  return {
    total: matches.length,
    items,
    groups: groupBy ? groupCollectionItems(items, (item) => groupBy(item.value)) : [],
  }
}

/** Compare two executions of the same query. Re-execution also discovers records outside the previous read set. */
export function diffCollectionViews<Value>(
  before: ReturnType<typeof queryCollection<Value>>,
  after: ReturnType<typeof queryCollection<Value>>,
) {
  const positions = (view: typeof before) => {
    const memberships = new Map<string, Set<string>>()
    for (const group of view.groups)
      for (const item of group.items) {
        let keys = memberships.get(item.id)
        if (!keys) memberships.set(item.id, (keys = new Set()))
        keys.add(group.key)
      }
    return new Map(
      view.items.map((item, index) => [item.id, { item, index, groups: memberships.get(item.id) }]),
    )
  }
  const old = positions(before)
  const next = positions(after)
  const added: string[] = [],
    removed: string[] = [],
    updated: string[] = [],
    moved: string[] = []
  for (const [id, current] of next) {
    const previous = old.get(id)
    if (!previous) {
      added.push(id)
      continue
    }
    if (
      previous.item.variant !== current.item.variant ||
      previous.item.revision !== current.item.revision
    )
      updated.push(id)
    if (
      previous.index !== current.index ||
      previous.groups?.size !== current.groups?.size ||
      (current.groups && [...current.groups].some((key) => !previous.groups?.has(key)))
    )
      moved.push(id)
  }
  for (const id of old.keys()) if (!next.has(id)) removed.push(id)
  return { added, removed, updated, moved, totalChange: after.total - before.total }
}

// A host can place the same query at different routes without changing record identities.
export interface QueryView<Value> extends ViewPlacement {
  query: CollectionQuery<Value>
  link?: (record: { id: string; value: Value; variant: string }) => { href: string; title: string }
}

export function resolveQueryView<Value>(
  view: QueryView<Value>,
  records: Iterable<CollectionRecord<Value>>,
  host?: CollectionQueryHost<Value>,
) {
  const selection = queryCollection(records, view.query, host)
  const link = view.link
  const navigation = link
    ? selection.items.map((item) => ({ id: item.id, variant: item.variant, ...link(item) }))
    : []
  const list: ListBlock = {
    type: "list",
    ordered: false,
    items: navigation.map((link) => ({
      blocks: [
        {
          type: "paragraph",
          children: [
            { type: "link", url: link.href, children: [{ type: "text", value: link.title }] },
          ],
        },
      ],
    })),
  }
  const content = { schemaVersion: 1 as const, blocks: navigation.length ? [list] : [] }
  return { placement: { id: view.id, route: view.route }, selection, navigation, content }
}

type FieldOf<Value, Kind> = Extract<
  { [Key in keyof Value]-?: Value[Key] extends Kind ? Key : never }[keyof Value],
  string
>
type Scalar = string | number | boolean | null

/** Portable record predicates use only own scalar fields. A producer can send the same terms to an adapter. */
export type FieldSelection = Readonly<Record<string, string | number | boolean | null>>
export function matchesFields(value: unknown, fields: Readonly<Record<string, unknown>>): boolean {
  return Object.entries(fields).every(
    ([key, expected]) =>
      typeof value === "object" &&
      value !== null &&
      Object.hasOwn(value, key) &&
      (value as Record<string, unknown>)[key] === expected,
  )
}

/** Bind a named record source to a placed view using the ordinary edition, paging and dependency rules. */
export type QueryDefinition<Value extends object, From = string> = ViewPlacement & {
  dimensionDefinitions?: import("./dimensions.js").DimensionDefinitions
  from: From
  content?: never
  title?: LocalizedText
  where?: Partial<Pick<Value, FieldOf<Value, Scalar>>>
  sortBy?: FieldOf<Value, string | number>
  groupBy?: FieldOf<Value, string | readonly string[]>
  link?: QueryView<Value>["link"]
}

type SourceData<From> = From extends { kind: "docs-source"; load(...args: any[]): infer Output }
  ? Awaited<Output> extends { records?: readonly (infer Row)[] }
    ? Extract<Row, { data: object }>["data"]
    : never
  : From extends { from: infer Source }
    ? SourceData<Source>
    : From extends readonly (infer Source)[]
      ? SourceData<Source>
      : never

type InferredQueryDefinition<Value extends object, From> = Omit<
  QueryDefinition<Value, From>,
  "id"
> & {
  id?: string
}

type ViewSource = { kind: "docs-source" }

/** Query captured records from a Source or a Source-backed collection. */
export function defineSourceView<
  From extends ViewSource | { from: ViewSource | readonly ViewSource[] },
>(definition: InferredQueryDefinition<SourceData<From>, From>) {
  return queryView<SourceData<From>, From, typeof definition>(definition)
}

/** @deprecated Compose document content in an authored document. */
export function defineView<
  const Definition extends {
    id?: string
    route?: string
    from?: never
    content: readonly unknown[]
  },
>(definition: Definition): Definition
export function defineView<Value extends object>(
  definition: QueryDefinition<Value>,
): ReturnType<typeof queryView<Value, string, QueryDefinition<Value>>>
export function defineView<From extends object>(
  definition: QueryDefinition<SourceData<From>, From>,
): ReturnType<typeof queryView<SourceData<From>, From, QueryDefinition<SourceData<From>, From>>>
export function defineView<From extends object>(
  definition: InferredQueryDefinition<SourceData<From>, From>,
): ReturnType<
  typeof queryView<SourceData<From>, From, InferredQueryDefinition<SourceData<From>, From>>
>
export function defineView(
  definition: { id?: string; content: readonly unknown[] } | { id?: string; from: unknown },
): unknown {
  if ("content" in definition) {
    if ("from" in definition)
      throw new DocsError(
        "DOCS_QUERY_SOURCE",
        "A view declares either a source query or composed content.",
      )
    return definition
  }
  return queryView<object, unknown, typeof definition>(definition)
}

function queryView<
  Value extends object,
  From,
  Definition extends InferredQueryDefinition<Value, From>,
>(definition: Definition) {
  const { from, where, sortBy, groupBy, ...view } = definition
  return {
    ...definition,
    resolve(
      this: { id?: string } | void,
      sources: ReadonlyMap<From, Iterable<CollectionRecord<Value>>>,
      page: Pick<CollectionQuery<Value>, "offset" | "limit" | "context"> = {},
      host?: CollectionQueryHost<Value>,
    ) {
      const id = definition.id ?? this?.id
      if (!id)
        throw new DocsError(
          "DOCS_QUERY_SOURCE",
          "Supply a view ID when resolving outside project discovery.",
        )
      const records = sources.get(from)
      if (!records)
        throw new DocsError("DOCS_QUERY_SOURCE", "Missing collection source " + from + ".")
      return resolveQueryView<Value>(
        {
          ...view,
          id,
          query: {
            ...page,
            filter: where && ((value) => matchesFields(value, where)),
            compare:
              sortBy && ((a, b) => (a[sortBy] < b[sortBy] ? -1 : a[sortBy] > b[sortBy] ? 1 : 0)),
            groupBy: groupBy && ((value) => value[groupBy] as string | readonly string[]),
          },
        },
        records,
        host,
      )
    },
  }
}
