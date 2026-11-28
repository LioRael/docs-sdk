import { resolveDocumentContext } from "./edition-model.js"
import type { Document, Identity, ProjectionLoss, Provenance } from "./model.js"
import { decodeArtifactInventory } from "./artifacts.js"
import type { SourceRole } from "./impact.js"
import { DocsError } from "./model.js"
export type { Resolution } from "./semantic.js"
import { resolveContext, type Resolution, canonicalJson, relationId, shardKey, variantId, type Context, type EntityVariant, type ExternalReference, type Relation, type RelationType, type SemanticEntity,
  type SemanticIndex, type SemanticPointer, type SemanticShard } from "./semantic.js"

export interface Manifest {
  /** Deployment URL prefix. Artifact paths and document routes remain local to this publication. */
  basePath?: string
  schemaVersion: 1
  buildRevision: string
  documents: {
    key: string
    identity: Document["identity"]
    route: string
    title: string
    description?: string
    /** Frontmatter fields Docs SDK does not define, as the author wrote them. */
    meta?: Record<string, unknown>
    mode: Document["mode"]
    template?: Document["template"]
    provenance: Provenance[]
    markdown: string
    sections: { id: string; title?: string; markdown: string; provenance: Provenance[]
      /** Added in M6. Headings inside the section with their anchors, for outlines and links. */
      headings?: { id: string; text: string; depth: number }[] }[]
    /** Added in M5. What each target could not express, per section. Absent when every target is complete. */
    losses?: (ProjectionLoss & { section: string })[]
  }[]
  /** Inputs and diagnostics of explicitly registered, page-independent providers. */
  providers?: readonly import("./providers.js").ProviderReceipt[]
  /** Added in M2. Absent in older builds; readers that ignore it keep working. */
  semantic?: SemanticPointer
  /**
   * Added in M3. The project snapshot the build was made from. `toolchain` is the lockfile revision; `roles` names
   * files whose change is attributed to the whole build rather than to entities.
   */
  snapshot?: { schemaVersion: 1; revision: string; sourceMapRevision?: string; environmentRevision?: string; presentationRevision?: string; projectionInputs?: Record<string, string | null>; toolchain?: string; lockfiles?: Record<string, string>; roles: Record<string, SourceRole> }
  /** Added in M3. Source path → dependent entity variants, for impact analysis. */
  dependencies?: { path: string; revision: string }
  /** Added in M4. Section-edition search index, ranked with BM25 by `createSearch`. */
  search?: { path: string; revision: string; entries: number }
  /** Added in M8. Old URLs and where they now live; each `from` has a static redirect page. */
  redirects?: { from: string; to: string }[]
  /** Added in M3. Documentation contract results for this build. */
  contracts?: { path: string; status: "pass" | "fail"; errors: number; warnings: number; waived: number }
}

export function documentKey(identity: Identity) {
  return JSON.stringify([identity.scope, identity.id, Object.entries(identity.dimensions ?? {})
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)])
}

