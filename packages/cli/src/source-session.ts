import { posix } from "node:path"
import { canonicalJson, DocsError, type EntityInput, type PageInput, type ReadSource } from "@docs-sdk-dev/core"
import type { SourceCollection, SourceContext, SourceInstance, SourceRecord } from "@docs-sdk-dev/core/authoring"

/** One capture and one project authority. Distinct configured instances have independent results. */
export function sourceSession(read: ReadSource, files: readonly string[], readDeclaration?: SourceContext["readDeclaration"], collections: readonly SourceCollection<any>[] = []) {
  const results = new Map<SourceInstance<any>, { scope: string; records: Promise<readonly SourceRecord<any>[]> }>()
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
  function load(source: SourceInstance<any>, scope: string) {
    const existing = results.get(source)
    if (existing) return existing
    const children = new Set<SourceInstance<any>>()
    dependencies.set(source, children)
    const context: SourceContext = { scope, read, files, readDeclaration,
      resolveSource(child) {
        if (dependsOn(child, source)) throw new DocsError("DOCS_SOURCE_CYCLE", "Source dependency cycle from " +
          (source.sourceId ?? scope) + " to " + (child.sourceId ?? scope) + ".", { source: source.sourceId ?? scope })
        children.add(child)
        return load(child, child.sourceId ?? scope).records
      },
      glob: (pattern, options) => files.filter(path => posix.matchesGlob(path, pattern)
        && !options?.exclude?.some(exclude => posix.matchesGlob(path, exclude))).sort(),
      async stat(path) { return fileSet.has(path) ? { revision: (await read(path)).revision } : undefined },
    }
    const result = { scope, records: Promise.resolve().then(() => source(context)) }
    results.set(source, result)
    return result
  }
  async function select(collection: SourceCollection<any>) {
    const scope = collection.scope ?? collection.id
    const sources = typeof collection.from === "function" ? [collection.from] : collection.from
    const groups = await Promise.all(sources.map(async source => {
      const placements = scopes.get(source)
      const sourceScope = placements && placements.size > 1 ? source.sourceId ?? [...placements].sort()[0]! : scope
      const loaded = load(source, sourceScope)
      return (await loaded.records).map(record => {
        const document = record.document
        return document ? { ...record, originScope: loaded.scope, document: { ...document, scope: document.scope === loaded.scope ? scope
          : document.scope.startsWith(loaded.scope + "/") ? scope + document.scope.slice(loaded.scope.length) : document.scope } } : { ...record, originScope: loaded.scope }
      })
    }))
    const seen = new Set<string>()
    const records = groups.flat().filter(record => {
      const where = collection.where
      return !where || (typeof where === "function" ? where(record.data) : Object.entries(where)
        .every(([key, value]) => record.data && Object.hasOwn(record.data, key) && record.data[key] === value))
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
  return { select, collect }
}
