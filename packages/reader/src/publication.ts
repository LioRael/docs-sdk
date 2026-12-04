import type { Provenance } from "./model.js"

export interface SourceDiagnostic {
  code: string
  severity: "warning" | "error"
  message: string
  source?: string
  line?: number
}
export const sourceOutputKinds = ["records", "facts", "relations", "assets", "diagnostics"] as const
export interface SourceDeclaration {
  outputs: readonly (typeof sourceOutputKinds)[number][]
  entityTypes?: readonly string[]
  runtime?: string
  credentialNames?: readonly string[]
}

export type SourceRole = "toolchain" | "project" | "projection"
export type CodeSearchPolicy = "include" | "exclude"

/** Producer-side evidence, excluding raw record values and credential values. */
export interface SourceReceipt {
  adapter: string
  implementationRevision?: string
  declaration?: SourceDeclaration
  scope: string
  consumers: string[]
  reads: { path: string; revision: string; git?: Provenance["git"] }[]
  missing: string[]
  globs: { pattern: string; exclude: readonly string[]; members: readonly string[] }[]
  selectionRevision?: string
  appliedSelection?: readonly "where"[]
  accessRevision?: string
  upstream?: { source: string; revision: string }[]
  fileInventoryRevision?: string
  facts?: { variant: string; revision: string }[]
  assets?: { path: string; bytes: number; revision: string }[]
  diagnostics?: readonly SourceDiagnostic[]
  records: { id: string; context: Record<string, string>; revision: string }[]
}