export function createReader(manifest: Manifest, readText: (path: string) => Promise<string>) {
  const documents = new Map(manifest.documents.map(document => [document.key, document]))
  const routes = new Map(manifest.documents.map(document => [document.route, document]))
  const redirects = new Map(manifest.redirects?.map(redirect => [redirect.from, redirect.to]))
  const editions = new Map<string, Manifest["documents"]>()
  for (const document of manifest.documents) {
    const key = JSON.stringify([document.identity.scope, document.identity.id])
    editions.set(key, [...editions.get(key) ?? [], document])
  }
  const lookup = (identity: Identity) => documents.get(documentKey(identity)) ?? null
  return {
    lookup,
    /** Resolve an HTTP pathname using the publication's canonical routes and declared aliases. */
    route(pathname: string) {
      const prefix = manifest.basePath ?? ""
      if (prefix && pathname === prefix) return { status: "redirect" as const, to: prefix + "/" }
      if (!pathname.startsWith(prefix + "/")) return { status: "not-found" as const }
      const local = pathname.slice(prefix.length)
      const path = local.endsWith("/") ? local : local + "/"
      const document = routes.get(path)
      if (document) return local === path ? { status: "document" as const, document } : { status: "redirect" as const, to: prefix + path }
      const to = redirects.get(path)
      return to === undefined ? { status: "not-found" as const } : { status: "redirect" as const, to: prefix + to }
    },
    resolveCompatible(identity: Identity) {
      return resolveDocumentContext(editions.get(JSON.stringify([identity.scope, identity.id])) ?? [], identity.dimensions ?? {})
    },
    /** Like lookup, but explains a miss: the document does not exist, or exists only in other editions. */
    resolve(identity: Identity): Resolution<Manifest["documents"][number]> {
      const exact = lookup(identity)
      if (exact) return { status: "exact", value: exact }
      const available = editions.get(JSON.stringify([identity.scope, identity.id]))
      return available ? { status: "unsupported-context", available: available.map(item => item.identity.dimensions) }
        : { status: "not-found" }
    },
    /**
     * Read a document edition, one section, or the part of a section under one heading (its anchor, as search results
     * and `headings` name it): the heading line through the line before the next heading at the same or a higher level.
     */
    async read(identity: Identity, sectionId?: string, headingId?: string) {
      const document = lookup(identity)
      const target = sectionId === undefined ? document : document?.sections.find(section => section.id === sectionId)
      if (!target) return null
      const markdown = await readText(target.markdown)
      if (headingId === undefined) return { ...target, markdown }
      if (!("headings" in target)) return null
      const headings = target.headings ?? []
      const index = headings.findIndex(heading => heading.id === headingId)
      if (index === -1) return null
      const { headingLines } = await import("./markdown-parser.js")
      const lines = headingLines(markdown).slice(target.title ? 1 : 0)
      if (lines.length !== headings.length) return null
      const end = headings.findIndex((heading, position) => position > index && heading.depth <= headings[index]!.depth)
      const text = markdown.split("\n").slice(lines[index], end === -1 ? undefined : lines[end]).join("\n").trim() + "\n"
      return { ...target, heading: headings[index]!, markdown: text }
    },
  }
}

export interface PublicationHost {
  readBytes(path: string): Promise<Uint8Array>
  sha256(bytes: Uint8Array): string | Promise<string>
}
async function pinnedArtifacts(inventoryRevision: string, host: PublicationHost) {
  const invalid = (source: string, message: string) => new DocsError("DOCS_ARTIFACT_INTEGRITY", message, { source })
  const bytes = await host.readBytes("artifacts.json")
  if (await host.sha256(bytes) !== inventoryRevision) throw invalid("artifacts.json", "Inventory revision differs from the expected SHA-256.")
  const inventory = decodeArtifactInventory(bytes)
  async function readBytes(path: string) {
    if (!Object.hasOwn(inventory.files, path)) throw invalid(path, "Artifact is absent from the pinned publication.")
    const expected = inventory.files[path]!
    const content = await host.readBytes(path)
    if (content.byteLength !== expected.bytes || await host.sha256(content) !== expected.sha256)
      throw invalid(path, "Artifact bytes differ from the pinned publication.")
    return content
  }
  return { files: inventory.files, inventoryBytes: bytes, buildRevision: inventory.buildRevision, readBytes }
}

/** Yield the manifest, the remaining verified files, then the exact inventory bytes as a receipt for the complete copy. */
export async function* readPublicationArtifacts(inventoryRevision: string, host: PublicationHost) {
  const artifacts = await pinnedArtifacts(inventoryRevision, host)
  const manifest = await artifacts.readBytes("manifest.json")
  pinnedManifest(manifest, artifacts.buildRevision)
  yield { path: "manifest.json", bytes: manifest }
  for (const path of Object.keys(artifacts.files)) {
    if (path !== "manifest.json") yield { path, bytes: await artifacts.readBytes(path) }
  }
  yield { path: "artifacts.json", bytes: artifacts.inventoryBytes }
}

function pinnedManifest(bytes: Uint8Array, buildRevision: string): Manifest {
  const manifest = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes))
  if (manifest?.buildRevision !== buildRevision)
    throw new DocsError("DOCS_ARTIFACT_INTEGRITY", "Manifest and inventory name different builds.", { source: "manifest.json" })
  return manifest
}

