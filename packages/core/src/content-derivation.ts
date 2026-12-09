import {
  canonicalJson,
  createDimensionRegistry,
  doc,
  documentEntityId,
  isEntityId,
  resolveContext,
  validateContext,
  variantId,
  type Context,
  type DimensionDeclaration,
  type EntityVariant,
  type RegisteredDimension,
  type RevisionPin,
  type RelationContribution,
  type SemanticDiagnostic,
  type SemanticIndex,
} from "@docs-sdk-dev/reader"
import type { EditionPolicy } from "./editions.js"
import { DocsError, type Document } from "./model.js"

export type RevisionKind = "revision" | "authored"
type SourceOptions = { context?: Context; track?: RevisionKind }
export type DerivationSource =
  | string
  | ({ document: string } & SourceOptions)
  | ({ entity: string } & SourceOptions)
  | (Pick<ReturnType<typeof doc>, "scope" | "id"> & SourceOptions)
export type ContentDerivation = false | DerivationSource | readonly DerivationSource[]

export const derivationRevisionDomains = ["authored", "content", "fact"] as const
export type DerivationRevisionDomain = (typeof derivationRevisionDomains)[number]
export type DerivationPin = RevisionPin<DerivationRevisionDomain> & {
  verification?: "unverifiable"
}
export type DerivationAcknowledgements = Readonly<
  Record<string, Readonly<Record<string, DerivationPin>>>
>
export type DerivationStatus = "missing" | "untracked" | "stale" | "current" | "unverifiable"
/**
 * The review record of a generated edition whose translated text comes from a field overlay. The build verifies
 * each overlay field's `from` value against the source edition's generated text, so a changed source string fails
 * the build. `pending` lists the source text fields the edition reads that have no verified overlay field yet.
 */
export interface DerivationOverlay {
  /** The overlay file that records the reviewed fields. */
  source: string
  pending: readonly (readonly string[])[]
}
export interface DerivationEndpoint {
  document: string
  variantId: string
  context: Context
  domain: DerivationRevisionDomain
  revision?: string
  route?: string
  file?: string
}
export interface DerivationRow {
  target: DerivationEndpoint
  source: DerivationEndpoint
  dimension?: string
  status: DerivationStatus
  missing?: "source" | "target"
  acknowledged?: DerivationPin
  /** Set when a field overlay, not an acknowledgement, records the review of this edition. */
  overlay?: DerivationOverlay
}
export interface DerivationFilter {
  document?: string | readonly string[]
  scope?: string
  context?: Context
  dimension?: string
  source?: string
  status?: DerivationStatus
}
export interface DerivationOptions {
  acknowledgements?: DerivationAcknowledgements
  dimensionDeclarations?: readonly DimensionDeclaration[]
  dimensions?: readonly string[]
  editions?: EditionPolicy
  filter?: DerivationFilter
}

interface Source {
  id: string
  context?: Context
  track: RevisionKind
}

function normalizeSource(value: unknown, source?: string): Source {
  const invalid = () =>
    new DocsError(
      "DOCS_DERIVATION_INVALID",
      "Expected a document or entity reference with optional context and track.",
      {
        source,
        field: "derivedFrom",
      },
    )
  if (typeof value === "string") value = { document: value }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw invalid()
  const input = value as Record<string, unknown>
  const track = input.track ?? "revision"
  if (track !== "revision" && track !== "authored") throw invalid()
  const context = input.context
  if (
    context !== undefined &&
    (!context ||
      typeof context !== "object" ||
      Array.isArray(context) ||
      Object.entries(context).some(
        ([key, value]) =>
          !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(key) ||
          typeof value !== "string" ||
          !/^[a-zA-Z0-9]+(?:[._-][a-zA-Z0-9]+)*$/.test(value),
      ))
  )
    throw invalid()
  const keys = Object.keys(input)
    .filter((key) => key !== "context" && key !== "track")
    .sort()
    .join(",")
  let id: string
  if (keys === "entity" && typeof input.entity === "string" && isEntityId(input.entity))
    id = input.entity
  else if (keys === "document" && typeof input.document === "string")
    id = documentEntityId(doc(input.document.replace(/^document:/, "")))
  else if (keys === "id,scope" && typeof input.scope === "string" && typeof input.id === "string")
    id = documentEntityId(doc(input.scope + "/" + input.id))
  else throw invalid()
  if (track === "authored" && !id.startsWith("document:")) throw invalid()
  return { id, context: context as Context | undefined, track }
}

