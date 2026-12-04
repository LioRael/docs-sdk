import { collectDependants } from "./dependency-impact.js"
import type {
  Context,
  ExternalReference,
  Relation,
  SemanticEntity,
  SemanticIndex,
} from "./semantic.js"
import { canonicalJson, variantId } from "./semantic.js"

/** Source path → the entity variants whose own or outgoing relation evidence names it. Derived from the semantic index, never maintained by hand. */
export interface SourceIndex {
  schemaVersion: 1
  sources: Record<string, { revisions: string[]; variants: string[] }>
  /** Site-local public files referenced by recorded document links. Older builds omit this field. */
  publicAssets?: Record<string, { route: string; sections: string[] }[]>
  /** Provider assets indexed by their site-local URL path. */
  providerAssets?: SourceIndex["publicAssets"]
}

/**
 * Files whose change cannot be attributed to individual entities. `toolchain` (lockfile, package manifest) and `project`
 * (the project definition, which can change any document) invalidate everything; `projection` (such as a stylesheet)
 * changes rendered output but no facts.
 */
export type { SourceRole } from "@docs-sdk-dev/reader"
import type { SourceRole } from "@docs-sdk-dev/reader"
export interface FileChange {
  path: string
  change: "modified" | "added" | "removed"
}

export interface ImpactReport {
  coverage: "complete" | "conservative"
  /** rebuild-all when any change could affect documents the index cannot name. */
  recommendation: "none" | "rebuild-affected" | "rebuild-all"
  changes: (FileChange & {
    attribution: SourceRole | "dependants" | "unknown-effect" | "no-dependants"
    dependants: number
  })[]
  documents: {
    entity: string
    variant: string
    context: Context
    title?: string
    route?: string
    sections: string[]
    causes: string[]
  }[]
  entities: Record<string, string[]>
}

/** Minimal read interface. Both createSemanticReader and createSemanticLoader satisfy it. */
export interface ImpactSemantics {
  entity(id: string): SemanticEntity | null | Promise<SemanticEntity | null>
  relations(id: string, options: { direction: "in" }): Relation[] | Promise<Relation[]>
}

const sort = (left: string, right: string) => (left < right ? -1 : left > right ? 1 : 0)
const compatible = (left: Context | undefined, right: Context | undefined) =>
  !left ||
  !right ||
  Object.entries(left).every(([key, value]) => !(key in right) || right[key] === value)
const entityOf = (variant: string) => variant.split("@")[0]!

const exactOwner = (edge: Relation) =>
  edge.type === "derivesFrom" || (edge.type === "contains" && edge.source.startsWith("document:"))