/** Open a publication by its externally retained SHA-256, verifying only the files a caller reads. */
export async function openPinnedReader(inventoryRevision: string, host: PublicationHost) {
  const { readBytes, buildRevision } = await pinnedArtifacts(inventoryRevision, host)
  const readText = async (path: string) => new TextDecoder("utf-8", { fatal: true }).decode(await readBytes(path))
  const manifest = pinnedManifest(await readBytes("manifest.json"), buildRevision)
  return { buildRevision, manifest, reader: createReader(manifest, readText), readBytes, readText }
}

export type { ExternalReference } from "./semantic.js"

export function createReferenceReader(publications: readonly { project: string; inventoryRevision: string; host: PublicationHost }[]) {
  async function open(revision: string, host: PublicationHost) {
    const publication = await openPinnedReader(revision, host)
    if (!publication.manifest.semantic) throw new DocsError("DOCS_SEMANTIC_MISSING", "This publication has no semantic index.")
    return createSemanticLoader(publication.manifest.semantic, publication.readText)
  }
  type Entry = { host: PublicationHost; reader?: ReturnType<typeof open> }
  const projects = new Map<string, Map<string, Entry>>()
  for (const { project, inventoryRevision, host } of publications) {
    const versions = projects.get(project) ?? new Map<string, Entry>()
    if (!project.trim() || !/^[a-f0-9]{64}$/.test(inventoryRevision) || versions.has(inventoryRevision))
      throw new DocsError("DOCS_REFERENCE_INVALID", "Expected a distinct project and SHA-256 publication pair.", { source: project })
    versions.set(inventoryRevision, { host })
    projects.set(project, versions)
  }
  async function lookup({ project, inventoryRevision }: ExternalReference) {
    const versions = projects.get(project)
    if (!versions) return { status: "unknown-project" as const, project }
    const entry = versions.get(inventoryRevision)
    if (!entry) return { status: "unknown-publication" as const, project, inventoryRevision }
    entry.reader ??= open(inventoryRevision, entry.host).catch(error => { delete entry.reader; throw error })
    return { status: "opened" as const, reader: await entry.reader }
  }
  async function resolve(reference: ExternalReference) {
    const opened = await lookup(reference)
    return opened.status === "opened" ? opened.reader.resolve(reference.entity, reference.context) : opened
  }
  async function trace(start: ExternalReference, maxSteps = 64) {
    if (!Number.isSafeInteger(maxSteps) || maxSteps < 1) throw new DocsError("DOCS_TRACE_LIMIT", "Expected a positive traversal bound.")
    const pending: { reference: ExternalReference; from?: number }[] = []
    const seen = new Set<string>()
    function add(reference: ExternalReference, from?: number) {
      const key = canonicalJson([reference.project, reference.inventoryRevision, reference.entity, reference.context ?? {}])
      if (seen.has(key)) return
      if (pending.length >= maxSteps) throw new DocsError("DOCS_TRACE_LIMIT", `Trace exceeds ${maxSteps} references.`)
      seen.add(key)
      pending.push({ reference, ...(from !== undefined && { from }) })
    }
    add(start)
    const steps: { reference: ExternalReference; from?: number; result: Awaited<ReturnType<typeof resolve>> }[] = []
    for (const [position, step] of pending.entries()) {
      const opened = await lookup(step.reference)
      const context = step.reference.context ?? {}
      const result = opened.status === "opened" ? await opened.reader.resolve(step.reference.entity, context) : opened
      steps.push({ ...step, result })
      if (opened.status !== "opened" || result.status !== "exact") continue
      for (const edge of await opened.reader.relations(step.reference.entity, { context })) {
        if (edge.type === "contains" || edge.type === "derivedFrom" || edge.type === "references")
          add({ ...step.reference, entity: edge.target, context: edge.targetContext ?? context }, position)
      }
      for (const ref of result.value.externalReferences ?? []) add(ref, position)
    }
    return steps
  }

  /** Check only the supplied consumer roots. A missing registration or edition stays visible in the report. */
  async function consumers(target: ExternalReference, roots: readonly ExternalReference[], maxSteps = 64) {
    const resolved = await resolve(target)
    if (resolved.status !== "exact") return resolved
    const matches: { root: ExternalReference; path: ExternalReference[] }[] = []
    const unchecked: { root: ExternalReference; reference: ExternalReference; reason: string }[] = []
    for (const root of roots) {
      const steps = await trace(root, maxSteps)
      let match: number | undefined
      for (const [index, step] of steps.entries()) {
        if (step.result.status !== "exact") unchecked.push({ root, reference: step.reference, reason: step.result.status })
        else if (match === undefined && step.reference.project === target.project && step.reference.inventoryRevision === target.inventoryRevision
          && step.result.value.variantId === resolved.value.variantId) match = index
      }
      if (match !== undefined) {
        const path: ExternalReference[] = []
        for (let index: number | undefined = match; index !== undefined; index = steps[index]!.from)
          path.push(steps[index]!.reference)
        matches.push({ root, path: path.reverse() })
      }
    }
    return { status: "exact" as const, target, consumers: matches, unchecked }
  }
  return { resolve, trace, consumers }
}

