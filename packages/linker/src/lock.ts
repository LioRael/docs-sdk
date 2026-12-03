import { canonicalJson } from "@docs-sdk-dev/reader"
import type { OverlayReceipt } from "@docs-sdk-dev/reader/composition"
import { discoverDocumentation } from "@docs-sdk-dev/reader/node"
import { resolveModuleImports, type ImportReceipt } from "./imports.js"
import { resolveIntegration, type IntegrationLock, type LinkOptions } from "./index.js"

export interface DocumentationSelection {
  packages?: readonly string[]
  intents?: readonly string[]
  /** Receipts from successfully composing the host's overlays against the current release. */
  overlays?: Readonly<Record<string, OverlayReceipt>>
}
export interface DocumentationLock {
  schemaVersion: 1
  packages: { name: string; version: string; inventoryRevision: string; imports?: ImportReceipt }[]
  integrations: Record<string, IntegrationLock>
  overlays: Record<string, OverlayReceipt>
}
type LockOptions = Partial<LinkOptions>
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
    integrations: Object.create(null),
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
  for (const intent of [...new Set(selection.intents)].sort()) {
    const integration = await resolveIntegration(directory, intent, {
      ...options,
      providers: options.providers ?? [],
    })
    if (integration.status !== "exact") gaps.push({ subject: intent, reason: integration.status })
    else lock.integrations[intent] = integration.lock
  }
  return gaps.length ? { status: "unresolved" as const, gaps } : { status: "locked" as const, lock }
}

/** Authorize providers and select the actual project independently of the lock file. */
export async function verifyDocumentationLock(
  directory: string,
  expected: DocumentationLock,
  selection: DocumentationSelection,
  options: LockOptions = {},
) {
  if (expected?.schemaVersion !== 1) throw new Error("Unsupported documentation lock.")
  const current = await captureDocumentationLock(directory, selection, options)
  if (current.status === "unresolved") return current
  const fields = (["packages", "integrations", "overlays"] as const).filter(
    (field) => canonicalJson(current.lock[field]) !== canonicalJson(expected[field]),
  )
  return fields.length
    ? { status: "stale" as const, fields, current: current.lock }
    : { status: "verified" as const, lock: current.lock }
}