export function validateContentDerivation(
  value: unknown,
  source?: string,
): ContentDerivation | undefined {
  if (value === undefined || value === false) return value
  const list = Array.isArray(value) ? value : [value]
  if (!list.length)
    throw new DocsError(
      "DOCS_DERIVATION_INVALID",
      "Use derivedFrom: false to disable inferred dependencies.",
      { source, field: "derivedFrom" },
    )
  for (const item of list) normalizeSource(item, source)
  return value as ContentDerivation
}

const compare = (left: string, right: string) => (left < right ? -1 : left > right ? 1 : 0)
const active = (document: Document) =>
  Boolean(
    document.derivedFrom ||
    document.derivationDimensions?.length ||
    document.dimensionDeclarations?.some((item) =>
      Object.values(item.definitions).some((axis) => axis.derivation),
    ),
  )
const contextMatches = (context: Context, required: Context) =>
  Object.entries(required).every(([key, value]) => context[key] === value)

function hasContentDerivations(documents: readonly Document[], options: DerivationOptions = {}) {
  return (
    documents.some(active) ||
    Object.values(options.editions?.axes ?? {}).some((axis) => axis.derivation) ||
    options.dimensionDeclarations?.some((item) =>
      Object.values(item.definitions).some((axis) => axis.derivation),
    )
  )
}

