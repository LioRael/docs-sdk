import { DocsError, type ReadSource } from "./model.js"
import type { EntityInput } from "./semantic.js"

export interface ProviderDiagnostic {
  code: string
  severity: "warning" | "error"
  message: string
  source?: string
  line?: number
}
export interface ProviderOutput { entities: readonly EntityInput[]; diagnostics?: readonly ProviderDiagnostic[] }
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
}

/** Run page-independent providers against one host source reader. Each source is captured once in this run. */
export async function runProviders(providers: readonly ContentProvider[], read: ReadSource) {
  const sources = new Map<string, ReturnType<ReadSource>>()
  const ids = new Set<string>()
  const entities: EntityInput[] = []
  const receipts: ProviderReceipt[] = []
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
      return { text: file.text, revision: file.revision }
    })
    for (const entity of result.entities) entities.push(entity)
    receipts.push({ id: provider.id, revision: provider.revision, inputs: [...inputs.keys()].sort().map(source => ({ source, revision: inputs.get(source)! })),
      diagnostics: result.diagnostics ?? [] })
  }
  return { entities, receipts }
}
