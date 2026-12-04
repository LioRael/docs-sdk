import type { SourceReceipt, SourceOutput } from "@docs-sdk-dev/core/sources"

export interface CachedSource {
  output: SourceOutput<any>
  reads: Map<string, string>
  inputMetadata: Map<string, string>
  missing: Set<string>
  declarations: Map<string, string | undefined>
  globs: SourceReceipt["globs"]
  files?: string
  upstream?: readonly { source: string; scope: string; explicitScope: boolean; revision: string }[]
}

/** A successful build replaces one generation. Concurrent or abandoned builds never share pending writes. */
export interface SourceCacheStore {
  get(key: string): CachedSource | undefined | Promise<CachedSource | undefined>
  save(entries: ReadonlyMap<string, CachedSource>): void | Promise<void>
}

export function createSourceCache(store?: SourceCacheStore) {
  let generation = 0,
    hits = 0,
    loads = 0
  let saving: Promise<void> | undefined
  let committed = new Map<string, CachedSource>()
  return {
    stats: () => ({ hits, loads }),
    begin() {
      const token = ++generation
      const previous = committed,
        next = new Map<string, CachedSource>()
      let reused = 0,
        extracted = 0
      return {
        get: (key: string) => previous.get(key) ?? store?.get(key),
        save(key: string, value: CachedSource, hit: boolean) {
          next.set(key, value)
          if (hit) reused++
          else extracted++
        },
        commit() {
          if (token !== generation) return
          generation++
          committed = next
          hits += reused
          loads += extracted
          if (!store) return
          const staged = saving
            ? saving.catch(() => undefined).then(() => store.save(next))
            : Promise.resolve().then(() => store.save(next))
          saving = staged
          return staged
        },
      }
    },
  }
}
export type SourceCacheTransaction = ReturnType<ReturnType<typeof createSourceCache>["begin"]>
export interface SourceReuse {
  cache: SourceCacheTransaction
  hostRevision: string
}