/** Resolve canonical edition dependencies against captured documents and Extension facts. */
export function analyzeDerivations(
  documents: readonly Document[],
  index: SemanticIndex,
  options: DerivationOptions = {},
) {
  const { acknowledgements, filter, dimensions, editions, dimensionDeclarations } = options
  const rows: DerivationRow[] = []
  const diagnostics: SemanticDiagnostic[] = []
  const relations: RelationContribution[] = []
  if (!hasContentDerivations(documents, options))
    return { ...filterDerivations(rows), diagnostics, relations }

  const declarations = [
    ...(dimensionDeclarations ?? []),
    ...documents.flatMap((document) => document.dimensionDeclarations ?? []),
  ]
  const registry =
    declarations.length || editions
      ? createDimensionRegistry(documents, declarations, {
          ...editions,
          order: dimensions ?? [],
          axes: editions?.axes ?? {},
        })
      : undefined
  const entities = new Map(index.entities.map((entity) => [entity.id, entity]))
  const documentVariants = new Map<string, EntityVariant>()
  for (const entity of index.entities)
    if (entity.type === "document")
      for (const variant of entity.variants) documentVariants.set(variant.variantId, variant)
  const byId = new Map(
    documents.map((document) => [
      variantId(documentEntityId(document.identity), document.identity.dimensions),
      document,
    ]),
  )
  const effective = new Map<string, Map<string, string[]>>()
  const graph = new Map<string, Set<string>>()
  const seen = new Map<string, RevisionKind>()

  function endpoint(
    document: string,
    context: Context,
    kind: RevisionKind,
    matched?: EntityVariant,
  ): DerivationEndpoint {
    const key = variantId(document, context)
    const variant = matched ?? documentVariants.get(key)
    const data = variant?.data as
      { authored?: string; contentRevision?: string; route?: string } | undefined
    const domain = document.startsWith("document:")
      ? kind === "authored"
        ? "authored"
        : "content"
      : "fact"
    const revision =
      domain === "authored"
        ? data?.authored
        : domain === "content"
          ? data?.contentRevision
          : variant?.factRevision
    const file = byId.get(key)?.provenance[0]?.source ?? variant?.provenance[0]?.source
    return {
      document,
      variantId: key,
      context,
      domain,
      ...(revision && { revision }),
      ...(data?.route && { route: data.route }),
      ...(file && { file }),
    }
  }
  function issue(
    target: DerivationEndpoint,
    code: SemanticDiagnostic["code"],
    message: string,
    severity: "error" | "warning" = "error",
  ) {
    diagnostics.push({ code, severity, source: target.file, entity: target.variantId, message })
  }
  function add(
    target: DerivationEndpoint,
    source: DerivationEndpoint,
    track: RevisionKind,
    dimension?: string,
  ) {
    const key = canonicalJson([target.variantId, source.variantId])
    const previous = seen.get(key)
    if (previous !== undefined) {
      if (previous !== track)
        issue(
          target,
          "DOCS_DERIVATION_CONFLICT",
          `Conflicting revision policies for ${source.variantId}.`,
        )
      return
    }
    seen.set(key, track)
    if (!source.revision) {
      issue(
        target,
        "DOCS_DERIVATION_SOURCE_MISSING",
        `No source edition ${source.variantId} for ${target.variantId}.`,
        dimension ? "warning" : "error",
      )
      rows.push({
        target,
        source,
        status: "missing",
        missing: "source",
        ...(dimension && { dimension }),
      })
      return
    }
    const owner = byId.get(target.variantId)
    // Another edition of the same generated document: the overlay is the field-level review record.
    const overlay = source.document === target.document ? owner?.derivationOverlay : undefined
    const recorded =
      acknowledgements && Object.hasOwn(acknowledgements, target.variantId)
        ? acknowledgements[target.variantId]
        : undefined
    const acknowledged =
      recorded && Object.hasOwn(recorded, source.variantId) ? recorded[source.variantId] : undefined
    const status = !owner
      ? "missing"
      : overlay
        ? overlay.pending.length
          ? "untracked"
          : "current"
        : !acknowledged
          ? "untracked"
          : acknowledged.verification === "unverifiable" ||
              acknowledged.version !== 1 ||
              acknowledged.domain !== source.domain ||
              acknowledged.variant !== source.variantId
            ? "unverifiable"
            : acknowledged.revision === source.revision
              ? "current"
              : "stale"
    rows.push({
      target,
      source,
      status,
      ...(!owner && { missing: "target" as const }),
      ...(dimension && { dimension }),
      ...(overlay ? { overlay } : acknowledged && { acknowledged }),
    })
    if (!owner) return
    let inputs = graph.get(target.variantId)
    if (!inputs) graph.set(target.variantId, (inputs = new Set()))
    inputs.add(source.variantId)
    relations.push({
      type: "derivesFrom",
      source: target.document,
      sourceContext: target.context,
      target: source.document,
      targetContext: source.context,
      provenance: owner.provenance,
      evidence: dimension ? "inferred" : "declared",
    })
  }

  type Axis = Pick<RegisteredDimension, "name" | "values" | "default" | "derivation">
  const axesFor = (document: Document): readonly Axis[] =>
    document.derivationDimensions ??
    registry
      ?.definitions(document.identity)
      .filter((axis) => axis.kind === "edition" && axis.derivation) ??
    []
  const defaults = new Map<string, Context>()
  function defaultContext(id: string, axes: readonly Axis[]) {
    let context = defaults.get(id)
    if (!context)
      defaults.set(
        id,
        (context = Object.fromEntries(
          axes.flatMap((axis) => {
            const value = axis.default ?? axis.derivation?.from
            return value === undefined ? [] : [[axis.name, value]]
          }),
        )),
      )
    return context
  }
  for (const document of documents) {
    const axes = axesFor(document)
    if (!axes.length) continue
    const id = documentEntityId(document.identity)
    const context = document.identity.dimensions
    const key = variantId(id, context)
    const effectiveKey = canonicalJson({ ...defaultContext(id, axes), ...context })
    let group = effective.get(id)
    if (!group) effective.set(id, (group = new Map()))
    let matches = group.get(effectiveKey)
    if (!matches) group.set(effectiveKey, (matches = []))
    matches.push(key)
  }
  function inferred(
    id: string,
    context: Context,
    axes: readonly Axis[],
    target: DerivationEndpoint,
  ) {
    const matches =
      effective.get(id)?.get(canonicalJson({ ...defaultContext(id, axes), ...context })) ?? []
    if (matches.length > 1) {
      issue(
        target,
        "DOCS_DERIVATION_AMBIGUOUS",
        `Multiple source editions match ${variantId(id, context)}: ${[...matches].sort(compare).join(", ")}.`,
      )
      return false
    }
    return matches.length ? byId.get(matches[0]!)?.identity.dimensions : undefined
  }
  for (const document of documents) {
    const id = documentEntityId(document.identity)
    const context = document.identity.dimensions
    const target = endpoint(id, context, "revision")
    if (document.derivedFrom) {
      const list = Array.isArray(document.derivedFrom)
        ? document.derivedFrom
        : [document.derivedFrom]
      for (const item of list) {
        const { id: input, context: selection, track } = normalizeSource(item, target.file)
        const requested = { ...defaults.get(input), ...context, ...selection }
        const inputs = entities.get(input)?.variants ?? []
        const key = variantId(input, requested)
        const exact =
          documentVariants.get(key) ?? inputs.find((variant) => variant.variantId === key)
        const result = exact
          ? { status: "exact" as const, value: exact }
          : resolveContext(inputs, requested)
        if (result.status === "ambiguous") {
          issue(
            target,
            "DOCS_DERIVATION_AMBIGUOUS",
            `Multiple source editions match ${variantId(input, requested)}.`,
          )
          continue
        }
        add(
          target,
          result.status === "exact"
            ? endpoint(input, result.value.context, track, result.value)
            : endpoint(input, requested, track),
          track,
        )
      }
    }
    const axes = axesFor(document)
    for (const axis of axes) {
      if (!axis.derivation) continue
      const {
        name,
        derivation: { from, track = "revision" },
      } = axis
      const value = context[name] ?? axis.default ?? from
      if (value !== from) {
        if (document.derivedFrom !== undefined) continue
        const requested = { ...context, [name]: from }
        const source = inferred(id, requested, axes, target)
        if (source !== false) add(target, endpoint(id, source ?? requested, track), track, name)
        continue
      }
      const source = endpoint(id, context, track)
      for (const choice of axis.values) {
        if (choice === from) continue
        const requested = { ...context, [name]: choice }
        const policy = registry?.policyFor(document.identity)
        if (policy && !validateContext(policy, requested).valid) continue
        const supplied = inferred(id, requested, axes, target)
        if (supplied !== undefined) continue
        add(endpoint(id, requested, "revision"), source, track, name)
      }
    }
  }

  const visited = new Set<string>()
  const visiting = new Set<string>()
  const path: { id: string; inputs: Iterator<string> }[] = []
  function visit(id: string) {
    visiting.add(id)
    path.push({ id, inputs: (graph.get(id) ?? []).values() })
  }
  for (const key of graph.keys()) {
    if (visited.has(key)) continue
    visit(key)
    while (path.length) {
      const frame = path.at(-1)!
      const next = frame.inputs.next()
      if (next.done) {
        path.pop()
        visiting.delete(frame.id)
        visited.add(frame.id)
        continue
      }
      const source = next.value
      if (visiting.has(source)) {
        const owner = byId.get(frame.id)!
        const cycle = path.slice(path.findIndex(({ id }) => id === source)).map(({ id }) => id)
        issue(
          endpoint(documentEntityId(owner.identity), owner.identity.dimensions, "revision"),
          "DOCS_DERIVATION_CYCLE",
          `Derivation cycle: ${[...cycle, source].join(" -> ")}.`,
        )
      } else if (graph.has(source) && !visited.has(source)) visit(source)
    }
  }
  return { ...filterDerivations(rows, filter), diagnostics, relations }
}

