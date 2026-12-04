export * from "./document-reader.js"
import { openPinnedReader, type PublicationHost } from "./document-reader.js"
import { DocsError, type Provenance } from "./model.js"
export type { Resolution } from "./semantic.js"
import {
  resolveContext,
  type Resolution,
  canonicalJson,
  relationId,
  shardKey,
  variantId,
  type Context,
  type EntityVariant,
  type ExternalReference,
  type Relation,
  type RelationType,
  type SemanticEntity,
  type SemanticIndex,
  type SemanticPointer,
  type SemanticShard,
} from "./semantic.js"

export type { ExternalReference } from "./semantic.js"

export function createReferenceReader(
  publications: readonly { project: string; inventoryRevision: string; host: PublicationHost }[],
) {
  async function open(revision: string, host: PublicationHost) {
    const publication = await openPinnedReader(revision, host)
    if (!publication.manifest.semantic)
      throw new DocsError("DOCS_SEMANTIC_MISSING", "This publication has no semantic index.")
    return createSemanticLoader(publication.manifest.semantic, publication.readText)
  }
  type Entry = { host: PublicationHost; reader?: ReturnType<typeof open> }
  const projects = new Map<string, Map<string, Entry>>()
  for (const { project, inventoryRevision, host } of publications) {
    const versions = projects.get(project) ?? new Map<string, Entry>()
    if (
      !project.trim() ||
      !/^[a-f0-9]{64}$/.test(inventoryRevision) ||
      versions.has(inventoryRevision)
    )
      throw new DocsError(
        "DOCS_REFERENCE_INVALID",
        "Expected a distinct project and SHA-256 publication pair.",
        { source: project },
      )
    versions.set(inventoryRevision, { host })
    projects.set(project, versions)
  }
  async function lookup({ project, inventoryRevision }: ExternalReference) {
    const versions = projects.get(project)
    if (!versions) return { status: "unknown-project" as const, project }
    const entry = versions.get(inventoryRevision)
    if (!entry) return { status: "unknown-publication" as const, project, inventoryRevision }
    entry.reader ??= open(inventoryRevision, entry.host).catch((error) => {
      delete entry.reader
      throw error
    })
    return { status: "opened" as const, reader: await entry.reader }
  }
  async function resolve(reference: ExternalReference) {
    const opened = await lookup(reference)
    return opened.status === "opened"
      ? opened.reader.resolve(reference.entity, reference.context)
      : opened
  }
  async function trace(start: ExternalReference, maxSteps = 64) {
    if (!Number.isSafeInteger(maxSteps) || maxSteps < 1)
      throw new DocsError("DOCS_TRACE_LIMIT", "Expected a positive traversal bound.")
    const pending: { reference: ExternalReference; from?: number }[] = []
    const seen = new Set<string>()
    function add(reference: ExternalReference, from?: number) {
      const key = canonicalJson([
        reference.project,
        reference.inventoryRevision,
        reference.entity,
        reference.context ?? {},
      ])
      if (seen.has(key)) return
      if (pending.length >= maxSteps)
        throw new DocsError("DOCS_TRACE_LIMIT", `Trace exceeds ${maxSteps} references.`)
      seen.add(key)
      pending.push({ reference, ...(from !== undefined && { from }) })
    }
    add(start)
    const steps: {
      reference: ExternalReference
      from?: number
      result: Awaited<ReturnType<typeof resolve>>
    }[] = []
    for (const [position, step] of pending.entries()) {
      const opened = await lookup(step.reference)
      const context = step.reference.context ?? {}
      const result =
        opened.status === "opened"
          ? await opened.reader.resolve(step.reference.entity, context)
          : opened
      steps.push({ ...step, result })
      if (opened.status !== "opened" || result.status !== "exact") continue
      for (const edge of await opened.reader.relations(step.reference.entity, { context })) {
        if (
          edge.propagatesImpact ||
          edge.type === "contains" ||
          edge.type === "derivedFrom" ||
          edge.type === "references"
        )
          add(
            { ...step.reference, entity: edge.target, context: edge.targetContext ?? context },
            position,
          )
      }
      for (const ref of result.value.externalReferences ?? []) add(ref, position)
    }
    return steps
  }

  async function findConsumers(
    target: ExternalReference,
    variant: string,
    roots: readonly ExternalReference[],
    maxSteps: number,
  ) {
    const matches: { root: ExternalReference; path: ExternalReference[] }[] = []
    const unchecked: { root: ExternalReference; reference: ExternalReference; reason: string }[] =
      []
    for (const root of roots) {
      const steps = await trace(root, maxSteps)
      let match: number | undefined
      for (const [index, step] of steps.entries()) {
        if (step.result.status !== "exact")
          unchecked.push({ root, reference: step.reference, reason: step.result.status })
        else if (
          match === undefined &&
          step.reference.project === target.project &&
          step.reference.inventoryRevision === target.inventoryRevision &&
          step.result.value.variantId === variant
        )
          match = index
      }
      if (match !== undefined) {
        const path: ExternalReference[] = []
        for (let index: number | undefined = match; index !== undefined; index = steps[index]!.from)
          path.push(steps[index]!.reference)
        matches.push({ root, path: path.reverse() })
      }
    }
    return { consumers: matches, unchecked }
  }
  /** Check only the supplied consumer roots. A missing registration or edition stays visible in the report. */
  async function consumers(
    target: ExternalReference,
    roots: readonly ExternalReference[],
    maxSteps = 64,
  ) {
    const resolved = await resolve(target)
    if (resolved.status !== "exact") return resolved
    return {
      status: "exact" as const,
      target,
      ...(await findConsumers(target, resolved.value.variantId, roots, maxSteps)),
    }
  }
  /** Review a candidate publication in the same project and context. Consumer paths still refer to the original pin. */
  async function review(
    target: ExternalReference,
    candidateInventoryRevision: string,
    roots: readonly ExternalReference[],
    maxSteps = 64,
  ) {
    const candidate = { ...target, inventoryRevision: candidateInventoryRevision }
    const before = await resolve(target)
    if (before.status !== "exact")
      return { status: "baseline-unavailable" as const, target, candidate, before }
    const [after, usage] = await Promise.all([
      resolve(candidate),
      findConsumers(target, before.value.variantId, roots, maxSteps),
    ])
    if (after.status !== "exact")
      return {
        status: "candidate-unavailable" as const,
        target,
        candidate,
        before,
        after,
        ...usage,
      }
    const sorted = (values: readonly unknown[] = []) =>
      canonicalJson(values.map(canonicalJson).sort())
    return {
      status: "exact" as const,
      target,
      candidate,
      before,
      after,
      ...usage,
      changes: {
        variant: before.value.variantId !== after.value.variantId,
        facts:
          canonicalJson({ data: before.value.data }) !== canonicalJson({ data: after.value.data }),
        provenance: sorted(before.value.provenance) !== sorted(after.value.provenance),
        externalReferences:
          sorted(before.value.externalReferences) !== sorted(after.value.externalReferences),
      },
    }
  }
  return { resolve, trace, consumers, review }
}

