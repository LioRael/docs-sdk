import {
  canonicalJson,
  matchesEntityPin,
  type OpenDocumentModule,
  type ReadDocumentExport,
} from "@docs-sdk-dev/reader"
import { compareDocumentExports, discoverDocumentation } from "@docs-sdk-dev/reader/node"

export interface InstalledSnapshot {
  fromDirectory: string
  version: string
  inventoryRevision: string
}

export interface UsageEvidence {
  /** Complete only for the specified inspection's supported references and input files. */
  complete: boolean
  uses: { source: string; line: number; role: "source" | "example" }[]
  unchecked: string[]
}
export type UpgradeInspection = (baseline: {
  directory: string
  publication: OpenDocumentModule
  context: Record<string, string>
}) => Promise<Record<string, UsageEvidence>>

export interface UpgradeOptions {
  software: string
  before: InstalledSnapshot
  after: InstalledSnapshot
  context?: Record<string, string>
  migrationExport?: string
  examples?: string[]
  inspect?: UpgradeInspection
  projectRoot?: string
  remoteBases?: string[]
}

export interface UpgradeReport {
  software: string
  before: InstalledSnapshot
  after: InstalledSnapshot
  context: Record<string, string>
  changes: {
    name: string
    reason:
      | "added"
      | ReturnType<typeof compareDocumentExports>[number]["reason"]
      | "content-changed"
      | "fact-changed"
      | "unchecked-context"
      | "stale-reference"
    relevance: "related" | "unchecked" | "unrelated-in-checked-scope"
    documents: Awaited<ReturnType<OpenDocumentModule["consumersOf"]>>
    staleReferences: Awaited<ReturnType<OpenDocumentModule["consumersOf"]>>
    evidence?: UsageEvidence
    previous: ReadDocumentExport
    current: ReadDocumentExport
  }[]
  removedEditions: { name: string; context: Record<string, string> }[]
  migration?: ReadDocumentExport
  examples: { name: string; result: ReadDocumentExport }[]
}

/** Review two specific installed versions and documentation pins. Coverage is limited to the named exports and inspection scope. */
export async function reviewDocumentationUpgrade(options: UpgradeOptions): Promise<UpgradeReport> {
  const context = options.context ?? {}
  async function open(snapshot: InstalledSnapshot) {
    const result = await discoverDocumentation(snapshot.fromDirectory, options.software, options)
    if (result.status !== "opened")
      throw new Error(`Cannot review ${options.software}@${snapshot.version}: ${result.status}.`)
    if (
      result.software.version !== snapshot.version ||
      result.inventoryRevision !== snapshot.inventoryRevision
    )
      throw new Error(
        `Installed software or documentation differs from the requested snapshot of ${options.software}@${snapshot.version}.`,
      )
    return result
  }
  const [before, after] = await Promise.all([open(options.before), open(options.after)])
  const inspected = options.inspect
    ? await options.inspect({ directory: before.directory, publication: before, context })
    : undefined
  const changes: UpgradeReport["changes"] = []
  const interfaceChanges = new Map(
    compareDocumentExports(
      { schemaVersion: 1, software: before.software, exports: before.exports },
      { schemaVersion: 1, software: after.software, exports: after.exports },
    ).map((change) => [change.name, change.reason]),
  )
  const removedEditions: UpgradeReport["removedEditions"] = []
  const keys = new Set([...Object.keys(before.exports), ...Object.keys(after.exports)])
  for (const name of [...keys].sort()) {
    if (Object.hasOwn(before.exports, name) && Object.hasOwn(after.exports, name)) {
      const previousContexts = await before.exportContexts(name)
      const candidateContexts = new Set((await after.exportContexts(name)).map(canonicalJson))
      for (const context of previousContexts)
        if (!candidateContexts.has(canonicalJson(context))) removedEditions.push({ name, context })
    }
    const [previous, current] = await Promise.all([
      before.readExport(name, context),
      after.readExport(name, context),
    ])
    const changed =
      interfaceChanges.get(name) ??
      (Object.hasOwn(before.exports, name) ? difference(previous, current) : "added")
    const evidence = inspected && Object.hasOwn(inspected, name) ? inspected[name] : undefined
    const staleReferences =
      current.status === "exact" && current.kind === "entity"
        ? (await after.consumersOf(name, context)).filter(
            (source) => source.expectedPin && !matchesEntityPin(source.expectedPin, current.value),
          )
        : []
    const reason = changed ?? (staleReferences.length ? "stale-reference" : undefined)
    if (!reason) continue
    const documents = await before.consumersOf(name, context)
    const relevance =
      staleReferences.length || documents.length || evidence?.uses.length
        ? "related"
        : reason === "unchecked-context" || !evidence?.complete
          ? "unchecked"
          : "unrelated-in-checked-scope"
    changes.push({
      name,
      reason,
      relevance,
      documents,
      staleReferences,
      evidence,
      previous,
      current,
    })
  }
  const migration = options.migrationExport
    ? await after.readExport(options.migrationExport, context)
    : undefined
  const examples = []
  for (const name of options.examples ?? [])
    examples.push({ name, result: await after.readExport(name, context) })
  const snapshot = ({ fromDirectory, version, inventoryRevision }: InstalledSnapshot) => ({
    fromDirectory,
    version,
    inventoryRevision,
  })
  return {
    software: options.software,
    before: snapshot(options.before),
    after: snapshot(options.after),
    context,
    changes,
    removedEditions,
    migration,
    examples,
  }
}

function difference(previous: ReadDocumentExport, current: ReadDocumentExport) {
  if (
    !["exact", "not-found"].includes(previous.status) ||
    !["exact", "not-found"].includes(current.status)
  )
    return "unchecked-context"
  if (previous.status !== "exact") return current.status === "exact" ? "added" : undefined
  if (current.status !== "exact") return "removed"
  if (previous.kind !== current.kind) return "export-kind-changed"
  if (previous.kind === "markdown" && current.kind === "markdown")
    return previous.value.markdown === current.value.markdown ? undefined : "content-changed"
  if (previous.kind === "entity" && current.kind === "entity")
    return canonicalJson(previous.value.data) === canonicalJson(current.value.data) &&
      previous.entity.split(":")[0] === current.entity.split(":")[0] &&
      canonicalJson(previous.value.externalReferences ?? []) ===
        canonicalJson(current.value.externalReferences ?? [])
      ? undefined
      : "fact-changed"
}
