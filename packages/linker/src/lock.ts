import { canonicalJson } from "@docs-sdk-dev/reader"
import type { OverlayReceipt } from "@docs-sdk-dev/reader/composition"
import { discoverDocumentation, type DiscoveryOptions } from "@docs-sdk-dev/reader/node"
import { resolveModuleImports, type ImportReceipt } from "./imports.js"

export interface DocumentationSelection {
  packages?: readonly string[]
  /** Receipts from successfully composing the host's overlays against the current release. */
  overlays?: Readonly<Record<string, OverlayReceipt>>
}
export interface DocumentationLock {
  schemaVersion: 1
  packages: { name: string; version: string; inventoryRevision: string; imports?: ImportReceipt }[]
  overlays: Record<string, OverlayReceipt>
}
type LockOptions = DiscoveryOptions & { context?: Record<string, string> }
/** Return a JSON lock only when every requested input can be resolved at this location. */
export async function captureDocumentationLock(
  directory: string,
  selection: DocumentationSelection,
  options: LockOptions = {},
) {
  const gaps: { subject: string; reason: string }[] = []
  const lock: DocumentationLock = {
    schemaVersion: 1,
    packages: [],
    overlays: structuredClone(selection.overlays ?? {}),
  }
  for (const name of [...new Set(selection.packages)].sort()) {
    const doc = await discoverDocumentation(directory, name, options)
    if (doc.status !== "opened") gaps.push({ subject: name, reason: doc.status })
    else if (Object.keys(doc.imports ?? {}).length) {
      const imports = await resolveModuleImports(doc, options)
      if (imports.status === "unresolved")
        gaps.push(...imports.gaps.map((gap) => ({ subject: gap.package, reason: gap.reason })))
      else
        lock.packages.push({
          ...doc.software,
          inventoryRevision: doc.inventoryRevision,
          imports: imports.receipt,
        })
    } else lock.packages.push({ ...doc.software, inventoryRevision: doc.inventoryRevision })
  }
  return gaps.length ? { status: "unresolved" as const, gaps } : { status: "locked" as const, lock }
}

/** Select the actual project independently of the lock file. */
export async function verifyDocumentationLock(
  directory: string,
  expected: DocumentationLock,
  selection: DocumentationSelection,
  options: LockOptions = {},
) {
  if (expected?.schemaVersion !== 1) throw new Error("Unsupported documentation lock.")
  const current = await captureDocumentationLock(directory, selection, options)
  if (current.status === "unresolved") return current
  const fields = (["packages", "overlays"] as const).filter(
    (field) => canonicalJson(current.lock[field]) !== canonicalJson(expected[field]),
  )
  return fields.length
    ? { status: "stale" as const, fields, current: current.lock }
    : { status: "verified" as const, lock: current.lock }
}
