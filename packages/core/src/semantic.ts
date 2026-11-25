import type { Document, Provenance } from "./model.js"

/** Entity types with first-party meaning. Providers may contribute other lowercase types. */
export type EntityType = "document" | "section" | "component" | "prop" | "api" | "example" | "symbol" | (string & {})
export type RelationType = "contains" | "references" | "implements" | "demonstrates" | "requires"
  | "supersedes" | "derivedFrom" | "localizedFrom" | "variantOf"
export type Context = Record<string, string>
export type Evidence = "declared" | "extracted" | "inferred"

export interface RelationInput {
  type: RelationType
  target: string
  evidence?: Evidence
  /** Limits the relation to a context. Omit when it holds wherever the source variant holds. */
  context?: Context
  /** Position among the source's relations of the same type, when order is meaningful (sections, props). */
  order?: number
}

/** An entity variant contributed by a provider or preset. Identical contributions merge; differing data conflicts. */
export interface EntityInput<Data = unknown> {
  id: string
  type: EntityType
  context?: Context
  data: Data
  provenance: readonly Provenance[]
  relations?: readonly RelationInput[]
}

export interface EntityVariant<Data = unknown> {
  variantId: string
  context: Context
  revision: string
  data: Data
  provenance: Provenance[]
}

export interface SemanticEntity<Data = unknown> {
  id: string
  type: EntityType
  variants: EntityVariant<Data>[]
}

export interface Relation {
  id: string
  type: RelationType
  source: string
  target: string
  evidence: Evidence
  context?: Context
  order?: number
  provenance: Provenance[]
}

export interface SemanticIndex {
  schemaVersion: 1
  entities: SemanticEntity[]
  relations: Relation[]
}

export interface SemanticDiagnostic {
  code: "DOCS_ENTITY_INVALID_ID" | "DOCS_ENTITY_CONFLICT" | "DOCS_RELATION_UNKNOWN"
  severity: "error"
  message: string
  entity?: string
  relation?: string
  source?: string
}

const entityPattern = /^[a-z][a-z0-9-]*:[^\s@]+$/
const sort = (left: string, right: string) => left < right ? -1 : left > right ? 1 : 0

export function contextKey(context: Context | undefined) {
  return Object.entries(context ?? {}).sort(([left], [right]) => sort(left, right))
    .map(([key, value]) => `${key}=${value}`).join(",")
}
export const variantId = (entity: string, context?: Context) => {
  const key = contextKey(context)
  return key ? `${entity}@${key}` : entity
}
export const isEntityId = (id: string) => entityPattern.test(id)

/** Stable, ordering-independent JSON used for revisions. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`
  if (value && typeof value === "object") {
    return `{${Object.entries(value).filter(([, item]) => item !== undefined).sort(([left], [right]) => sort(left, right))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(",")}}`
  }
  return JSON.stringify(value) ?? "null"
}

export const documentEntityId = (identity: { scope: string; id: string }) => `document:${identity.scope}/${identity.id}`
export const sectionEntityId = (identity: { scope: string; id: string }, section: string) =>
  `section:${identity.scope}/${identity.id}#${section}`

function dedupe(provenance: readonly Provenance[]) {
  const seen = new Set<string>()
  return provenance.filter(item => {
    const key = canonicalJson(item)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/**
 * Derive the semantic index from compiled documents. Documents and sections become entities with one variant per
 * edition. Entities that documents contribute (components, symbols, examples) merge by variant ID. The host supplies
 * the digest so Core stays free of platform crypto.
 */