export interface TraceStep {
  entity: string
  type: SemanticEntity["type"]
  variant: string
  /** The relation followed to reach this entity; absent for the starting entity. */
  via?: { relation: string; type: RelationType; from: string }
  /** The variant's facts, such as a prop's type and required flag. Absent when the entity has no variant for the context. */
  data?: unknown
  provenance: Provenance[]
}
export type RelationQuery = { type?: RelationType; direction?: "out" | "in"; context?: Context }

const applies = (required?: Context, context?: Context) => !context || !required
  || Object.entries(required).every(([key, value]) => context[key] === value)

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
  function relationsOf(id: string, options: RelationQuery = {}) {
    const list = options.direction === "in" ? incoming.get(id) ?? [] : outgoing.get(id) ?? []
    return list.filter(relation => (!options.type || relation.type === options.type) && applies(options.direction === "in" ? relation.targetContext ?? relation.context : relation.context, options.context))
      .sort((left, right) => (left.order ?? Infinity) - (right.order ?? Infinity))
  }
  /** Breadth-first walk over derivedFrom and contains. Targets that do not resolve exactly are listed but not expanded. */
  function trace(id: string, context: Context = {}, { maxSteps }: { maxSteps?: number } = {}): Resolution<TraceStep[]> {
    if (maxSteps !== undefined && (!Number.isSafeInteger(maxSteps) || maxSteps < 1))
      throw new DocsError("DOCS_TRACE_LIMIT", "maxSteps must be a positive safe integer.", { field: "maxSteps" })
    const start = resolve(id, context)
    if (start.status !== "exact") return start
    const steps: (TraceStep & { expand: boolean })[] = [{ entity: id, type: entities.get(id)!.type, variant: start.value.variantId,
      data: start.value.data, provenance: start.value.provenance, expand: true }]
    const seen = new Set([id])
    for (let cursor = 0; cursor < steps.length; cursor++) {
      const step = steps[cursor]!
      if (!step.expand) continue
      for (const relation of relationsOf(step.entity, { context })) {
        if (!["derivedFrom", "contains"].includes(relation.type) || seen.has(relation.target)) continue
        if (steps.length === maxSteps)
          throw new DocsError("DOCS_TRACE_LIMIT", `Trace exceeds the requested limit of ${maxSteps} entities.`, { field: "maxSteps" })
        seen.add(relation.target)
        const target = resolve(relation.target, context)
        steps.push({ entity: relation.target, type: entities.get(relation.target)?.type ?? "unknown",
          variant: target.status === "exact" ? target.value.variantId : relation.target,
          via: { relation: relation.id, type: relation.type, from: step.entity },
          ...(target.status === "exact" ? { data: target.value.data } : {}),
          provenance: target.status === "exact" ? target.value.provenance : [], expand: target.status === "exact" })
      }
    }
    return { status: "exact", value: steps.map(({ expand: _expand, ...step }) => step) }
  }
  return { entities, all: () => [...relations.values()], add, resolve, relations: relationsOf, trace }
}

/** Read Runtime over a complete in-memory semantic index. It needs no build toolchain, file system or DOM. */
export function createSemanticReader(index: SemanticIndex) {
  const store = createStore()
  store.add(index)
  return {
    entity: (id: string): SemanticEntity | null => store.entities.get(id) ?? null,
    entities: (filter: { type?: string } = {}) => index.entities.filter(entity => !filter.type || entity.type === filter.type),
    resolve: store.resolve,
    relations: store.relations,
    /**
     * Follow derivedFrom and contains edges from an entity to the facts it is built from, breadth first, and report each
     * step's provenance. Entities with no variant for the context are reported once and not expanded.
     */
    trace: store.trace,
  }
}

