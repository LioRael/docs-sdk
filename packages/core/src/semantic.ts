import type { Document, Provenance } from "./model.js"

/** Entity types with first-party meaning. Providers may contribute other lowercase types. */
export type EntityType = "document" | "section" | "component" | "prop" | "api" | "example" | "symbol" | (string & {})
export const relationTypes = ["contains", "references", "implements", "demonstrates", "requires",
  "supersedes", "derivedFrom", "localizedFrom", "variantOf"] as const
export type RelationType = typeof relationTypes[number]
export type Context = Record<string, string>
/** A reference to one independently verified publication, with an explicit target edition request. */
export interface ExternalReference { project: string; inventoryRevision: string; entity: string; context?: Context }
export type Evidence = "declared" | "extracted" | "inferred"

export interface RelationInput {
  type: RelationType
  target: string
  evidence?: Evidence
  /** Limits the relation to a context. Omit when it holds wherever the source variant holds. */
  context?: Context
  /** Exact target variant of a localizedFrom, supersedes or variantOf edge. */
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
  id: string
  type: EntityType
  context?: Context
  data: Data
  provenance: readonly Provenance[]
  externalReferences?: readonly ExternalReference[]
  relations?: readonly RelationInput[]
}

export interface EntityVariant<Data = unknown> {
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
  entities: { id: string; type: EntityType; variants: { context: Context; externalReferences?: ExternalReference[]; revision: string; factRevision?: string; provenanceRevision?: string; data: unknown; provenance: number[] }[] }[]
  relations: { factRevision?: string; provenanceRevision?: string; type: RelationType; source: string; target: string; evidence: Evidence; context?: Context; targetContext?: Context; order?: number; provenance: number[] }[]
}

export interface SemanticDiagnostic {
  code: "DOCS_ENTITY_INVALID_ID" | "DOCS_ENTITY_CONFLICT" | "DOCS_RELATION_CONFLICT" | "DOCS_RELATION_CONTEXT" | "DOCS_RELATION_UNKNOWN"
  severity: "error"
  message: string
  entity?: string
  relation?: string
  source?: string
}

const crossEdition = new Set<RelationType>(["localizedFrom", "variantOf", "supersedes"])
const entityPattern = /^[a-z][a-z0-9-]*:[^\s@]+$/
const sort = (left: string, right: string) => left < right ? -1 : left > right ? 1 : 0

const escapeDimension = (value: string) => value.replace(/[%=,]/g, char => "%" + char.charCodeAt(0).toString(16))

