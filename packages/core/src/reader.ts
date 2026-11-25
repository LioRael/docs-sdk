import type { Document, Identity, Provenance } from "./model.js"
import type { Context, EntityVariant, Relation, RelationType, SemanticEntity, SemanticIndex } from "./semantic.js"

export interface Manifest {
  schemaVersion: 1
  buildRevision: string
  documents: {
    key: string
    identity: Document["identity"]
    route: string
    title: string
    mode: Document["mode"]
    template?: Document["template"]
    provenance: Provenance[]
    markdown: string
    sections: { id: string; title?: string; markdown: string; provenance: Provenance[] }[]
  }[]
  /** Added in M2. Absent in older builds; readers that ignore it keep working. */
  semantic?: { schemaVersion: 1; index: string; revision: string; entities: number; relations: number }
}

export function documentKey(identity: Identity) {
  return JSON.stringify([identity.scope, identity.id, Object.entries(identity.dimensions ?? {})
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)])
}

/**
 * Exact means every dimension the variant declares equals the request. Extra requested dimensions are ignored, so a
 * locale-independent entity resolves under any locale. No partial match is ever returned as a fallback.
 */
export type Resolution<Value> =
  | { status: "exact"; value: Value }
  | { status: "not-found" }
  | { status: "unsupported-context"; available: Context[] }
  | { status: "ambiguous"; candidates: Context[] }

function matchContext<Value extends { context: Context }>(variants: readonly Value[], request: Context): Resolution<Value> {
  if (!variants.length) return { status: "not-found" }
  const matches = variants.filter(variant => Object.entries(variant.context).every(([key, value]) => request[key] === value))
  if (!matches.length) return { status: "unsupported-context", available: variants.map(variant => variant.context) }
  const size = Math.max(...matches.map(variant => Object.keys(variant.context).length))
  const best = matches.filter(variant => Object.keys(variant.context).length === size)
  return best.length === 1 ? { status: "exact", value: best[0]! } : { status: "ambiguous", candidates: best.map(item => item.context) }
}

export function createReader(manifest: Manifest, readText: (path: string) => Promise<string>) {
  const documents = new Map(manifest.documents.map(document => [document.key, document]))
  const editions = new Map<string, Manifest["documents"]>()
  for (const document of manifest.documents) {
    const key = JSON.stringify([document.identity.scope, document.identity.id])
    editions.set(key, [...editions.get(key) ?? [], document])
  }
  const lookup = (identity: Identity) => documents.get(documentKey(identity)) ?? null
  return {
    lookup,
    /** Like lookup, but explains a miss: the document does not exist, or exists only in other editions. */
    resolve(identity: Identity): Resolution<Manifest["documents"][number]> {
      const exact = lookup(identity)
      if (exact) return { status: "exact", value: exact }
      const available = editions.get(JSON.stringify([identity.scope, identity.id]))
      return available ? { status: "unsupported-context", available: available.map(item => item.identity.dimensions) }
        : { status: "not-found" }
    },
    async read(identity: Identity, sectionId?: string) {
      const document = lookup(identity)
      const target = sectionId === undefined ? document : document?.sections.find(section => section.id === sectionId)
      if (!target) return null
      return { ...target, markdown: await readText(target.markdown) }
    },
  }
}

export interface TraceStep {
  entity: string
  type: SemanticEntity["type"]
  variant: string
  /** The relation followed to reach this entity; absent for the starting entity. */
  via?: { relation: string; type: RelationType; from: string }
  provenance: Provenance[]
}

/** Read Runtime over a semantic index. It needs no build toolchain, file system or DOM. */
export function createSemanticReader(index: SemanticIndex) {
  const entities = new Map(index.entities.map(entity => [entity.id, entity]))
  const outgoing = new Map<string, Relation[]>()
  const incoming = new Map<string, Relation[]>()
  for (const relation of index.relations) {
    outgoing.set(relation.source, [...outgoing.get(relation.source) ?? [], relation])
    incoming.set(relation.target, [...incoming.get(relation.target) ?? [], relation])
  }
  const applies = (relation: Relation, context?: Context) => !context || !relation.context
    || Object.entries(relation.context).every(([key, value]) => context[key] === value)

  function resolve(id: string, context: Context = {}): Resolution<EntityVariant> {
    return matchContext(entities.get(id)?.variants ?? [], context)
  }

  return {
    entity: (id: string): SemanticEntity | null => entities.get(id) ?? null,
    entities: (filter: { type?: string } = {}) => index.entities.filter(entity => !filter.type || entity.type === filter.type),
    resolve,
    relations(id: string, options: { type?: RelationType; direction?: "out" | "in"; context?: Context } = {}) {
      const list = options.direction === "in" ? incoming.get(id) ?? [] : outgoing.get(id) ?? []
      return list.filter(relation => (!options.type || relation.type === options.type) && applies(relation, options.context))
        .sort((left, right) => (left.order ?? Infinity) - (right.order ?? Infinity))
    },
    /**
     * Follow derivedFrom and contains edges from an entity to the facts it is built from, breadth first, and report each
     * step's provenance. Entities with no variant for the context are reported once and not expanded.
     */
    trace(id: string, context: Context = {}): Resolution<TraceStep[]> {
      const start = resolve(id, context)
      if (start.status !== "exact") return start
      const steps: TraceStep[] = [{ entity: id, type: entities.get(id)!.type, variant: start.value.variantId, provenance: start.value.provenance }]
      const seen = new Set([id])
      for (let cursor = 0; cursor < steps.length; cursor++) {
        const step = steps[cursor]!
        if (!step.provenance.length && cursor > 0) continue
        for (const relation of outgoing.get(step.entity) ?? []) {
          if (!["derivedFrom", "contains"].includes(relation.type) || !applies(relation, context) || seen.has(relation.target)) continue
          seen.add(relation.target)
          const target = resolve(relation.target, context)
          steps.push({ entity: relation.target, type: entities.get(relation.target)?.type ?? "unknown",
            variant: target.status === "exact" ? target.value.variantId : relation.target,
            via: { relation: relation.id, type: relation.type, from: step.entity },
            provenance: target.status === "exact" ? target.value.provenance : [] })
        }
      }
      return { status: "exact", value: steps }
    },
  }
}

export * from "./navigation.js"
