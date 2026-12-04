import type { Provenance } from "./model.js"

/** Entity types with first-party meaning. Providers may contribute other lowercase types. */
export type EntityType =
  "document" | "section" | "component" | "prop" | "api" | "example" | "symbol" | (string & {})
export const relationTypes = [
  "contains",
  "references",
  "implements",
  "demonstrates",
  "requires",
  "supersedes",
  "derivedFrom",
  "derivesFrom",
  "variantOf",
] as const
export type RelationType = (typeof relationTypes)[number] | `${string}/${string}`
export type Context = Record<string, string>
/** A reference to one independently verified publication, with an explicit target edition request. */
export interface ExternalReference {
  project: string
  inventoryRevision: string
  entity: string
  context?: Context
}
export type Evidence = "declared" | "extracted" | "inferred"

export interface RelationInput {
  type: RelationType
  target: string
  evidence?: Evidence
  /** Limits the relation to a context. Omit when it holds wherever the source variant holds. */
  context?: Context
  /** Exact target variant for an edition relation. */
  targetContext?: Context
  /** Position among the source's relations of the same type, when order is meaningful (sections, props). */
  order?: number
}

/** A source-owned edge contributed separately from either endpoint. The source edition is exact. */
export interface RelationContribution extends RelationInput {
  source: string
  sourceContext?: Context
  provenance: readonly Provenance[]
}

/** An entity variant contributed by a provider or preset. Identical contributions merge; differing data conflicts. */
export interface EntityInput<Data = unknown> {
  priority?: number
  schemaVersion?: number
  id: string
  type: EntityType
  context?: Context
  data: Data
  provenance: readonly Provenance[]
  externalReferences?: readonly ExternalReference[]
  relations?: readonly RelationInput[]
}

export interface EntityVariant<Data = unknown> {
  priority?: number
  schemaVersion?: number
  variantId: string
  externalReferences?: ExternalReference[]
  context: Context
  revision: string
  /** Available on indexes compiled with the content foundation. */
  factRevision?: string
  provenanceRevision?: string
  data: Data
  provenance: Provenance[]
}

export interface SemanticEntity<Data = unknown> {
  id: string
  type: EntityType
  variants: EntityVariant<Data>[]
}

export interface Relation {
  propagatesImpact?: true
  factRevision?: string
  provenanceRevision?: string
  id: string
  type: RelationType
  source: string
  target: string
  evidence: Evidence
  context?: Context
  targetContext?: Context
  order?: number
  provenance: Provenance[]
}

export interface SemanticIndex {
  schemaVersion: 1
  entities: SemanticEntity[]
  relations: Relation[]
}

/** Manifest pointer to a sharded semantic index. Shards are keyed by subject; see `shardKey`. */
export interface SemanticPointer {
  schemaVersion: 2
  revision: string
  entities: number
  relations: number
  shards: Record<string, { path: string; revision: string }>
}

/**
 * One subject's entities and every relation that starts or ends at them. Provenance records are stored once per shard
 * and referenced by position; variant and relation IDs are derived on load.
 */
export interface SemanticShard {
  schemaVersion: 1
  subject: string
  sources: Provenance[]
  entities: {
    id: string
    type: EntityType
    variants: {
      context: Context
      priority?: number
      schemaVersion?: number
      externalReferences?: ExternalReference[]
      revision: string
      factRevision?: string
      provenanceRevision?: string
      data: unknown
      provenance: number[]
    }[]
  }[]
  relations: {
    propagatesImpact?: true
    factRevision?: string
    provenanceRevision?: string
    type: RelationType
    source: string
    target: string
    evidence: Evidence
    context?: Context
    targetContext?: Context
    order?: number
    provenance: number[]
  }[]
}

export interface SemanticDiagnostic {
  code:
    | "DOCS_ENTITY_SCHEMA"
    | "DOCS_ENTITY_INVALID_ID"
    | "DOCS_ENTITY_CONFLICT"
    | "DOCS_RELATION_CONFLICT"
    | "DOCS_RELATION_CONTEXT"
    | "DOCS_RELATION_UNKNOWN"
    | "DOCS_DERIVATION_CONFLICT"
    | "DOCS_DERIVATION_SOURCE_MISSING"
    | "DOCS_DERIVATION_AMBIGUOUS"
    | "DOCS_DERIVATION_CYCLE"
  severity: "error" | "warning"
  message: string
  entity?: string
  relation?: string
  source?: string
}

