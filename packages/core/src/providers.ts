import { DocsError, type ReadSource } from "./model.js"
import type { EntityInput } from "./semantic.js"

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
export interface ProviderOutput { assets?: readonly ProviderAsset[]; entities: readonly EntityInput[]; diagnostics?: readonly ProviderDiagnostic[] }
export interface ContentProvider {
  id: string
  /** Identifies the provider implementation and its configuration. */
  revision: string
  collect(read: ReadSource): ProviderOutput | Promise<ProviderOutput>
}
export interface ProviderReceipt {
  id: string
  revision: string
  inputs: { source: string; revision: string }[]
  diagnostics: readonly ProviderDiagnostic[]
  assets?: { path: string; bytes: number; revision?: string }[]
}

/** Run page-independent providers against one host source reader. Each source is captured once in this run. */
export async function runProviders(providers: readonly ContentProvider[], read: ReadSource, digestAsset?: (bytes: Uint8Array) => string) {
  const sources = new Map<string, ReturnType<ReadSource>>()
  const ids = new Set<string>()
  const entities: EntityInput[] = []
  const receipts: ProviderReceipt[] = []
  const assets = new Map<string, Uint8Array>()
  for (const provider of providers) {
    if (!provider.id || !provider.revision || ids.has(provider.id))
      throw new DocsError("DOCS_PROVIDER_INVALID", "Providers need a distinct ID and a revision.", { source: provider.id })
    ids.add(provider.id)
    const inputs = new Map<string, string>()
    const result = await provider.collect(async source => {
      let captured = sources.get(source)
      if (!captured) sources.set(source, captured = read(source))
      const file = await captured
      inputs.set(source, file.revision)
      return { get text() { return file.text }, revision: file.revision, ...(file.bytes && { bytes: () => new Uint8Array(file.bytes!()) }) }
    })
    for (const entity of result.entities) entities.push(entity)
    const emitted = (result.assets ?? []).map(asset => {
      if (!isProviderAssetPath(asset.path) || !(asset.bytes instanceof Uint8Array)) throw new DocsError("DOCS_PROVIDER_ASSET", "Expected a relative asset path and bytes.", { source: provider.id })
      if (assets.has(asset.path)) throw new DocsError("DOCS_PROVIDER_ASSET", `Duplicate provider asset ${asset.path}.`, { source: provider.id })
      const bytes = new Uint8Array(asset.bytes)
      assets.set(asset.path, bytes)
      return { path: asset.path, bytes: bytes.byteLength, ...(digestAsset && { revision: digestAsset(bytes) }) }
    }).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
    receipts.push({ ...(emitted.length ? { assets: emitted } : {}), id: provider.id, revision: provider.revision, inputs: [...inputs.keys()].sort().map(source => ({ source, revision: inputs.get(source)! })),
      diagnostics: result.diagnostics ?? [] })
  }
  return { entities, receipts, assets }
}