export interface TraceOptions {
  maxSteps?: number
  includeEditions?: boolean
}

export interface TraceStep {
  entity: string
  type: SemanticEntity["type"]
  variant: string
  /** The relation followed to reach this entity; absent for the starting entity. */
  via?: { relation: string; type: RelationType; from: string; fromVariant?: string }
  /** The variant's facts, such as a prop's type and required flag. Absent when the entity has no variant for the context. */
  data?: unknown
  provenance: Provenance[]
}
export type RelationQuery = { type?: RelationType; direction?: "out" | "in"; context?: Context }

const applies = (required?: Context, context?: Context) =>
  !context || !required || Object.entries(required).every(([key, value]) => context[key] === value)
const relationOrder = (left: Relation, right: Relation) =>
  (left.order ?? Infinity) - (right.order ?? Infinity)
const traceOrder = (left: Relation, right: Relation) =>
  relationOrder(left, right) || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0)

/** Mutable lookup tables shared by the in-memory reader and the shard loader. */
function createStore() {
  const entities = new Map<string, SemanticEntity>()
  const relations = new Map<string, Relation>()
  const outgoing = new Map<string, Relation[]>()
  const incoming = new Map<string, Relation[]>()
  function add(index: Pick<SemanticIndex, "entities" | "relations">) {
    for (const entity of index.entities) entities.set(entity.id, entity)
    for (const relation of index.relations) {
      if (relations.has(relation.id)) continue
      relations.set(relation.id, relation)
      const out = outgoing.get(relation.source)
      if (out) out.push(relation)
      else outgoing.set(relation.source, [relation])
      const into = incoming.get(relation.target)
      if (into) into.push(relation)
      else incoming.set(relation.target, [relation])
    }
  }
  const resolve = (id: string, context: Context = {}): Resolution<EntityVariant> =>
    resolveContext(entities.get(id)?.variants ?? [], context)
  function matchingRelations(id: string, options: RelationQuery) {
    const list = options.direction === "in" ? (incoming.get(id) ?? []) : (outgoing.get(id) ?? [])
    return list.filter(
      (relation) =>
        (!options.type || relation.type === options.type) &&
        applies(
          options.direction === "in"
            ? (relation.targetContext ?? relation.context)
            : relation.context,
          options.context,
        ),
    )
  }
  function relationsOf(id: string, options: RelationQuery = {}) {
    return matchingRelations(id, options).sort(relationOrder)
  }
  /** Yield missing entities one frontier at a time so the shard reader can load them before resolving the layer. */
  function* trace(
    id: string,
    context: Context = {},
    { maxSteps, includeEditions }: TraceOptions = {},
  ): Generator<string[], Resolution<TraceStep[]>> {
    if (maxSteps !== undefined && (!Number.isSafeInteger(maxSteps) || maxSteps < 1))
      throw new DocsError("DOCS_TRACE_LIMIT", "maxSteps must be a positive safe integer.", {
        field: "maxSteps",
      })
    const steps: TraceStep[] = []
    const visitKey = (entity: string, edition: Context) =>
      includeEditions ? canonicalJson([entity, edition]) : entity
    const seen = new Set([visitKey(id, context)])
    type PendingStep = Pick<TraceStep, "entity" | "via"> & { context: Context }
    let frontier: PendingStep[] = [{ entity: id, context }]
    while (frontier.length) {
      const missing = frontier
        .filter((step) => !entities.has(step.entity))
        .map((step) => step.entity)
      if (missing.length) yield missing
      const next: PendingStep[] = []
      for (const step of frontier) {
        const found = entities.get(step.entity)
        const resolution = resolveContext(found?.variants ?? [], step.context)
        if (resolution.status !== "exact") {
          if (!step.via) return resolution
          steps.push({
            entity: step.entity,
            type: found?.type ?? "unknown",
            variant: step.entity,
            via: step.via,
            provenance: [],
          })
          continue
        }
        const { variantId, data, provenance } = resolution.value
        steps.push({
          entity: step.entity,
          type: found!.type,
          variant: variantId,
          ...(step.via && { via: step.via }),
          data,
          provenance,
        })
        for (const relation of matchingRelations(step.entity, { context: step.context }).sort(
          traceOrder,
        )) {
          const pinned =
            includeEditions &&
            relation.targetContext !== undefined &&
            ["localizedFrom", "derivesFrom", "variantOf", "supersedes"].includes(relation.type)
          if (
            !pinned &&
            !relation.propagatesImpact &&
            relation.type !== "derivedFrom" &&
            relation.type !== "contains"
          )
            continue
          const nextContext = pinned ? relation.targetContext! : step.context
          const key = visitKey(relation.target, nextContext)
          if (seen.has(key)) continue
          if (seen.size === maxSteps)
            throw new DocsError(
              "DOCS_TRACE_LIMIT",
              `Trace exceeds the requested limit of ${maxSteps} entities.`,
              { field: "maxSteps" },
            )
          seen.add(key)
          next.push({
            entity: relation.target,
            context: nextContext,
            via: {
              relation: relation.id,
              type: relation.type,
              from: step.entity,
              ...(includeEditions && { fromVariant: variantId }),
            },
          })
        }
      }
      frontier = next
    }
    return { status: "exact", value: steps }
  }
  return {
    entities,
    all: () => [...relations.values()],
    add,
    resolve,
    relations: relationsOf,
    trace,
  }
}

