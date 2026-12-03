import semver from "semver"
import {
  documentEntityId,
  sectionEntityId,
  type ExternalReference,
  type OpenDocumentModule,
  type ReadDocumentExport,
} from "@docs-sdk-dev/reader"
import { createDocumentationResolver, type DiscoveryOptions } from "@docs-sdk-dev/reader/node"

type InstalledModule = OpenDocumentModule & { directory: string }
type ImportOptions = DiscoveryOptions & { context?: Record<string, string> }
export interface ImportReceipt {
  /** Index zero is the requested module. Separate positions can represent different physical installs of one release. */
  modules: { name: string; version: string; inventoryRevision: string }[]
  bindings: {
    from: number
    alias: string
    to: number
    export: string
    reference: ExternalReference
  }[]
}
export interface ImportGap {
  from: number
  alias: string
  package: string
  export: string
  reason: string
  wanted: string
  actual?: string
  cycle?: number[]
}
export type LinkedImports = {
  status: "exact" | "unresolved"
  receipt: ImportReceipt
  gaps: ImportGap[]
  values: {
    from: number
    alias: string
    content: Extract<ReadDocumentExport, { status: "exact" }>
  }[]
}

/** Link named imports from each importing software installation. Nothing in a publication runs as code. */
export async function resolveModuleImports(
  root: InstalledModule,
  options: ImportOptions = {},
): Promise<LinkedImports> {
  const receipt: ImportReceipt = { modules: [], bindings: [] }
  const gaps: ImportGap[] = [],
    values: LinkedImports["values"] = []
  const discovered = new Map<string, number>()
  const active = new Set<number>(),
    visited = new Set<number>()
  const context = options.context ?? {}
  function register(module: InstalledModule) {
    const index = receipt.modules.length
    discovered.set(module.directory, index)
    receipt.modules.push({ ...module.software, inventoryRevision: module.inventoryRevision })
    return index
  }

  async function visit(module: InstalledModule, from: number) {
    visited.add(from)
    active.add(from)
    const resolver = createDocumentationResolver(module.directory, options)
    for (const alias of Object.keys(module.imports ?? {}).sort()) {
      const target = module.imports![alias]!
      const origin = {
        from,
        alias,
        package: target.package,
        export: target.export,
        wanted: target.version,
      }
      if (!semver.validRange(target.version)) {
        gaps.push({ ...origin, reason: "invalid-version-range" })
        continue
      }
      const installed = await resolver.find(target.package)
      if (!installed) {
        gaps.push({ ...origin, reason: "package-missing" })
        continue
      }
      if (!semver.satisfies(installed.manifest.version, target.version)) {
        gaps.push({ ...origin, reason: "version-conflict", actual: installed.manifest.version })
        continue
      }
      const next = await resolver.open(target.package)
      if (next.status !== "opened") {
        gaps.push({ ...origin, reason: next.status })
        continue
      }
      const known = discovered.get(next.directory)
      const to = known ?? register(next)
      if (receipt.modules[to]!.inventoryRevision !== next.inventoryRevision) {
        gaps.push({ ...origin, reason: "installation-changed" })
        continue
      }
      if (active.has(to)) {
        gaps.push({ ...origin, reason: "cycle", cycle: [...active, to] })
        continue
      }
      const content = await next.readExport(target.export, context)
      if (content.status !== "exact") {
        gaps.push({ ...origin, reason: content.status })
        continue
      }
      const exported = next.exports[target.export]!
      const entity =
        "entity" in exported
          ? exported.entity
          : exported.section === undefined
            ? documentEntityId(exported)
            : sectionEntityId(exported, exported.section)
      const reference: ExternalReference = {
        project: next.software.name,
        inventoryRevision: next.inventoryRevision,
        entity,
        context: content.kind === "entity" ? content.value.context : content.identity.dimensions,
      }
      receipt.bindings.push({ from, alias, to, export: target.export, reference })
      values.push({ from, alias, content })
      if (!visited.has(to)) await visit(next, to)
    }
    active.delete(from)
  }
  await visit(root, register(root))
  return { status: gaps.length ? "unresolved" : "exact", receipt, gaps, values }
}