export function buildSourceIndex(index: SemanticIndex): SourceIndex {
  const sources = new Map<string, { revisions: Set<string>; variants: Set<string> }>()
  function record(variant: string, items: Relation["provenance"]) {
    for (const item of items) {
      let entry = sources.get(item.source)
      if (!entry) sources.set(item.source, (entry = { revisions: new Set(), variants: new Set() }))
      if (item.revision) entry.revisions.add(item.revision)
      entry.variants.add(variant)
    }
  }
  const entities = new Map(index.entities.map((entity) => [entity.id, entity]))
  for (const entity of index.entities)
    for (const variant of entity.variants) record(variant.variantId, variant.provenance)
  for (const edge of index.relations) {
    for (const variant of entities.get(edge.source)?.variants ?? []) {
      if (
        exactOwner(edge)
          ? variant.variantId === variantId(edge.source, edge.context)
          : compatible(variant.context, edge.context)
      )
        record(variant.variantId, edge.provenance)
    }
  }
  return {
    schemaVersion: 1,
    sources: Object.fromEntries(
      [...sources]
        .sort(([left], [right]) => sort(left, right))
        .map(([path, entry]) => [
          path,
          { revisions: [...entry.revisions].sort(), variants: [...entry.variants].sort() },
        ]),
    ),
  }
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
  const affected = new Map<
    string,
    { entity: SemanticEntity; context: Context; causes: Set<string> }
  >()
  const queue: string[] = []
  const entities = new Map<string, SemanticEntity | null>()
  const load = async (id: string) => {
    if (!entities.has(id)) entities.set(id, await options.semantic.entity(id))
    return entities.get(id)!
  }
  async function mark(entity: SemanticEntity, context: Context, causes: Iterable<string>) {
    const id = variantId(entity.id, context)
    let entry = affected.get(id)
    if (!entry) affected.set(id, (entry = { entity, context, causes: new Set() }))
    const before = entry.causes.size
    for (const cause of causes) entry.causes.add(cause)
    if (entry.causes.size > before) queue.push(id)
  }

  const changes: ImpactReport["changes"] = []
  for (const change of [...options.changes].sort((left, right) => sort(left.path, right.path))) {
    const role = roles[change.path]
    const seeds = Object.hasOwn(options.sources.sources, change.path)
      ? options.sources.sources[change.path]!.variants
      : []
    const attribution =
      role ??
      (seeds.length
        ? "dependants"
        : code.test(change.path) && change.change !== "removed"
          ? "unknown-effect"
          : "no-dependants")
    changes.push({ ...change, attribution, dependants: seeds.length })
    for (const seed of seeds) {
      const entity = await load(entityOf(seed))
      const variant = entity?.variants.find((item) => item.variantId === seed)
      if (entity && variant) await mark(entity, variant.context, [change.path])
    }
  }

  while (queue.length) {
    const current = affected.get(queue.shift()!)!
    for (const relation of await options.semantic.relations(current.entity.id, {
      direction: "in",
    })) {
      if (
        (!relation.propagatesImpact &&
          relation.type !== "derivedFrom" &&
          relation.type !== "derivesFrom" &&
          relation.type !== "contains") ||
        (exactOwner(relation)
          ? variantId(relation.target, relation.targetContext ?? relation.context) !==
            variantId(current.entity.id, current.context)
          : !compatible(relation.targetContext ?? relation.context, current.context))
      )
        continue
      const source = await load(relation.source)
      for (const variant of source?.variants ?? []) {
        if (
          exactOwner(relation)
            ? variant.variantId === variantId(relation.source, relation.context)
            : compatible(variant.context, relation.context ?? current.context)
        )
          await mark(source!, variant.context, current.causes)
      }
    }
  }

  // Section IDs are `section:<document path>#<section>`; group them under their document variant in one pass.
  const sections = new Map<string, string[]>()
  for (const entry of affected.values()) {
    if (entry.entity.type !== "section") continue
    const [path, section] = entry.entity.id.slice("section:".length).split("#") as [string, string]
    const owner = variantId(`document:${path}`, entry.context)
    sections.set(owner, [...(sections.get(owner) ?? []), section])
  }
  const documents: ImpactReport["documents"] = []
  const grouped: Record<string, string[]> = Object.create(null)
  for (const [id, entry] of affected) {
    if (entry.entity.type === "document") {
      const variant = entry.entity.variants.find((item) => item.variantId === id)!
      const data = variant.data as { title?: string; route?: string }
      documents.push({
        entity: entry.entity.id,
        variant: id,
        context: entry.context,
        ...(data.title !== undefined && { title: data.title }),
        ...(data.route !== undefined && { route: data.route }),
        sections: (sections.get(id) ?? []).sort(),
        causes: [...entry.causes].sort(),
      })
    } else if (entry.entity.type !== "section") (grouped[entry.entity.type] ??= []).push(id)
  }
  const global = changes.some((change) =>
    ["toolchain", "project", "unknown-effect"].includes(change.attribution),
  )
  return {
    coverage: global ? "conservative" : "complete",
    recommendation: global
      ? "rebuild-all"
      : documents.length || changes.some((change) => change.attribution === "projection")
        ? "rebuild-affected"
        : "none",
    changes,
    documents: documents.sort((left, right) => sort(left.variant, right.variant)),
    entities: Object.fromEntries(
      Object.entries(grouped)
        .sort(([left], [right]) => sort(left, right))
        .map(([type, ids]) => [type, ids.sort()]),
    ),
  }
}