/** Read Runtime over a complete in-memory semantic index. It needs no build toolchain, file system or DOM. */
export function createSemanticReader(index: SemanticIndex) {
  const store = createStore()
  store.add(index)
  return {
    entity: (id: string): SemanticEntity | null => store.entities.get(id) ?? null,
    entities: (filter: { type?: string } = {}) =>
      index.entities.filter((entity) => !filter.type || entity.type === filter.type),
    resolve: store.resolve,
    relations: store.relations,
    /**
     * Follow derivedFrom and contains edges from an entity to the facts it is built from, breadth first, and report each
     * step's provenance. Entities with no variant for the context are reported once and not expanded.
     */
    trace(id: string, context: Context = {}, options: TraceOptions = {}) {
      const walk = store.trace(id, context, options)
      let current = walk.next()
      while (!current.done) current = walk.next()
      return current.value
    },
  }
}

/** Expand a serialized shard into entities and relations, restoring the IDs and provenance it stores compactly. */
export function decodeSemanticShard(
  shard: SemanticShard,
): Pick<SemanticIndex, "entities" | "relations"> {
  const sources = (refs: readonly number[]) =>
    refs.map((ref) => {
      if (!Number.isInteger(ref) || !shard.sources[ref])
        throw new DocsError("DOCS_SHARD_INVALID", "Invalid provenance reference.")
      return shard.sources[ref]!
    })
  return {
    entities: shard.entities.map((entity) => ({
      id: entity.id,
      type: entity.type,
      variants: entity.variants.map((variant) => ({
        variantId: variantId(entity.id, variant.context),
        ...variant,
        provenance: sources(variant.provenance),
      })),
    })),
    relations: shard.relations.map(({ provenance, ...relation }) => ({
      id: relationId(
        relation.type,
        relation.source,
        relation.target,
        relation.context,
        relation.targetContext,
      ),
      ...relation,
      provenance: sources(provenance),
    })),
  }
}

