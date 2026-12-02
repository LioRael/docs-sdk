import { openPinnedReader, type PublicationHost } from "./document-reader.js"
import { doc } from "./references.js"
import type { Context } from "./semantic.js"
import type { createSearch, SearchIndex } from "./search.js"

export async function openDocs({ revision, host }: { revision: string; host: PublicationHost }) {
  const pinned = await openPinnedReader(revision, host)
  let index: Promise<ReturnType<typeof createSearch>> | undefined
  function scoped(context: Context) {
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
      revision, read,
      withContext(dimensions: Context) { return scoped({ ...context, ...dimensions }) },
      async compose(refs: readonly (string | ReturnType<typeof doc>)[]) {
        return Promise.all(refs.map(ref => read(ref)))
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