export type VariantChange = "added" | "removed" | "modified"
export interface SemanticDiff {
  /** Dependency consumers before or after the change, including pages whose rendered section text is unchanged. */
  dependants: { document: string; causes: string[] }[]
  documents: {
    entity: string
    variant: string
    context: Context
    title?: string
    route?: string
    change: VariantChange
    sections: { id: string; change: VariantChange }[]
    causes: string[]
  }[]
  entities: Record<string, { variant: string; change: VariantChange; causes: string[] }[]>
  relations: {
    id: string
    source: string
    target: string
    change: VariantChange
    causes: string[]
  }[]
  externalReferences?: { source: string; target: ExternalReference; change: "added" | "removed" }[]
  evidence: { kind: "entity" | "relation"; id: string; causes: string[] }[]
  /** A document was added, removed, renamed or moved, so every page's navigation changes. */
  navigation: boolean
}

/**
 * Compare two semantic indexes variant by variant on their data, not their revisions: revisions include whole-file
 * source revisions, so any edit to a file would change every entity it defines. Data equality is the precise test of
 * whether a fact or a section's content changed. `changedFiles` explains causes: the changed files a variant's
 * provenance names, before or after. An empty cause list means the change came from code the index cannot attribute,
 * such as a helper the project definition imports.
 */