export function buildSemanticIndex(documents: readonly Document[], options: { digest: (text: string) => string }) {
  const diagnostics: SemanticDiagnostic[] = []
  const entities = new Map<string, SemanticEntity>()
  const relations = new Map<string, Relation>()
  const revision = (type: string, data: unknown, provenance: readonly Provenance[]) =>
    options.digest(canonicalJson({ type, data, sources: provenance.map(item => [item.source, item.revision ?? null]) }))

  function add(input: EntityInput, origin: string) {
    if (!isEntityId(input.id) || !input.id.startsWith(`${input.type}:`)) {
      diagnostics.push({ code: "DOCS_ENTITY_INVALID_ID", severity: "error", entity: input.id, source: origin,
        message: `Entity ID ${input.id} must have the form ${input.type}:<path> without whitespace or @.` })
      return
    }
    const context = input.context ?? {}
    const id = variantId(input.id, context)
    const provenance = dedupe(input.provenance)
    const next: EntityVariant = { variantId: id, context, revision: revision(input.type, input.data, provenance),
      data: input.data, provenance }
    let entity = entities.get(input.id)
    if (!entity) entities.set(input.id, entity = { id: input.id, type: input.type, variants: [] })
    const existing = entity.variants.find(variant => variant.variantId === id)
    if (entity.type !== input.type || (existing && existing.revision !== next.revision)) {
      diagnostics.push({ code: "DOCS_ENTITY_CONFLICT", severity: "error", entity: id, source: origin,
        message: `Two sources describe ${id} differently. Give them distinct contexts or the same data.` })
      return
    }
    if (existing) existing.provenance = dedupe([...existing.provenance, ...provenance])
    else entity.variants.push(next)
    for (const relation of input.relations ?? []) relate(input.id, relation, provenance, input.context)
  }

  function relate(source: string, input: RelationInput, provenance: readonly Provenance[], sourceContext?: Context) {
    const context = input.context ?? (sourceContext && Object.keys(sourceContext).length ? sourceContext : undefined)
    const id = variantId(`${input.type}:${source}->${input.target}`, context)
    const existing = relations.get(id)
    if (existing) existing.provenance = dedupe([...existing.provenance, ...provenance])
    else relations.set(id, { id, type: input.type, source, target: input.target, evidence: input.evidence ?? "declared",
      ...(context ? { context } : {}), ...(input.order === undefined ? {} : { order: input.order }), provenance: dedupe(provenance) })
  }

  for (const document of documents) {
    const documentId = documentEntityId(document.identity)
    const context = document.identity.dimensions
    add({ id: documentId, type: "document", context, provenance: document.provenance,
      data: { title: document.title, route: document.route, mode: document.mode, template: document.template?.id },
      relations: document.sections.map((section, order) =>
        ({ type: "contains" as const, target: sectionEntityId(document.identity, section.id), order })),
    }, document.key)
    for (const section of document.sections) {
      const provenance = section.artifacts.flatMap(artifact => artifact.provenance)
      const derivedFrom = [...new Set(section.artifacts.flatMap(artifact => artifact.derivedFrom ?? []))]
      add({ id: sectionEntityId(document.identity, section.id), type: "section", context, provenance,
        data: { title: section.title, content: options.digest(section.artifacts.map(artifact => artifact.markdown).join("\n\n")) },
        relations: derivedFrom.map(target => ({ type: "derivedFrom" as const, target })),
      }, document.key)
    }
    for (const entity of document.entities ?? []) add(entity, document.key)
  }

  for (const relation of relations.values()) {
    if (!entities.has(relation.target)) diagnostics.push({ code: "DOCS_RELATION_UNKNOWN", severity: "error",
      relation: relation.id, entity: relation.source, source: relation.provenance[0]?.source,
      message: `${relation.source} ${relation.type} ${relation.target}, which no source defines.` })
  }

  const index: SemanticIndex = {
    schemaVersion: 1,
    entities: [...entities.values()].sort((left, right) => sort(left.id, right.id)).map(entity => ({
      ...entity, variants: entity.variants.sort((left, right) => sort(left.variantId, right.variantId)),
    })),
    relations: [...relations.values()].sort((left, right) => sort(left.id, right.id)),
  }
  return { index, diagnostics }
}