/** Expand a serialized shard into entities and relations, restoring the IDs and provenance it stores compactly. */
export function decodeSemanticShard(shard: SemanticShard): Pick<SemanticIndex, "entities" | "relations"> {
  const sources = (refs: readonly number[]) => refs.map(ref => {
    if (!Number.isInteger(ref) || !shard.sources[ref]) throw new DocsError("DOCS_SHARD_INVALID", "Invalid provenance reference.")
    return shard.sources[ref]!
  })
  return {
    entities: shard.entities.map(entity => ({ id: entity.id, type: entity.type, variants: entity.variants.map(variant => ({
      variantId: variantId(entity.id, variant.context), ...variant, provenance: sources(variant.provenance) })) })),
    relations: shard.relations.map(({ provenance, ...relation }) => ({
      id: relationId(relation.type, relation.source, relation.target, relation.context, relation.targetContext), ...relation,
      provenance: sources(provenance) })),
  }
}

/**
 * Read Runtime over a sharded build. It loads only the shards that hold the requested entities and, for trace, the
 * shards of the entities it reaches. Each shard holds a subject's entities and every relation touching them.
 */
export function createSemanticLoader(pointer: SemanticPointer, readText: (path: string) => Promise<string>,
  options: { digest?: (text: string) => string } = {}) {
  if (pointer.schemaVersion !== 2 || options.digest && options.digest(canonicalJson(pointer.shards)) !== pointer.revision)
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
        if (/[:\\?#%]/.test(shard.path) || shard.path.split("/").some(part => !part || part === "." || part === ".."))
          throw new DocsError("DOCS_SHARD_INVALID", `Invalid shard path for ${subject}.`)
        const text = await readText(shard.path)
        // Earlier CLI releases appended one LF after hashing the canonical JSON payload.
        if (options.digest && options.digest(text) !== shard.revision
          && !(text.endsWith("\n") && options.digest(text.slice(0, -1)) === shard.revision))
          throw new DocsError("DOCS_SHARD_INVALID", `Shard revision differs for ${subject}.`)
        const data: SemanticShard = JSON.parse(text)
        if (data.schemaVersion !== 1 || data.subject !== subject || !data.entities.every(entity => shardKey(entity.id) === subject)
          || !data.relations.every(edge => shardKey(edge.source) === subject || shardKey(edge.target) === subject))
          throw new DocsError("DOCS_SHARD_INVALID", `Invalid semantic shard for ${subject}.`)
        const decoded = decodeSemanticShard(data)
        decoded.entities.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
        store.add(decoded)
        return decoded
      })().catch(error => { loads.delete(subject); throw error })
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
    async *entities({ subjectPrefix = "", type, after }: { subjectPrefix?: string; type?: string; after?: string } = {}) {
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
    async entity(id: string) { await load(id); return store.entities.get(id) ?? null },
    async resolve(id: string, context: Context = {}) { await load(id); return store.resolve(id, context) },
    async relations(id: string, options: RelationQuery = {}) { await load(id); return store.relations(id, options) },
    async trace(id: string, context: Context = {}, options: { maxSteps?: number } = {}) {
      await load(id)
      for (;;) {
        const result = store.trace(id, context, options)
        if (result.status !== "exact") return result
        const missing = result.value.filter(step => !store.entities.has(step.entity) && !loads.has(shardKey(step.entity))
          && Object.hasOwn(pointer.shards, shardKey(step.entity)))
        if (!missing.length) return result
        await Promise.all(missing.map(step => load(step.entity)))
      }
    },
    /** Read every shard, for full scans such as listing all entities of a type. */
    async loadAll(): Promise<SemanticIndex> {
      await Promise.all(Object.keys(pointer.shards).map(loadSubject))
      const sort = (left: { id: string }, right: { id: string }) => left.id < right.id ? -1 : left.id > right.id ? 1 : 0
      return { schemaVersion: 1, entities: [...store.entities.values()].sort(sort), relations: store.all().sort(sort) }
    },
  }
}

export * from "./navigation.js"
export * from "./edition-model.js"
export * from "./impact.js"
export * from "./contracts.js"
export * from "./search.js"
export * from "./artifacts.js"
export { auditReferenceCoverage, type CoveragePage } from "./coverage.js"