export function diffSemanticIndexes(
  before: SemanticIndex,
  after: SemanticIndex,
  changedFiles: readonly string[] = [],
): SemanticDiff {
  type Entry = { entity: SemanticEntity; variant: SemanticEntity["variants"][number]; data: string }
  const table = (index: SemanticIndex) =>
    new Map(
      index.entities.flatMap((entity) =>
        entity.variants.map(
          (variant) =>
            [
              variant.variantId,
              {
                entity,
                variant,
                data: canonicalJson([
                  variant.data,
                  variant.externalReferences ?? [],
                  variant.priority ?? 0,
                ]),
              },
            ] as [string, Entry],
        ),
      ),
    )
  const old = table(before)
  const next = table(after)
  const files = new Set(changedFiles)
  const external: NonNullable<SemanticDiff["externalReferences"]> = []
  const changes = new Map<string, { change: VariantChange; entry: Entry; causes: string[] }>()
  for (const id of new Set([...old.keys(), ...next.keys()])) {
    const left = old.get(id)
    const right = next.get(id)
    const change: VariantChange | null = !left
      ? "added"
      : !right
        ? "removed"
        : left.data === right.data
          ? null
          : "modified"
    if (!change) continue
    const refs = (entry?: Entry) =>
      new Map(entry?.variant.externalReferences?.map((ref) => [canonicalJson(ref), ref]))
    const previous = refs(left),
      current = refs(right)
    for (const [key, target] of previous)
      if (!current.has(key)) external.push({ source: id, target, change: "removed" })
    for (const [key, target] of current)
      if (!previous.has(key)) external.push({ source: id, target, change: "added" })
    const causes = [
      ...new Set(
        [...(left?.variant.provenance ?? []), ...(right?.variant.provenance ?? [])]
          .map((item) => item.source)
          .filter((source) => files.has(source)),
      ),
    ].sort()
    changes.set(id, { change, entry: (right ?? left)!, causes })
  }

  const relationTable = (index: SemanticIndex) =>
    new Map(index.relations.map((edge) => [edge.id, edge]))
  const previousEdges = relationTable(before)
  const currentEdges = relationTable(after)
  const relations: SemanticDiff["relations"] = []
  const evidence: SemanticDiff["evidence"] = []
  const causesOf = (...groups: { source: string }[][]) =>
    [
      ...new Set(
        groups
          .flat()
          .map((item) => item.source)
          .filter((source) => files.has(source)),
      ),
    ].sort()
  const evidenceKey = (items: readonly unknown[]) => canonicalJson(items.map(canonicalJson).sort())
  for (const [id, entry] of next) {
    const previous = old.get(id)
    if (
      previous &&
      evidenceKey(previous.variant.provenance) !== evidenceKey(entry.variant.provenance)
    )
      evidence.push({
        kind: "entity",
        id,
        causes: causesOf(previous.variant.provenance, entry.variant.provenance),
      })
  }
  for (const id of new Set([...previousEdges.keys(), ...currentEdges.keys()])) {
    const previous = previousEdges.get(id)
    const current = currentEdges.get(id)
    const edge = current ?? previous!
    if (previous && current) {
      if (evidenceKey(previous.provenance) !== evidenceKey(current.provenance))
        evidence.push({
          kind: "relation",
          id,
          causes: causesOf(previous.provenance, current.provenance),
        })
      if (previous.order === current.order && previous.evidence === current.evidence) continue
    }
    relations.push({
      id,
      source: edge.source,
      target: edge.target,
      causes: causesOf(previous?.provenance ?? [], current?.provenance ?? []),
      change: !previous ? "added" : !current ? "removed" : "modified",
    })
  }

  const documents = new Map<string, SemanticDiff["documents"][number]>()
  const documentOf = (entry: Entry) => {
    const id = variantId(entry.entity.id, entry.variant.context)
    let document = documents.get(id)
    if (!document) {
      const data = entry.variant.data as { title?: string; route?: string }
      documents.set(
        id,
        (document = {
          entity: entry.entity.id,
          variant: id,
          context: entry.variant.context,
          ...(data.title !== undefined && { title: data.title }),
          ...(data.route !== undefined && { route: data.route }),
          change: "modified",
          sections: [],
          causes: [],
        }),
      )
    }
    return document
  }
  const entities: SemanticDiff["entities"] = Object.create(null)
  let navigation = false
  for (const [id, { change, entry, causes }] of changes) {
    if (entry.entity.type === "document") {
      const document = documentOf(entry)
      document.change = change
      document.causes.push(...causes)
      const left = old.get(id)?.variant.data as { title?: string; route?: string } | undefined
      const right = next.get(id)?.variant.data as { title?: string; route?: string } | undefined
      if (change !== "modified" || left?.title !== right?.title || left?.route !== right?.route)
        navigation = true
    } else if (entry.entity.type === "section") {
      const [path, section] = entry.entity.id.slice("section:".length).split("#") as [
        string,
        string,
      ]
      const owner =
        next.get(variantId(`document:${path}`, entry.variant.context)) ??
        old.get(variantId(`document:${path}`, entry.variant.context))
      if (!owner) continue
      const document = documentOf(owner)
      document.sections.push({ id: section, change })
      document.causes.push(...causes)
    } else (entities[entry.entity.type] ??= []).push({ variant: id, change, causes })
  }
  const sort = (left: string, right: string) => (left < right ? -1 : left > right ? 1 : 0)
  const affected = new Map<string, Set<string>>()
  const changedVariants = new Set(changes.keys())
  const changedEdges = new Set(relations.map((edge) => edge.id))
  collectDependants(before, changedVariants, changedEdges, affected)
  collectDependants(after, changedVariants, changedEdges, affected)
  return {
    ...(external.length && {
      externalReferences: external.sort(
        (a, b) =>
          sort(a.source, b.source) || sort(canonicalJson(a.target), canonicalJson(b.target)),
      ),
    }),
    dependants: [...affected]
      .sort(([a], [b]) => sort(a, b))
      .map(([document, causes]) => ({ document, causes: [...causes].sort() })),
    documents: [...documents.values()]
      .sort((left, right) => sort(left.variant, right.variant))
      .map((document) => ({
        ...document,
        sections: document.sections.sort((left, right) => sort(left.id, right.id)),
        causes: [...new Set(document.causes)].sort(),
      })),
    entities: Object.fromEntries(
      Object.entries(entities)
        .sort(([left], [right]) => sort(left, right))
        .map(([type, list]) => [
          type,
          list.sort((left, right) => sort(left.variant, right.variant)),
        ]),
    ),
    relations: relations.sort((a, b) => sort(a.id, b.id)),
    evidence: evidence.sort((a, b) => sort(a.id, b.id) || sort(a.kind, b.kind)),
    navigation,
  }
}