const entityPattern = /^[a-z][a-z0-9-]*:[^\s@]+$/
const sort = (left: string, right: string) => (left < right ? -1 : left > right ? 1 : 0)

const escapeDimension = (value: string) =>
  value.replace(/[%=,]/g, (char) => "%" + char.charCodeAt(0).toString(16))

export function contextKey(context: Context | undefined) {
  return Object.entries(context ?? {})
    .sort(([left], [right]) => sort(left, right))
    .map(([key, value]) => `${escapeDimension(key)}=${escapeDimension(value)}`)
    .join(",")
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

export function resolveContext<Value extends { context: Context; priority?: number }>(
  variants: readonly Value[],
  request: Context,
): Resolution<Value> {
  if (!variants.length) return { status: "not-found" }
  const groups = new Map<string, { keys: string[]; values: Value[] }>()
  for (const value of variants) {
    const keys = Object.keys(value.context).sort()
    if (!keys.every((key) => Object.hasOwn(request, key) && request[key] === value.context[key]))
      continue
    // Matching selectors with identical axes necessarily agree on every value.
    const shape = JSON.stringify(keys)
    const group = groups.get(shape)
    if (group) group.values.push(value)
    else groups.set(shape, { keys, values: [value] })
  }
  const maximal: Value[] = []
  const selectors: Context[] = []
  for (const group of [...groups.values()].sort((a, b) => b.keys.length - a.keys.length)) {
    if (selectors.some((other) => group.keys.every((key) => Object.hasOwn(other, key)))) continue
    selectors.push(group.values[0]!.context)
    for (const value of group.values) maximal.push(value)
  }
  let priority = -Infinity
  for (const candidate of maximal) priority = Math.max(priority, candidate.priority ?? 0)
  const preferred = maximal.filter((candidate) => (candidate.priority ?? 0) === priority)
  if (preferred.length === 1) return { status: "exact", value: preferred[0]! }
  if (preferred.length)
    return {
      status: "ambiguous",
      candidates: preferred
        .map((value) => value.context)
        .sort((a, b) => sort(contextKey(a), contextKey(b))),
    }
  return { status: "unsupported-context", available: variants.map((variant) => variant.context) }
}

export const variantId = (entity: string, context?: Context) => {
  const key = contextKey(context)
  return key ? `${entity}@${key}` : entity
}
export function isExactVariantId(value: string): boolean {
  const boundary = value.indexOf("@")
  if (boundary < 0) return isEntityId(value)
  const entity = value.slice(0, boundary)
  if (!isEntityId(entity)) return false
  const decode = (part: string) =>
    part.replace(/%(25|3d|2c)/g, (_, code: string) =>
      String.fromCharCode(Number.parseInt(code, 16)),
    )
  const context: Context = Object.create(null)
  for (const part of value.slice(boundary + 1).split(",")) {
    const fields = part.split("=")
    if (fields.length !== 2 || !fields[0] || !fields[1]) return false
    const key = decode(fields[0])
    if (Object.hasOwn(context, key)) return false
    context[key] = decode(fields[1])
  }
  return variantId(entity, context) === value
}

/** Escape delimiters within endpoint IDs while retaining the common human-readable form. */
export function relationId(
  type: RelationType,
  source: string,
  target: string,
  context?: Context,
  targetContext?: Context,
) {
  const escape = (id: string) => id.replaceAll("%", "%25").replaceAll("->", "%2D%3E")
  const id = variantId(`${type}:${escape(source)}->${escape(target)}`, context)
  return targetContext === undefined ? id : `edition:${canonicalJson([id, targetContext])}`
}
export const isEntityId = (id: string) => entityPattern.test(id)
/**
 * The subject an entity belongs to: its ID without the type prefix and `#` fragment. A document, its sections, a
 * component and its props share a subject, so one shard answers most questions about one page or component.
 */
export function shardKey(id: string) {
  const path = id.slice(id.indexOf(":") + 1)
  const hash = path.indexOf("#")
  return hash === -1 ? path : path.slice(0, hash)
}

/** Stable, ordering-independent JSON used for revisions. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`
  if (value && typeof value === "object") {
    return `{${Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => sort(left, right))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`)
      .join(",")}}`
  }
  return JSON.stringify(value) ?? "null"
}

export const documentEntityId = (identity: { scope: string; id: string }) =>
  `document:${identity.scope}/${identity.id}`
export const sectionEntityId = (identity: { scope: string; id: string }, section: string) =>
  `section:${identity.scope}/${identity.id}#${section}`
