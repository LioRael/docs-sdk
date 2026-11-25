import type { Context, Relation, SemanticEntity, SemanticIndex } from "./semantic.js"
import { variantId } from "./semantic.js"

/** Source path → the entity variants whose provenance names it. Derived from the semantic index, never maintained by hand. */
export interface SourceIndex {
  schemaVersion: 1
  sources: Record<string, { revisions: string[]; variants: string[] }>
}

/**
 * Files whose change cannot be attributed to individual entities. `toolchain` (lockfile, package manifest) and `project`
 * (the project definition, which can change any document) invalidate everything; `projection` (such as a stylesheet)
 * changes rendered output but no facts.
 */
export type SourceRole = "toolchain" | "project" | "projection"
export interface FileChange { path: string; change: "modified" | "added" | "removed" }

export interface ImpactReport {
  coverage: "complete" | "conservative"
  /** rebuild-all when any change could affect documents the index cannot name. */
  recommendation: "none" | "rebuild-affected" | "rebuild-all"
  changes: (FileChange & {
    attribution: SourceRole | "dependants" | "unknown-effect" | "no-dependants"
    dependants: number
  })[]
  documents: { entity: string; variant: string; context: Context; title?: string; route?: string; sections: string[]; causes: string[] }[]
  entities: Record<string, string[]>
}

/** Minimal read interface. Both createSemanticReader and createSemanticLoader satisfy it. */
export interface ImpactSemantics {
  entity(id: string): SemanticEntity | null | Promise<SemanticEntity | null>
  relations(id: string, options: { direction: "in" }): Relation[] | Promise<Relation[]>
}

const sort = (left: string, right: string) => left < right ? -1 : left > right ? 1 : 0
const compatible = (left: Context | undefined, right: Context | undefined) => !left || !right
  || Object.entries(left).every(([key, value]) => !(key in right) || right[key] === value)
const entityOf = (variant: string) => variant.split("@")[0]!

export function buildSourceIndex(index: SemanticIndex): SourceIndex {
  const sources = new Map<string, { revisions: Set<string>; variants: Set<string> }>()
  for (const entity of index.entities) {
    for (const variant of entity.variants) {
      for (const item of variant.provenance) {
        let entry = sources.get(item.source)
        if (!entry) sources.set(item.source, entry = { revisions: new Set(), variants: new Set() })
        if (item.revision) entry.revisions.add(item.revision)
        entry.variants.add(variant.variantId)
      }
    }
  }
  return { schemaVersion: 1, sources: Object.fromEntries([...sources].sort(([left], [right]) => sort(left, right))
    .map(([path, entry]) => [path, { revisions: [...entry.revisions].sort(), variants: [...entry.variants].sort() }])) }
}

/** Patterns for files that code can import. An unattributed change to one of them may affect anything. */
const code = /\.(?:[cm]?[jt]sx?|json)$/

/**
 * Explain which documents, sections and entities a set of file changes affects. Seeds are the variants whose
 * provenance names a changed file; impact then flows backwards along derivedFrom (a fact changed, so what was
 * generated from it changed) and contains (a part changed, so its whole changed), matching edition contexts so a
 * French fragment does not mark the English page. The report is explainable: every document lists its causes.
 */
export async function analyzeImpact(options: {
  changes: readonly FileChange[]
  sources: SourceIndex
  roles?: Record<string, SourceRole>
  semantic: ImpactSemantics
}): Promise<ImpactReport> {
  const roles = options.roles ?? {}
  const affected = new Map<string, { entity: SemanticEntity; context: Context; causes: Set<string> }>()
  const queue: string[] = []
  const entities = new Map<string, SemanticEntity | null>()
  const load = async (id: string) => {
    if (!entities.has(id)) entities.set(id, await options.semantic.entity(id))
    return entities.get(id)!
  }
  async function mark(entity: SemanticEntity, context: Context, causes: Iterable<string>) {
    const id = variantId(entity.id, context)
    let entry = affected.get(id)
    if (!entry) affected.set(id, entry = { entity, context, causes: new Set() })
    const before = entry.causes.size
    for (const cause of causes) entry.causes.add(cause)
    if (entry.causes.size > before) queue.push(id)
  }

  const changes: ImpactReport["changes"] = []
  for (const change of [...options.changes].sort((left, right) => sort(left.path, right.path))) {
    const role = roles[change.path]
    const seeds = Object.hasOwn(options.sources.sources, change.path) ? options.sources.sources[change.path]!.variants : []
    const attribution = role ?? (seeds.length ? "dependants" : code.test(change.path) && change.change !== "removed"
      ? "unknown-effect" : "no-dependants")
    changes.push({ ...change, attribution, dependants: seeds.length })
    for (const seed of seeds) {
      const entity = await load(entityOf(seed))
      const variant = entity?.variants.find(item => item.variantId === seed)
      if (entity && variant) await mark(entity, variant.context, [change.path])
    }
  }

  while (queue.length) {
    const current = affected.get(queue.shift()!)!
    for (const relation of await options.semantic.relations(current.entity.id, { direction: "in" })) {
      if ((relation.type !== "derivedFrom" && relation.type !== "contains") || !compatible(relation.context, current.context)) continue
      const source = await load(relation.source)
      for (const variant of source?.variants ?? []) {
        if (compatible(variant.context, relation.context ?? current.context)) await mark(source!, variant.context, current.causes)
      }
    }
  }

  // Section IDs are `section:<document path>#<section>`; group them under their document variant in one pass.
  const sections = new Map<string, string[]>()
  for (const entry of affected.values()) {
    if (entry.entity.type !== "section") continue
    const [path, section] = entry.entity.id.slice("section:".length).split("#") as [string, string]
    const owner = variantId(`document:${path}`, entry.context)
    sections.set(owner, [...sections.get(owner) ?? [], section])
  }
  const documents: ImpactReport["documents"] = []
  const grouped: Record<string, string[]> = {}
  for (const [id, entry] of affected) {
    if (entry.entity.type === "document") {
      const variant = entry.entity.variants.find(item => item.variantId === id)!
      const data = variant.data as { title?: string; route?: string }
      documents.push({ entity: entry.entity.id, variant: id, context: entry.context, title: data.title, route: data.route,
        sections: (sections.get(id) ?? []).sort(), causes: [...entry.causes].sort() })
    } else if (entry.entity.type !== "section") (grouped[entry.entity.type] ??= []).push(id)
  }
  const global = changes.some(change => ["toolchain", "project", "unknown-effect"].includes(change.attribution))
  return {
    coverage: global ? "conservative" : "complete",
    recommendation: global ? "rebuild-all" : documents.length || changes.some(change => change.attribution === "projection")
      ? "rebuild-affected" : "none",
    changes,
    documents: documents.sort((left, right) => sort(left.variant, right.variant)),
    entities: Object.fromEntries(Object.entries(grouped).sort(([left], [right]) => sort(left, right))
      .map(([type, ids]) => [type, ids.sort()])),
  }
}
