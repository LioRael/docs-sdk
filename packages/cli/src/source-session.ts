import { createHash } from "node:crypto"
import { matchesFields, type FieldSelection } from "@docs-sdk-dev/reader/collection"
import { posix } from "node:path"
import { canonicalJson, DocsError, type EntityInput, type PageInput, type ReadSource } from "@docs-sdk-dev/core"
import type { SourceCollection, SourceContext, SourceInstance, SourceRecord } from "@docs-sdk-dev/core/authoring"

/** Producer-side evidence, excluding raw record values and credential values. */
export interface SourceLoadReceipt {
  adapter: string
  scope: string
  consumers: string[]
  reads: { path: string; revision: string }[]
  missing: string[]
  globs: { pattern: string; exclude: readonly string[]; members: readonly string[] }[]
  selectionRevision?: string
  fileInventoryRevision?: string
  records: { id: string; context: Record<string, string>; revision: string }[]
}
const fingerprint = (value: unknown) => createHash("sha256").update(canonicalJson(value)).digest("hex")

/** One capture and one project authority. Distinct configured instances have independent results. */
export function sourceSession(read: ReadSource, files: readonly string[], readDeclaration?: SourceContext["readDeclaration"], collections: readonly SourceCollection<any>[] = [], observe = false) {
  const receipts: SourceLoadReceipt[] = []
  type Loaded = { scope: string; records: Promise<readonly SourceRecord<any>[]> }
  const results = new Map<SourceInstance<any>, Map<string, Loaded>>()
  const dependencies = new Map<SourceInstance<any>, Set<SourceInstance<any>>>()
  function dependsOn(source: SourceInstance<any>, target: SourceInstance<any>, visited = new Set<SourceInstance<any>>()): boolean {
    if (source === target) return true
    if (visited.has(source)) return false
    visited.add(source)
    return [...dependencies.get(source) ?? []].some(child => dependsOn(child, target, visited))
  }
  const fileSet = new Set(files)
  const scopes = new Map<SourceInstance<any>, Set<string>>()
  for (const collection of collections) {
    for (const source of typeof collection.from === "function" ? [collection.from] : collection.from) {
      const values = scopes.get(source) ?? new Set()
      values.add(collection.scope ?? collection.id)
      scopes.set(source, values)
    }
  }
  function load(source: SourceInstance<any>, scope: string, selection?: FieldSelection) {
    const key = canonicalJson(selection ?? null)
    const queries = results.get(source) ?? new Map<string, Loaded>()
    results.set(source, queries)
    const existing = queries.get(key)
    if (existing) return existing
    const children = dependencies.get(source) ?? new Set<SourceInstance<any>>()
    dependencies.set(source, children)
    const observed = new Map<string, string>(), missing = new Set<string>()
    const globs = new Map<string, SourceLoadReceipt["globs"][number]>()
    const receipt: SourceLoadReceipt = { adapter: source.sourceId ?? scope, scope, ...(selection && { selectionRevision: fingerprint(selection) }), consumers: [...scopes.get(source) ?? []].sort(), reads: [], missing: [], globs: [], records: [] }
    if (observe) receipts.push(receipt)
    const captureRead: ReadSource = async path => {
      const value = await read(path)
      observed.set(path, value.revision)
      return value
    }
    const context: SourceContext = { scope, selection, read: observe ? captureRead : read,
      get files() { if (observe) receipt.fileInventoryRevision ??= fingerprint(files); return files },
      readDeclaration: !observe ? readDeclaration : readDeclaration && (path => {
        const value = readDeclaration(path)
        if (value) observed.set(path, value.revision)
        else missing.add(path)
        return value
      }),
      resolveSource(child) {
        if (dependsOn(child, source)) throw new DocsError("DOCS_SOURCE_CYCLE", "Source dependency cycle from " +
          (source.sourceId ?? scope) + " to " + (child.sourceId ?? scope) + ".", { source: source.sourceId ?? scope })
        children.add(child)
        return load(child, child.sourceId ?? scope).records
      },
      glob(pattern, options) {
        const exclude = options?.exclude ?? []
        const members = files.filter(path => posix.matchesGlob(path, pattern) && !exclude.some(rule => posix.matchesGlob(path, rule))).sort()
        if (observe) globs.set(canonicalJson([pattern, exclude]), { pattern, exclude, members: [...members] })
        return members
      },
      async stat(path) {
        if (fileSet.has(path)) return { revision: (await context.read(path)).revision }
        if (observe) missing.add(path)
        return undefined
      },
    }
    const result = { scope, records: Promise.resolve().then(() => source(context)).then(records => {
      if (!observe) return records
      receipt.reads = [...observed.keys()].sort().map(path => ({ path, revision: observed.get(path)! }))
      receipt.missing = [...missing].sort()
      receipt.globs = [...globs.keys()].sort().map(key => globs.get(key)!)
      receipt.records = records.map(record => ({ id: record.id, context: record.dimensions ?? {}, revision: fingerprint(record) }))
      return records
    }) }
    queries.set(key, result)
    return result
  }
  async function select(collection: SourceCollection<any>) {
    const scope = collection.scope ?? collection.id
    const sources = typeof collection.from === "function" ? [collection.from] : collection.from
    const groups = await Promise.all(sources.map(async source => {
      const placements = scopes.get(source)
      const sourceScope = placements && placements.size > 1 ? source.sourceId ?? [...placements].sort()[0]! : scope
      // Differently filtered placements share one complete extraction. Nested dependencies always request all records.
      const terms = collection.where
      const push = source.acceptsSelection && placements?.size === 1 && terms && typeof terms === "object" &&
        Object.values(terms).every(value => value === null || ["string", "number", "boolean"].includes(typeof value))
      const loaded = load(source, sourceScope, push ? terms as FieldSelection : undefined)
      return (await loaded.records).map(record => {
        const document = record.document
        return document ? { ...record, originScope: loaded.scope, document: { ...document, scope: document.scope === loaded.scope ? scope
          : document.scope.startsWith(loaded.scope + "/") ? scope + document.scope.slice(loaded.scope.length) : document.scope } } : { ...record, originScope: loaded.scope }
      })
    }))
    const seen = new Set<string>()
    const records = groups.flat().filter(record => {
      const where = collection.where
      return !where || (typeof where === "function" ? where(record.data) : matchesFields(record.data, where))
    })
    for (const record of records) {
      const key = canonicalJson([record.document?.scope ?? scope, record.id, record.dimensions ?? {}])
      if (seen.has(key)) throw new DocsError("DOCS_SOURCE_CONFLICT", "Duplicate source record: " + key, { source: record.source ?? collection.id })
      seen.add(key)
    }
    const sort = collection.sortBy
    if (sort) records.sort((a,b) => {
      const left = a.data?.[sort], right = b.data?.[sort]
      if (typeof left !== typeof right || typeof left !== "string" && typeof left !== "number")
        throw new DocsError("DOCS_SOURCE_INVALID", "Sort field must contain comparable strings or numbers.", { source: collection.id, field: sort })
      return left < right ? -1 : left > right ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0
    })
    return records
  }
  async function collect(collections: readonly SourceCollection<any>[], publishMembership = true) {
    const pages: PageInput[] = [], entities: EntityInput[] = []
    for (const collection of collections) {
      const members = new Map<string, { type: "contains"; target: string; context?: Record<string, string>; order: number }>()
      const selected = await select(collection)
      for (const record of selected) {
        if (record.document) pages.push(record.document)
        const contributed: EntityInput[] = [...record.entities ?? []]
        if (contributed.length) entities.push(...contributed)
        else if (!record.document && "data" in record) {
          const path = record.source ?? collection.source
          const fact: EntityInput = { id: "record:" + record.originScope + "/" + record.id, type: "record", context: record.dimensions,
            data: record.data, provenance: [...path ? [{ source: path, revision: (await read(path)).revision }] : [], ...record.provenance ?? []] }
          entities.push(fact)
          contributed.push(fact)
        }
        if (!record.document) for (const fact of contributed) {
          const key = canonicalJson([fact.id, fact.context ?? {}])
          if (!members.has(key)) members.set(key, { type: "contains", target: fact.id, context: fact.context, order: members.size })
        }
      }
      if (publishMembership && (members.size || !selected.length)) entities.push({ id: "catalog:" + collection.id, type: "catalog",
        data: { collection: collection.id }, provenance: [{ source: collection.source ?? "docs.config.ts" }], relations: [...members.values()] })
    }
    return { pages, entities }
  }
  return { select, collect, receipts }
}