/** Select edition dependencies and optionally include downstream consumers of the named source. */
export function filterDerivations(
  rows: readonly DerivationRow[],
  filter: DerivationFilter = {},
  { transitive = false }: { transitive?: boolean } = {},
) {
  const matchesId = (endpoint: DerivationEndpoint, id: string) =>
    endpoint.variantId === id || endpoint.document === id || endpoint.document === "document:" + id
  const affected = filter.source && transitive ? new Set<string>() : undefined
  if (affected) {
    const outgoing = new Map<string, string[]>()
    for (const { source, target } of rows) {
      const children = outgoing.get(source.variantId) ?? []
      children.push(target.variantId)
      outgoing.set(source.variantId, children)
      if (matchesId(source, filter.source!)) affected.add(source.variantId)
    }
    const pending = [...affected]
    for (let cursor = 0; cursor < pending.length; cursor++) {
      for (const target of outgoing.get(pending[cursor]!) ?? []) {
        if (affected.has(target)) continue
        affected.add(target)
        pending.push(target)
      }
    }
  }
  const documents = typeof filter.document === "string" ? [filter.document] : filter.document
  const selected = rows
    .filter((row) => {
      const path = row.target.document.slice("document:".length)
      return (
        (!documents || documents.some((id) => matchesId(row.target, id))) &&
        (!filter.source ||
          (affected ? affected.has(row.source.variantId) : matchesId(row.source, filter.source))) &&
        (!filter.scope || path.startsWith(filter.scope + "/")) &&
        (!filter.dimension ||
          row.dimension === filter.dimension ||
          Object.hasOwn(row.target.context, filter.dimension)) &&
        (!filter.context || contextMatches(row.target.context, filter.context)) &&
        (!filter.status || row.status === filter.status)
      )
    })
    .sort(
      (a, b) =>
        compare(a.target.variantId, b.target.variantId) ||
        compare(a.source.variantId, b.source.variantId),
    )
  const summary: Record<DerivationStatus, number> = {
    missing: 0,
    untracked: 0,
    unverifiable: 0,
    stale: 0,
    current: 0,
  }
  for (const row of selected) summary[row.status]++
  return { rows: selected, summary }
}
