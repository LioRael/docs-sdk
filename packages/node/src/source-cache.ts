import { deserialize, serialize } from "node:v8"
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

export interface DeclarationExtraction {
  value: unknown
  inputs: ReadonlyMap<string, string | undefined>
}

/** A successful build replaces one generation. Concurrent or abandoned builds never share pending writes. */
export interface SourceCacheStore {
  get(key: string): CachedSource | undefined | Promise<CachedSource | undefined>
  save(entries: ReadonlyMap<string, CachedSource>): void | Promise<void>
}

export function createSourceCache(store?: SourceCacheStore) {
  return createSourceCacheForHost({ store })
}

export function createSourceCacheForHost({
  store,
  declarationRoot,
}:
  | { store?: SourceCacheStore; declarationRoot?: never }
  | { store?: never; declarationRoot?: string }) {
  // Only projects with installed declaration providers pay for the compiler fingerprint.
  async function open(root: string) {
    const { openBuildCache } = await import("./projection-cache.js")
    return openBuildCache(
      root,
      "declarations",
      (value): value is string => typeof value === "string",
    )
  }
  let disk: ReturnType<typeof open> | undefined
  async function persist(root: string, entries: Map<string, DeclarationExtraction>) {
    const target = await (disk ??= open(root))
    if (!target) return
    for (const [key, entry] of entries) {
      try {
        target.cache.set(key, serialize(entry).toString("base64"))
      } catch {
        // A value too large for the serializer remains usable in memory.
      }
    }
    await target.save()
  }
  let generation = 0,
    hits = 0,
    loads = 0
  let saving: Promise<void> | undefined
  let committed = new Map<string, CachedSource>()
  let declarations = new Map<string, DeclarationExtraction>()
  return {
    stats: () => ({ hits, loads }),
    begin() {
      const token = ++generation
      const previous = committed,
        next = new Map<string, CachedSource>()
      const capturedDeclarations = declarations
      const nextDeclarations = new Map<string, DeclarationExtraction>()
      const writes = new Map<string, DeclarationExtraction>()
      let reused = 0,
        extracted = 0
      return {
        get: (key: string) => previous.get(key) ?? store?.get(key),
        getDeclaration(key: string) {
          return capturedDeclarations.get(key)
        },
        async loadDeclaration(persistentKey: string) {
          if (!declarationRoot) return
          const encoded = (await (disk ??= open(declarationRoot)))?.cache.get(persistentKey)
          if (!encoded) return
          try {
            const entry: unknown = deserialize(Buffer.from(encoded, "base64"))
            if (
              entry &&
              typeof entry === "object" &&
              "value" in entry &&
              "inputs" in entry &&
              entry.inputs instanceof Map &&
              [...entry.inputs].every(
                ([path, revision]) =>
                  typeof path === "string" &&
                  (revision === undefined || typeof revision === "string"),
              )
            )
              return { value: entry.value, inputs: entry.inputs as Map<string, string | undefined> }
          } catch {
            // Re-extract when the serialized value cannot be decoded.
          }
        },
        saveDeclaration(key: string, extraction: DeclarationExtraction, persistentKey?: string) {
          nextDeclarations.set(key, extraction)
          if (declarationRoot && persistentKey) writes.set(persistentKey, extraction)
        },
        save(key: string, value: CachedSource, hit: boolean) {
          next.set(key, value)
          if (hit) reused++
          else extracted++
        },
        commit() {
          if (token !== generation) return
          generation++
          committed = next
          declarations = nextDeclarations
          hits += reused
          loads += extracted
          if (declarationRoot && writes.size) return persist(declarationRoot, writes)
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
  declarationScope?: string
}
