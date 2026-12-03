import type { EntityType } from "./semantic.js"
import type { Provenance } from "./model.js"

export interface ProviderDiagnostic {
  code: string
  severity: "warning" | "error"
  message: string
  source?: string
  line?: number
}
export const providerOutputKinds = ["entities", "relations", "assets", "diagnostics"] as const
export type ProviderOutputKind = (typeof providerOutputKinds)[number]

export interface ProviderDeclaration {
  outputs: readonly ProviderOutputKind[]
  entityTypes?: readonly EntityType[]
  /** Runtime used by the implementation, such as `node`. */
  runtime?: string
  /** Names of host-supplied credentials. Values stay with the host. */
  credentialNames?: readonly string[]
}

export interface ProviderReceipt {
  facts?: { variant: string; revision: string }[]
  id: string
  revision: string
  declaration?: ProviderDeclaration & { refresh: "captured-inputs" | "per-run" }
  inputs: { source: string; revision: string; git?: Provenance["git"] }[]
  diagnostics: readonly ProviderDiagnostic[]
  assets?: { path: string; bytes: number; revision?: string }[]
}

export type SourceRole = "toolchain" | "project" | "projection"
export type CodeSearchPolicy = "include" | "exclude"
