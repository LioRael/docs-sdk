import { readingContext, openPinnedReader, type PublicationHost } from "./document-reader.js"
import { DocsError } from "./model.js"
import { doc } from "./references.js"
import type { CollectionRecord } from "./collection-view.js"
import type { createSemanticLoader } from "./reader.js"
import { resolveContext, type Context, type EntityType } from "./semantic.js"
import type { createSearch, SearchIndex } from "./search.js"

export async function openDocs({ revision, host }: { revision: string; host: PublicationHost }) {
  const pinned = await openPinnedReader(revision, host)
  let index: Promise<ReturnType<typeof createSearch>> | undefined
  let facts: Promise<ReturnType<typeof createSemanticLoader>> | undefined
  async function semantic() {
    const pointer = pinned.manifest.semantic
    if (!pointer) return undefined
    facts ??= import("./reader.js").then(({ createSemanticLoader }) => createSemanticLoader(pointer, pinned.readText))
      .catch(error => { facts = undefined; throw error })
    return facts
  }
  function scoped(requested: Context) {
    const context = readingContext(pinned.manifest.preferences, requested)
    async function read(ref: string | ReturnType<typeof doc>, options?: { section?: string; fallback?: Context }) {
      const target = typeof ref === "string" ? doc(ref) : ref
      const section = options?.section ?? target.section
      let result = pinned.reader.resolveCompatible({ ...target, dimensions: context })
      const fallback = result.status === "unsupported-context" && options?.fallback !== undefined
      if (fallback) result = pinned.reader.resolveCompatible({ ...target, dimensions: { ...context, ...options.fallback } })
      if (result.status === "ambiguous") return result
      if (result.status === "unsupported-context") return { status: "unavailable" as const, available: result.available }
      if (result.status === "not-found") return { status: "missing" as const }
      const value = await pinned.reader.read(result.value.identity, section)
      if (!value) return { status: "missing" as const }
      return { status: fallback ? "fallback" as const : "exact" as const, value, identity: result.value.identity, revision }
    }
    return {
      revision, read, manifest: pinned.manifest, readText: pinned.readText, reader: pinned.reader,
      async resolve(id: string, dimensions: Context = {}) {
        const loader = await semantic()
        return loader ? loader.resolve(id, { ...context, ...dimensions }) : { status: "not-found" as const }
      },
      withContext(dimensions: Context) { return scoped({ ...context, ...dimensions }) },
      async compose(refs: readonly (string | ReturnType<typeof doc>)[]) {
        return Promise.all(refs.map(ref => read(ref)))
      },
      async entities<Value>(type: EntityType, project: (data: unknown, id: string) => Value, subjectPrefix = "") {
        const records: CollectionRecord<Value>[] = []
        const loader = await semantic()
        if (!loader) return records
        for await (const entity of loader.entities({ type, subjectPrefix })) {
          const selected = resolveContext(entity.variants, context)
          if (selected.status === "ambiguous") throw new DocsError("DOCS_QUERY_AMBIGUOUS", "Ambiguous editions of " + entity.id + ".")
          if (selected.status !== "exact") continue
          const variant = selected.value
          records.push({ id: entity.id, context: variant.context,
            revision: variant.revision, provenance: variant.provenance, value: project(variant.data, entity.id) })
        }
        return records
      },
      async search(query: string) {
        const pointer = pinned.manifest.search
        if (!pointer || !query.trim()) return []
        index ??= Promise.all([import("./search.js"), pinned.readText(pointer.path)])
          .then(([engine, raw]) => engine.createSearch(JSON.parse(raw) as SearchIndex))
          .catch(error => { index = undefined; throw error })
        return (await index).query(query, { context }).results
      },
    }
  }
  return scoped({})
}
