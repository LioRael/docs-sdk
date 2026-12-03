import type { SourceRecord } from "@docs-sdk-dev/core/authoring"
import type { SourceLoadReceipt } from "./source-session.js"

export interface CachedSource {
  records: readonly SourceRecord<any>[]
  reads: Map<string, string>
  inputMetadata: Map<string, string>
  missing: Set<string>
  declarations: Map<string, string | undefined>
  providerInputs?: Map<string, string>
  globs: SourceLoadReceipt["globs"]
  files?: string
}

/** A successful build replaces one generation. Concurrent or abandoned builds never share pending writes. */
export function createSourceCache() {
  let generation = 0,
    hits = 0,
    loads = 0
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
        get: (key: string) => previous.get(key),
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