export function contextKey(context: Context | undefined) {
  return Object.entries(context ?? {}).sort(([left], [right]) => sort(left, right))
    .map(([key, value]) => `${escapeDimension(key)}=${escapeDimension(value)}`).join(",")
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

export function resolveContext<Value extends { context: Context }>(variants: readonly Value[], request: Context): Resolution<Value> {
  if (!variants.length) return { status: "not-found" }
  const matches = variants.filter(variant => Object.entries(variant.context).every(([key, value]) => request[key] === value))
  if (!matches.length) return { status: "unsupported-context", available: variants.map(variant => variant.context) }
  const size = Math.max(...matches.map(variant => Object.keys(variant.context).length))
  const best = matches.filter(variant => Object.keys(variant.context).length === size)
  return best.length === 1 ? { status: "exact", value: best[0]! } : { status: "ambiguous", candidates: best.map(item => item.context) }
}

export const variantId = (entity: string, context?: Context) => {
  const key = contextKey(context)
  return key ? `${entity}@${key}` : entity
}
/** Escape delimiters within endpoint IDs while retaining the common human-readable form. */
export function relationId(type: RelationType, source: string, target: string, context?: Context, targetContext?: Context) {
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
export function buildSemanticIndex(documents: readonly Document[], options: { digest: (text: string) => string; entities?: readonly EntityInput[]; relations?: readonly RelationContribution[] }) {
  const diagnostics: SemanticDiagnostic[] = []
  const entities = new Map<string, SemanticEntity>()
  const relations = new Map<string, Relation>()
  const revision = (type: string, data: unknown, provenance: readonly Provenance[], externalReferences?: readonly ExternalReference[]) =>
    options.digest(canonicalJson({ type, data, ...(externalReferences?.length && { externalReferences }), sources: provenance.map(item => [item.source, item.revision ?? null]) }))

  const orderedEvidence = (items: readonly Provenance[]) => dedupe(items).sort((a, b) => sort(canonicalJson(a), canonicalJson(b)))
  const evidenceRevision = (items: readonly Provenance[]) => options.digest(canonicalJson(orderedEvidence(items)))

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
      factRevision: options.digest(canonicalJson({ type: input.type, data: input.data })),
      provenanceRevision: evidenceRevision(provenance), data: input.data, provenance }
    let entity = entities.get(input.id)
    if (!entity) entities.set(input.id, entity = { id: input.id, type: input.type, variants: [] })
    const existing = entity.variants.find(variant => variant.variantId === id)
    if (entity.type !== input.type || (existing && existing.factRevision !== next.factRevision)) {
      diagnostics.push({ code: "DOCS_ENTITY_CONFLICT", severity: "error", entity: id, source: origin,
        message: `Two sources describe ${id} differently. Give them distinct contexts or the same data.` })
      return
    }
    if (existing) {
      if (canonicalJson(existing.provenance) !== canonicalJson(provenance)) {
        existing.provenance = orderedEvidence([...existing.provenance, ...provenance])
        existing.provenanceRevision = evidenceRevision(existing.provenance)
        existing.revision = revision(input.type, input.data, existing.provenance)
      }
    } else entity.variants.push(next)
    const variant = existing ?? next
    if (input.externalReferences?.length) {
      const refs = new Map((variant.externalReferences ?? []).map(ref => [canonicalJson(ref), ref]))
      for (const ref of input.externalReferences) {
        if (!ref || typeof ref.project !== "string" || !ref.project.trim() || !/^[a-f0-9]{64}$/.test(ref.inventoryRevision)
          || typeof ref.entity !== "string" || !isEntityId(ref.entity) || (ref.context !== undefined && (!ref.context || typeof ref.context !== "object"
            || Array.isArray(ref.context) || Object.values(ref.context).some(value => typeof value !== "string")))) {
          diagnostics.push({ code: "DOCS_RELATION_UNKNOWN", severity: "error", entity: id, source: origin, message: `Invalid external reference from ${id}.` })
          continue
        }
        const target = { project: ref.project, inventoryRevision: ref.inventoryRevision, entity: ref.entity, context: ref.context ?? {} }
        refs.set(canonicalJson(target), target)
      }
      if (refs.size) variant.externalReferences = [...refs.keys()].sort().map(key => refs.get(key)!)
    }
    if (variant.externalReferences) variant.revision = revision(input.type, input.data, variant.provenance, variant.externalReferences)
    for (const relation of input.relations ?? []) relate(input.id, relation, provenance, input.context)
  }

  function compatible(left: Context, right: Context) {
    return Object.entries(left).every(([dimension, value]) => !Object.hasOwn(right, dimension) || right[dimension] === value)
  }
  function relate(source: string, input: RelationInput, provenance: readonly Provenance[], sourceContext?: Context) {
    if (input.context && sourceContext && !compatible(sourceContext, input.context)) {
      diagnostics.push({ code: "DOCS_RELATION_CONTEXT", severity: "error", entity: source, source: provenance[0]?.source,
        message: `The ${input.type} relation to ${input.target} contradicts the source edition ${variantId(source, sourceContext)}.` })
      return
    }
    const dimensions = { ...sourceContext, ...input.context }
    const context = Object.keys(dimensions).length ? dimensions : undefined
    if (input.targetContext !== undefined && !crossEdition.has(input.type)) {
      diagnostics.push({ code: "DOCS_RELATION_CONTEXT", severity: "error", entity: source, source: provenance[0]?.source,
        message: `The ${input.type} relation to ${input.target} must use the source edition.` })
      return
    }
    const id = relationId(input.type, source, input.target, context, input.targetContext)
    const existing = relations.get(id)
    if (existing) {
      if (existing.order !== input.order || existing.evidence !== (input.evidence ?? "declared")) {
        diagnostics.push({ code: "DOCS_RELATION_CONFLICT", severity: "error", relation: id, entity: source,
          message: `Contributions disagree about the order or evidence of ${id}.` })
      } else existing.provenance = orderedEvidence([...existing.provenance, ...provenance])
    }
    else relations.set(id, { id, type: input.type, source, target: input.target, evidence: input.evidence ?? "declared",
      ...(input.targetContext !== undefined && { targetContext: input.targetContext }), ...(context ? { context } : {}), ...(input.order === undefined ? {} : { order: input.order }), provenance: dedupe(provenance) })
  }

  // Files that extracted facts and examples come from: content generated from them is not translated by people.
  const generated = new Set([...documents.flatMap(document => document.entities ?? []), ...options.entities ?? []]
    .filter(entity => entity.type === "example" || entity.provenance.some(item => item.evidence === "extracted"))
    .flatMap(entity => entity.provenance.map(item => item.source)))
  /**
   * Revision of what people wrote in an edition: title, description and every artifact not generated from code. Keyed
   * by section, so moving a section (which translated editions inherit from the shared template) is not a change.
   */
  const authored = (document: Document) => options.digest(canonicalJson({ title: document.title, description: document.description,
    sections: Object.fromEntries(document.sections.map(section => [section.id, [section.title ?? null,
      section.artifacts.filter(artifact => !generated.has(artifact.provenance[0]?.source ?? "")).map(artifact => artifact.markdown)]])) }))

  for (const document of documents) {
    const documentId = documentEntityId(document.identity)
    const context = document.identity.dimensions
    add({ id: documentId, type: "document", context, provenance: document.provenance,
      data: { title: document.title, route: document.route, mode: document.mode, template: document.template?.id,
        ...(document.description ? { description: document.description } : {}), authored: authored(document),
        ...(document.translation ? { translation: document.translation } : {}),
        ...(document.meta ? { meta: document.meta } : {}), ...(document.references ? { references: document.references } : {}) },
      relations: [...document.sections.map((section, order) =>
        ({ type: "contains" as const, target: sectionEntityId(document.identity, section.id), order })),
        // A page that pins an entity references it, so impact and trace reach the page from the entity.
        ...(document.references ?? []).map(reference => ({ type: "references" as const, target: reference.object, evidence: "declared" as const }))],
    }, document.key)
    for (const section of document.sections) {
      const provenance = section.artifacts.flatMap(artifact => artifact.provenance)
      const derivedFrom = [...new Set(section.artifacts.flatMap(artifact => artifact.derivedFrom ?? []))]
      add({ id: sectionEntityId(document.identity, section.id), type: "section", context, provenance,
        data: { title: section.title, content: options.digest(section.artifacts.map(artifact => artifact.markdown).join("\n\n")),
          ...(section.artifacts.some(artifact => artifact.losses?.length)
            ? { losses: section.artifacts.flatMap(artifact => artifact.losses ?? []) } : {}) },
        relations: derivedFrom.map(target => ({ type: "derivedFrom" as const, target })),
      }, document.key)
    }
    for (const entity of document.entities ?? []) add(entity, document.key)
  }

  for (const entity of options.entities ?? []) add(entity, entity.provenance[0]?.source ?? entity.id)

  for (const input of options.relations ?? []) {
    const source = entities.get(input.source)
    const edition = variantId(input.source, input.sourceContext ?? {})
    if (!source?.variants.some(variant => variant.variantId === edition)) {
      diagnostics.push({ code: source ? "DOCS_RELATION_CONTEXT" : "DOCS_RELATION_UNKNOWN", severity: "error",
        entity: input.source, source: input.provenance[0]?.source, message: `No source edition ${edition} for the ${input.type} relation to ${input.target}.` })
      continue
    }
    relate(input.source, input, input.provenance, input.sourceContext)
  }

  // Missing translation sources remain findings of the configurable translation-current contract.
  for (const document of documents) {
    if (!document.translation) continue
    const id = documentEntityId(document.identity)
    const targetContext = { ...document.identity.dimensions, ...document.translation.from }
    if (entities.get(id)?.variants.some(variant => variant.variantId === variantId(id, targetContext)))
      relate(id, { type: "localizedFrom", target: id, targetContext }, document.provenance, document.identity.dimensions)
  }

  for (const relation of relations.values()) {
    const { provenance, ...fact } = relation
    relation.factRevision = options.digest(canonicalJson(fact))
    relation.provenanceRevision = evidenceRevision(provenance)
    const target = entities.get(relation.target)
    if (!target) diagnostics.push({ code: "DOCS_RELATION_UNKNOWN", severity: "error",
      relation: relation.id, entity: relation.source, source: relation.provenance[0]?.source,
      message: `${relation.source} ${relation.type} ${relation.target}, which no source defines.` })
    else if (relation.targetContext !== undefined && !target.variants.some(variant => variant.variantId === variantId(target.id, relation.targetContext))) {
      diagnostics.push({ code: "DOCS_RELATION_CONTEXT", severity: "error", relation: relation.id, entity: relation.source,
        source: relation.provenance[0]?.source, message: `Missing target edition ${variantId(target.id, relation.targetContext)}.` })
    } else if (relation.context && !crossEdition.has(relation.type)
      && !target.variants.some(variant => compatible(variant.context, relation.context!))) {
      diagnostics.push({ code: "DOCS_RELATION_CONTEXT", severity: "error", relation: relation.id, entity: relation.source,
        source: relation.provenance[0]?.source, message: `No edition of ${relation.target} is compatible with ${relation.id}.` })
    }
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

interface ShardInputs { entities: SemanticEntity[]; relations: Relation[] }
interface EncodedShard { text: string; revision: string }
interface ShardOptions { digest(text: string): string; directory?: string }

function encodeSubject(subject: string, inputs: ShardInputs, digest: ShardOptions["digest"]): EncodedShard {
  const shard: SemanticShard = { schemaVersion: 1, subject, sources: [], entities: [], relations: [] }
  const sources = new Map<string, number>()
  const refs = (provenance: readonly Provenance[]) => provenance.map(item => {
    const key = canonicalJson(item)
    let ref = sources.get(key)
    if (ref === undefined) sources.set(key, ref = shard.sources.push(item) - 1)
    return ref
  })
  for (const entity of inputs.entities)
    shard.entities.push({ id: entity.id, type: entity.type, variants: entity.variants.map(({ variantId: _id, provenance, ...variant }) => ({
      ...variant, provenance: refs(provenance) })) })
  for (const { id: _id, provenance, ...relation } of inputs.relations)
    shard.relations.push({ ...relation, provenance: refs(provenance) })
  const text = canonicalJson(shard)
  return { text, revision: digest(text) }
}

function writeShards(index: SemanticIndex, options: ShardOptions, encode: (subject: string, inputs: ShardInputs) => EncodedShard) {
  const directory = options.directory ?? "semantic"
  const groups = new Map<string, ShardInputs>()
  function group(subject: string) {
    let inputs = groups.get(subject)
    if (!inputs) groups.set(subject, inputs = { entities: [], relations: [] })
    return inputs
  }
  for (const entity of index.entities) group(shardKey(entity.id)).entities.push(entity)
  for (const relation of index.relations) {
    const source = shardKey(relation.source), target = shardKey(relation.target)
    group(source).relations.push(relation)
    if (source !== target) group(target).relations.push(relation)
  }
  const paths = new Set<string>()
  const files: { path: string; text: string }[] = []
  const pointer: SemanticPointer = { schemaVersion: 2, revision: "", entities: index.entities.length,
    relations: index.relations.length, shards: Object.create(null) }
  for (const [subject, inputs] of [...groups].sort(([left], [right]) => sort(left, right))) {
    const path = `${directory}/${options.digest(subject).slice(0, 20)}.json`
    if (paths.has(path)) throw new Error(`Semantic shard path collision for ${subject}.`)
    paths.add(path)
    const { text, revision } = encode(subject, inputs)
    files.push({ path, text })
    pointer.shards[subject] = { path, revision }
  }
  pointer.revision = options.digest(canonicalJson(pointer.shards))
  return { pointer, files }
}

/** Split an index into subject shards with digest-verified paths and contents. */
export function encodeSemanticShards(index: SemanticIndex, options: ShardOptions) {
  return writeShards(index, options, (subject, inputs) => encodeSubject(subject, inputs, options.digest))
}

/** Cache for derived build text. Use a separate namespace for each builder and compiler version. */
export interface IndexTextCache {
  get(key: string): string | undefined
  set(key: string, value: string): void
}

/** Keep one generation of encoded shards. Compare complete inputs, including incoming relations and evidence order. */
export function createSemanticShardEncoder({ digest, directory }: ShardOptions, cache?: IndexTextCache) {
  const options = { digest, directory }
  type Entry = EncodedShard & { key: string }
  let previous = new Map<string, Entry>()
  let reused = 0, encoded = 0
  return {
    stats: () => ({ reused, encoded }),
    encode(index: SemanticIndex) {
      const next = new Map<string, Entry>()
      const result = writeShards(index, options, (subject, inputs) => {
        const key = canonicalJson(inputs)
        const storedKey = cache ? JSON.stringify(subject) + key : key
        const prior = previous.get(subject)
        const stored = prior?.key === key ? undefined : cache?.get(storedKey)
        const cached = prior?.key === key ? prior
          : stored === undefined ? undefined : { key, text: stored, revision: digest(stored) }
        if (cached) {
          reused++
          next.set(subject, cached)
          return cached
        }
        const entry = { key, ...encodeSubject(subject, inputs, options.digest) }
        cache?.set(storedKey, entry.text)
        encoded++
        next.set(subject, entry)
        return entry
      })
      previous = next
      return result
    },
  }
}