/**
 * Read Runtime over a sharded build. It loads only the shards that hold the requested entities and, for trace, the
 * shards of the entities it reaches. Each shard holds a subject's entities and every relation touching them.
 */
export function createSemanticLoader(
  pointer: SemanticPointer,
  readText: (path: string) => Promise<string>,
  options: { digest?: (text: string) => string } = {},
) {
  if (
    pointer.schemaVersion !== 2 ||
    (options.digest && options.digest(canonicalJson(pointer.shards)) !== pointer.revision)
  )
    throw new DocsError("DOCS_SHARD_INVALID", "Invalid semantic pointer schema or revision.")
  const store = createStore()
  const loads = new Map<string, Promise<Pick<SemanticIndex, "entities" | "relations">>>()
  const load = (id: string) => loadSubject(shardKey(id))
  function loadSubject(subject: string) {
    const shard = Object.hasOwn(pointer.shards, subject) ? pointer.shards[subject] : undefined
    if (!shard) return Promise.resolve(null)
    let pending = loads.get(subject)
    if (!pending) {
      pending = (async () => {
        if (
          /[:\\?#%]/.test(shard.path) ||
          shard.path.split("/").some((part) => !part || part === "." || part === "..")
        )
          throw new DocsError("DOCS_SHARD_INVALID", `Invalid shard path for ${subject}.`)
        const text = await readText(shard.path)
        // Earlier CLI releases appended one LF after hashing the canonical JSON payload.
        if (
          options.digest &&
          options.digest(text) !== shard.revision &&
          !(text.endsWith("\n") && options.digest(text.slice(0, -1)) === shard.revision)
        )
          throw new DocsError("DOCS_SHARD_INVALID", `Shard revision differs for ${subject}.`)
        const data: SemanticShard = JSON.parse(text)
        if (
          data.schemaVersion !== 1 ||
          data.subject !== subject ||
          !data.entities.every((entity) => shardKey(entity.id) === subject) ||
          !data.relations.every(
            (edge) => shardKey(edge.source) === subject || shardKey(edge.target) === subject,
          )
        )
          throw new DocsError("DOCS_SHARD_INVALID", `Invalid semantic shard for ${subject}.`)
        const decoded = decodeSemanticShard(data)
        decoded.entities.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
        store.add(decoded)
        return decoded
      })().catch((error) => {
        loads.delete(subject)
        throw error
      })
      loads.set(subject, pending)
    }
    return pending
  }
  return {
    revision: pointer.revision,
    /** Read one exact published subject, including its entities, ordered variants and touching relations. */
    subject: loadSubject,
    /** Subjects whose shards have been read, for cost reporting. */
    loaded: () => [...loads.keys()],
    /** Discover entities in subject then ID order. A prefix limits shard reads; after resumes after an entity ID. */
    async *entities({
      subjectPrefix = "",
      type,
      after,
    }: { subjectPrefix?: string; type?: string; after?: string } = {}) {
      const start = after === undefined ? undefined : shardKey(after)
      for (const subject of Object.keys(pointer.shards).sort()) {
        if (!subject.startsWith(subjectPrefix) || (start !== undefined && subject < start)) continue
        const shard = await loadSubject(subject)
        for (const entity of shard?.entities ?? []) {
          if (subject === start && after !== undefined && entity.id <= after) continue
          if (type === undefined || entity.type === type) yield entity
        }
      }
    },
    async entity(id: string) {
      await load(id)
      return store.entities.get(id) ?? null
    },
    async resolve(id: string, context: Context = {}) {
      await load(id)
      return store.resolve(id, context)
    },
    async relations(id: string, options: RelationQuery = {}) {
      await load(id)
      return store.relations(id, options)
    },
    async trace(id: string, context: Context = {}, options: TraceOptions = {}) {
      const walk = store.trace(id, context, options)
      let current = walk.next()
      while (!current.done) {
        await Promise.all(current.value.map(load))
        current = walk.next()
      }
      return current.value
    },
    /** Read every shard, for full scans such as listing all entities of a type. */
    async loadAll(): Promise<SemanticIndex> {
      await Promise.all(Object.keys(pointer.shards).map(loadSubject))
      const sort = (left: { id: string }, right: { id: string }) =>
        left.id < right.id ? -1 : left.id > right.id ? 1 : 0
      return {
        schemaVersion: 1,
        entities: [...store.entities.values()].sort(sort),
        relations: store.all().sort(sort),
      }
    },
  }
}
