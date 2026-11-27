import { DocsError, type ReadSource, type Provenance } from "./model.js"
import type { EntityInput, RelationContribution } from "./semantic.js"

export interface ProviderDiagnostic {
  code: string
  severity: "warning" | "error"
  message: string
  source?: string
  line?: number
}
export function isProviderAssetPath(path: string) {
  return typeof path === "string" && !/[\\:?#%\x00-\x1f]/.test(path) && path.split("/").every(part => part && part !== "." && part !== "..")
}

export interface ProviderAsset { path: string; bytes: Uint8Array }
export interface ProviderOutput { relations?: readonly RelationContribution[]; assets?: readonly ProviderAsset[]; entities: readonly EntityInput[]; diagnostics?: readonly ProviderDiagnostic[] }
export interface ContentProvider {
  id: string
  /** Identifies the provider implementation and its configuration. */
  revision: string
  /** Complete required source set. Output must depend only on these bytes and the implementation/configuration revision. */
  inputs?: readonly string[]
  collect(read: ReadSource): ProviderOutput | Promise<ProviderOutput>
}
/** Host-owned, in-memory cache. Holds at most one output per provider ID. */
export type ProviderCache = Map<string, ProviderCacheEntry>
export interface ProviderCacheEntry { key: string; output: ProviderOutput }
/** A host may persist declared provider outputs. Core checks the key again before using a hit. */
export interface ProviderCacheStore {
  get(provider: string, key: string): ProviderCacheEntry | undefined | Promise<ProviderCacheEntry | undefined>
  /** A Map returns itself, a database may return a completion promise. Both are accepted. */
  set(provider: string, entry: ProviderCacheEntry): unknown
}
export interface ProviderReceipt {
  id: string
  revision: string
  inputs: { source: string; revision: string; git?: Provenance["git"] }[]
  diagnostics: readonly ProviderDiagnostic[]
  assets?: { path: string; bytes: number; revision?: string }[]
}

/** Run page-independent providers against one host source reader. Each source is captured once in this run. */
export async function runProviders(providers: readonly ContentProvider[], read: ReadSource, digestAsset?: (bytes: Uint8Array) => string, reuse?: { cache: ProviderCacheStore; hostRevision?: string }) {
  const sources = new Map<string, ReturnType<ReadSource>>()
  const ids = new Set<string>()
  const entities: EntityInput[] = []
  const relations: RelationContribution[] = []
  const receipts: ProviderReceipt[] = []
  const assets = new Map<string, Uint8Array>()
  for (const provider of providers) {
    if (!provider.id || !provider.revision || ids.has(provider.id))
      throw new DocsError("DOCS_PROVIDER_INVALID", "Providers need a distinct ID and a revision.", { source: provider.id })
    ids.add(provider.id)
    const inputs = new Map<string, ProviderReceipt["inputs"][number]>()
    const orderedInputs = () => [...inputs.keys()].sort().map(path => inputs.get(path)!)
    const declared = provider.inputs && new Set(provider.inputs)
    if (declared && (declared.size !== provider.inputs!.length || [...declared].some(path => !path)))
      throw new DocsError("DOCS_PROVIDER_INPUT", "Expected distinct nonempty input paths.", { source: provider.id })
    const readInput: ReadSource = async source => {
      if (declared && !declared.has(source)) throw new DocsError("DOCS_PROVIDER_INPUT", `Undeclared input for ${provider.id}.`, { source })
      let captured = sources.get(source)
      if (!captured) sources.set(source, captured = read(source))
      const file = await captured
      inputs.set(source, { source, revision: file.revision, ...(file.git && { git: { ...file.git } }) })
      return { get text() { return file.text }, revision: file.revision, ...(file.git && { git: { ...file.git } }), ...(file.bytes && { bytes: () => new Uint8Array(file.bytes!()) }) }
    }
    if (declared) await Promise.all([...declared].map(readInput))
    const ordered = orderedInputs()
    const key = declared && reuse ? JSON.stringify([reuse.hostRevision, provider.revision, ordered]) : undefined
    const existing = key ? await reuse!.cache.get(provider.id, key) : undefined
    const reused = existing && existing.key === key
    const result = reused ? structuredClone(existing.output) : await provider.collect(readInput)
    for (const relation of result.relations ?? []) relations.push(relation)
    for (const entity of result.entities) entities.push(entity)
    const emitted = (result.assets ?? []).map(asset => {
      if (!isProviderAssetPath(asset.path) || !(asset.bytes instanceof Uint8Array)) throw new DocsError("DOCS_PROVIDER_ASSET", "Expected a relative asset path and bytes.", { source: provider.id })
      if (assets.has(asset.path)) throw new DocsError("DOCS_PROVIDER_ASSET", `Duplicate provider asset ${asset.path}.`, { source: provider.id })
      const bytes = new Uint8Array(asset.bytes)
      assets.set(asset.path, bytes)
      return { path: asset.path, bytes: bytes.byteLength, ...(digestAsset && { revision: digestAsset(bytes) }) }
    }).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
    if (key && !reused) await reuse!.cache.set(provider.id, { key, output: structuredClone(result) })
    receipts.push({ ...(emitted.length ? { assets: emitted } : {}), id: provider.id, revision: provider.revision, inputs: declared ? ordered : orderedInputs(),
      diagnostics: result.diagnostics ?? [] })
  }
  return { entities, relations, receipts, assets }
}
