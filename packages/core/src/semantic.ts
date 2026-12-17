import { analyzeDerivations, type DerivationOptions } from "./content-derivation.js"
import type { Extension, createRegistry } from "./extensions.js"
import { readEntityData } from "./extension-schema.js"
import type { Document, Provenance } from "./model.js"
import type { AccessRules } from "./access.js"
import { contentAccessSegments } from "./access-content.js"
import { isContentTree } from "./content-schema.js"
import { DocsError } from "./model.js"
import {
  type Context,
  type ExternalReference,
  type RelationType,
  type RelationInput,
  type RelationContribution,
  type EntityInput as ReaderEntityInput,
  type EntityVariant,
  type SemanticEntity,
  type Relation,
  type SemanticIndex,
  type SemanticPointer,
  type SemanticShard,
  type SemanticDiagnostic,
  contextKey,
  variantId,
  relationId,
  isEntityId,
  shardKey,
  canonicalJson,
  relationTypes,
  documentEntityId,
  sectionEntityId,
} from "@docs-sdk-dev/reader"
export {
  type EntityType,
  relationTypes,
  type RelationType,
  type Context,
  type ExternalReference,
  type Evidence,
  type RelationInput,
  type RelationContribution,
  type EntityVariant,
  type SemanticEntity,
  type Relation,
  type SemanticIndex,
  type SemanticPointer,
  type SemanticShard,
  type SemanticDiagnostic,
  contextKey,
  type Resolution,
  resolveContext,
  variantId,
  relationId,
  isEntityId,
  shardKey,
  canonicalJson,
  documentEntityId,
  sectionEntityId,
} from "@docs-sdk-dev/reader"
export interface EntityInput<Data = unknown> extends ReaderEntityInput<Data> {
  access?: AccessRules
}
const builtInRelations = new Set<string>(relationTypes)
const crossEdition = new Set<RelationType>(["derivesFrom", "variantOf", "supersedes"])
const sort = (left: string, right: string) => (left < right ? -1 : left > right ? 1 : 0)

/** `canonicalJson` of an object whose present field values are already canonical JSON. */
const canonicalFields = (fields: Record<string, string | undefined>) =>
  `{${Object.keys(fields)
    .filter((key) => fields[key] !== undefined)
    .sort(sort)
    .map((key) => `${JSON.stringify(key)}:${fields[key]}`)
    .join(",")}}`

/** An entity's data serialized once, for both its fact payload and its revision. */
const canonicalData = (data: unknown) => (data === undefined ? undefined : canonicalJson(data))

const factPayloadJson = (
  type: string,
  data: string | undefined,
  schemaVersion?: number,
  priority?: number,
) =>
  canonicalFields({
    type: JSON.stringify(type),
    data,
    ...(priority ? { priority: JSON.stringify(priority) } : {}),
    ...(schemaVersion !== undefined && schemaVersion !== 1
      ? { schemaVersion: JSON.stringify(schemaVersion) }
      : {}),
  })

/** Canonical producer bytes shared by semantic variants and a provider’s output receipt. */
export const factPayload = (
  type: string,
  data: unknown,
  schemaVersion?: number,
  priority?: number,
) => factPayloadJson(type, canonicalData(data), schemaVersion, priority)

function dedupe(provenance: readonly Provenance[], order: "source" | "canonical" = "source") {
  if (!provenance.length) return []
  if (provenance.length === 1 && provenance[0]) return [provenance[0]]
  const unique = new Map<string, Provenance>()
  provenance.forEach((item) => {
    const key = canonicalJson(item)
    if (!unique.has(key)) unique.set(key, item)
  })
  return order === "canonical"
    ? [...unique.keys()].sort().map((key) => unique.get(key)!)
    : [...unique.values()]
}

// Evidence is already unique. Sort the canonical bytes without changing source attribution.
function canonicalEvidence(provenance: readonly Provenance[]) {
  return `[${provenance.map(canonicalJson).sort().join(",")}]`
}

function revisionRelation(relation: Relation, options: SemanticOptions) {
  const { provenance, ...fact } = relation
  relation.factRevision = options.digest(canonicalJson(fact))
  relation.provenanceRevision = options.digest(canonicalEvidence(provenance))
}

function finishIndex(
  result: { index: SemanticIndex; diagnostics: SemanticDiagnostic[] },
  documents: readonly Document[],
  options: SemanticOptions,
): typeof result & {
  derivations?: Omit<ReturnType<typeof analyzeDerivations>, "relations">
} {
  if (result.diagnostics.some((item) => item.severity === "error")) return result
  const { relations, ...derivations } = analyzeDerivations(
    documents,
    result.index,
    options.derivations,
  )
  if (relations.length) {
    for (const {
      source,
      sourceContext,
      target,
      targetContext,
      provenance,
      evidence,
    } of relations) {
      const relation: Relation = {
        id: relationId("derivesFrom", source, target, sourceContext, targetContext),
        type: "derivesFrom",
        source,
        target,
        context: sourceContext,
        targetContext,
        provenance: dedupe(provenance),
        evidence: evidence ?? "declared",
      }
      revisionRelation(relation, options)
      result.index.relations.push(relation)
    }
    result.index.relations.sort((left, right) => sort(left.id, right.id))
  }
  // Unavailable inferred sources are reported by derivation checks. Structural errors invalidate the index.
  result.diagnostics.push(...derivations.diagnostics.filter((item) => item.severity === "error"))
  return options.derivations ? { ...result, derivations } : result
}

/**
 * Derive the semantic index from compiled documents. Documents and sections become entities with one variant per
 * edition. Entities that documents contribute (components, symbols, examples) merge by variant ID. The host supplies
 * the digest so Core stays free of platform crypto.
 */
type SemanticOptions = {
  registry?: Pick<ReturnType<typeof createRegistry<readonly Extension[]>>, "entities" | "relations">
  digest: (text: string) => string
  /** Project tracking inputs. The optional report is returned separately from the publishable index. */
  derivations?: Omit<DerivationOptions, "filter">
  entities?: readonly EntityInput[]
  relations?: readonly RelationContribution[]
}
type Contribution = { input: EntityInput; origin: string }
type AddEntity = (input: EntityInput, origin: string) => void

function collectInputs(documents: readonly Document[], options: SemanticOptions, add: AddEntity) {
  /**
   * Revision of what people wrote in an edition: title, description and every artifact not generated from code. Keyed
   * by section, so moving a section (which translated editions inherit from the shared template) is not a change.
   */
  const authorFields = (document: Document) => ({
    title: document.title,
    description: document.description,
    sections: Object.fromEntries(
      document.sections.map((section) => [
        section.id,
        [
          section.title ?? null,
          section.artifacts
            .filter((artifact) => artifact.provenance[0]?.evidence !== "extracted")
            .map((artifact) => artifact.markdown),
        ],
      ]),
    ),
  })
  const contentFields = (document: Document) => ({
    title: document.title,
    description: document.description,
    meta: document.meta,
    sections: document.sections.map((section) => [
      section.id,
      section.title,
      section.artifacts.map((artifact) => artifact.markdown),
    ]),
  })
  const contentRevision = (
    document: Document,
    fields: typeof authorFields | typeof contentFields,
  ) => {
    const baseline = fields(document)
    const variants = document.contextVariants
    return options.digest(
      canonicalJson(
        variants?.length
          ? {
              ...baseline,
              selections: Object.fromEntries(
                variants.map(({ context, document }) => [contextKey(context), fields(document)]),
              ),
            }
          : baseline,
      ),
    )
  }

  for (const source of documents) {
    const authoredRevision = contentRevision(source, authorFields)
    const emptyVariant = source.contextVariants?.find(({ context }) => !Object.keys(context).length)
    const projections = [
      { document: emptyVariant?.document ?? source, selector: undefined },
      ...(source.contextDefaults ? [{ document: source, selector: source.contextDefaults }] : []),
      ...(source.contextVariants ?? [])
        .filter((item) => item !== emptyVariant || source.availability)
        .map(({ document, context }) => ({
          document,
          selector: context,
        })),
      ...(!source.contextDefaults && source.availability
        ? [{ document: source, selector: source.availability }]
        : []),
    ]
    for (const { document, selector } of projections) {
      const context = selector
        ? { ...document.identity.dimensions, ...document.availability, ...selector }
        : document.identity.dimensions
      addDocument(document, context, authoredRevision)
    }
    for (const entity of source.entities ?? []) add(entity, source.key)
  }
  function addDocument(document: Document, context: Context, authoredRevision: string) {
    const documentId = documentEntityId(document.identity)
    add(
      {
        id: documentId,
        type: "document",
        context,
        provenance: document.provenance,
        data: {
          title: document.title,
          route: document.route,
          mode: document.mode,
          template: document.template?.id,
          ...(document.origin && { origin: document.origin }),
          ...(document.availability && { availability: document.availability }),
          ...(document.when && { when: document.when }),
          ...(document.description ? { description: document.description } : {}),
          authored: authoredRevision,
          contentRevision: contentRevision(document, contentFields),
          ...(document.meta ? { meta: document.meta } : {}),
          ...(document.references ? { references: document.references } : {}),
        },
        relations: [
          ...document.sections.map((section, order) => ({
            type: "contains" as const,
            target: sectionEntityId(document.identity, section.id),
            order,
          })),
          // A page that pins an entity references it, so impact and trace reach the page from the entity.
          ...(document.references ?? []).map((reference) => ({
            type: "references" as const,
            target: reference.object,
            evidence: "declared" as const,
          })),
        ],
      },
      document.key,
    )
    for (const section of document.sections) {
      const provenance = section.artifacts.flatMap((artifact) => artifact.provenance)
      const derivedFrom = [
        ...new Set(section.artifacts.flatMap((artifact) => artifact.derivedFrom ?? [])),
      ]
      const valueReads = new Map<
        string,
        { ref: import("./values.js").ValueReference; variant?: string; digest: string }
      >()
      for (const artifact of section.artifacts)
        for (const observation of artifact.valueReads ?? []) {
          const item = {
            ref: observation.ref,
            ...(observation.variant && { variant: observation.variant }),
            digest: options.digest(canonicalJson(observation.value)),
          }
          valueReads.set(canonicalJson(item), item)
        }
      const examples = section.artifacts
        .flatMap((artifact) => [
          ...(artifact.example ? [artifact.example] : []),
          ...(artifact.embeddedExamples ?? []),
        ])
        .flatMap(
          (asset): readonly import("./model.js").ExampleModule[] => asset.variants ?? [asset],
        )
        .map((example) => ({
          id: example.id,
          source: example.source,
          ...(example.resource && { resource: example.resource.id }),
          ...(example.export && { export: example.export }),
          ...(example.context && { context: example.context }),
          ...(example.framework && { framework: example.framework }),
          ...(example.files && { files: example.files }),
          ...(example.setup?.packages.length && { setup: example.setup }),
        }))
      add(
        {
          id: sectionEntityId(document.identity, section.id),
          type: "section",
          context,
          provenance,
          externalReferences: section.artifacts.flatMap(
            (artifact) => artifact.externalReferences ?? [],
          ),
          data: {
            title: section.title,
            ...(section.generation && {
              generation: {
                generator: section.generation.generator,
                revision: section.generation.revision,
                inputs: section.generation.inputs,
                parametersRevision: options.digest(canonicalJson(section.generation.target)),
              },
            }),
            content: options.digest(
              section.artifacts.map((artifact) => artifact.markdown).join("\n\n"),
            ),
            ...(examples.length ? { examples } : {}),
            ...(valueReads.size && {
              valueReads: [...valueReads].sort(([a], [b]) => sort(a, b)).map(([, item]) => item),
            }),
            ...(section.artifacts.some((artifact) => artifact.losses?.length)
              ? { losses: section.artifacts.flatMap((artifact) => artifact.losses ?? []) }
              : {}),
          },
          relations: derivedFrom.map((target) => ({ type: "derivedFrom" as const, target })),
        },
        document.key,
      )
    }
  }

  for (const entity of options.entities ?? [])
    add(entity, entity.provenance[0]?.source ?? entity.id)
}

function compatible(left: Context, right: Context) {
  return Object.entries(left).every(
    ([dimension, value]) => !Object.hasOwn(right, dimension) || right[dimension] === value,
  )
}

function validateTarget(
  relation: Relation,
  entities: Map<string, SemanticEntity>,
  diagnostics: SemanticDiagnostic[],
) {
  const target = entities.get(relation.target)
  if (!target)
    diagnostics.push({
      code: "DOCS_RELATION_UNKNOWN",
      severity: "error",
      relation: relation.id,
      entity: relation.source,
      source: relation.provenance[0]?.source,
      message: `${relation.source} ${relation.type} ${relation.target}, which no source defines.`,
    })
  else if (
    relation.targetContext !== undefined &&
    !target.variants.some(
      (variant) => variant.variantId === variantId(target.id, relation.targetContext),
    )
  ) {
    diagnostics.push({
      code: "DOCS_RELATION_CONTEXT",
      severity: "error",
      relation: relation.id,
      entity: relation.source,
      source: relation.provenance[0]?.source,
      message: `Missing target edition ${variantId(target.id, relation.targetContext)}.`,
    })
  } else if (
    relation.context &&
    !crossEdition.has(relation.type) &&
    !target.variants.some((variant) => compatible(variant.context, relation.context!))
  ) {
    diagnostics.push({
      code: "DOCS_RELATION_CONTEXT",
      severity: "error",
      relation: relation.id,
      entity: relation.source,
      source: relation.provenance[0]?.source,
      message: `No edition of ${relation.target} is compatible with ${relation.id}.`,
    })
  }
}

export function buildSemanticIndex(documents: readonly Document[], options: SemanticOptions) {
  const result = assembleIndex((add) => collectInputs(documents, options, add), options, true)
  return finishIndex(result, documents, options)
}

function assembleIndex(
  collect: (add: AddEntity) => void,
  options: SemanticOptions,
  validateTargets: boolean,
) {
  const diagnostics: SemanticDiagnostic[] = []
  const entities = new Map<string, SemanticEntity>()
  const relations = new Map<string, Relation>()
  const revision = (
    type: string,
    data: string | undefined,
    provenance: readonly Provenance[],
    schemaVersion?: number,
    externalReferences?: readonly ExternalReference[],
    priority?: number,
  ) =>
    options.digest(
      canonicalFields({
        type: JSON.stringify(type),
        data,
        ...(priority ? { priority: JSON.stringify(priority) } : {}),
        ...(schemaVersion !== undefined ? { schemaVersion: JSON.stringify(schemaVersion) } : {}),
        ...(externalReferences?.length
          ? { externalReferences: canonicalJson(externalReferences) }
          : {}),
        sources: canonicalJson(provenance.map((item) => [item.source, item.revision ?? null])),
      }),
    )

  function add(input: EntityInput, origin: string) {
    if (
      input.type === "fragment" &&
      isContentTree(input.data) &&
      contentAccessSegments(input.data, input.provenance[0]?.source ?? origin)
    )
      throw new DocsError(
        "DOCS_ACCESS_UNSUPPORTED",
        "Apply access to the whole standalone fragment fact or author the restricted blocks in a document.",
        { source: input.provenance[0]?.source ?? origin },
      )
    if (!isEntityId(input.id) || !input.id.startsWith(`${input.type}:`)) {
      diagnostics.push({
        code: "DOCS_ENTITY_INVALID_ID",
        severity: "error",
        entity: input.id,
        source: origin,
        message: `Entity ID ${input.id} must have the form ${input.type}:<path> without whitespace or @.`,
      })
      return
    }
    if (input.priority !== undefined && !Number.isSafeInteger(input.priority)) {
      diagnostics.push({
        code: "DOCS_ENTITY_SCHEMA",
        severity: "error",
        entity: input.id,
        source: origin,
        message: "Variant priority must be a safe integer.",
      })
      return
    }
    const definition = options.registry?.entities.get(input.type)
    if (definition) {
      try {
        readEntityData(definition, input.data, input.schemaVersion ?? 1)
      } catch (error) {
        diagnostics.push({
          code: "DOCS_ENTITY_SCHEMA",
          severity: "error",
          entity: input.id,
          source: origin,
          message: (error as Error).message,
        })
        return
      }
    }
    const context = input.context ?? {}
    const id = variantId(input.id, context)
    const provenance = dedupe(input.provenance)
    const schemaVersion = input.schemaVersion ?? (definition && 1)
    const data = canonicalData(input.data)
    const next: EntityVariant = {
      variantId: id,
      context,
      ...(input.priority && { priority: input.priority }),
      ...(schemaVersion !== undefined && { schemaVersion }),
      revision: revision(input.type, data, provenance, schemaVersion, undefined, input.priority),
      factRevision: options.digest(
        factPayloadJson(input.type, data, input.schemaVersion, input.priority),
      ),
      provenanceRevision: options.digest(canonicalEvidence(provenance)),
      data: input.data,
      provenance,
    }
    let entity = entities.get(input.id)
    if (!entity) entities.set(input.id, (entity = { id: input.id, type: input.type, variants: [] }))
    const existing = entity.variants.find((variant) => variant.variantId === id)
    if (entity.type !== input.type || (existing && existing.factRevision !== next.factRevision)) {
      diagnostics.push({
        code: "DOCS_ENTITY_CONFLICT",
        severity: "error",
        entity: id,
        source: origin,
        message: `Two sources describe ${id} differently. Give them distinct contexts or the same data.`,
      })
      return
    }
    if (existing) {
      if (canonicalJson(existing.provenance) !== canonicalJson(provenance)) {
        existing.provenance = dedupe([...existing.provenance, ...provenance], "canonical")
        existing.provenanceRevision = options.digest(canonicalJson(existing.provenance))
        existing.revision = revision(
          input.type,
          data,
          existing.provenance,
          schemaVersion,
          undefined,
          input.priority,
        )
      }
    } else entity.variants.push(next)
    const variant = existing ?? next
    if (input.externalReferences?.length) {
      const refs = new Map(
        (variant.externalReferences ?? []).map((ref) => [canonicalJson(ref), ref]),
      )
      for (const ref of input.externalReferences) {
        if (
          !ref ||
          typeof ref.project !== "string" ||
          !ref.project.trim() ||
          !/^[a-f0-9]{64}$/.test(ref.inventoryRevision) ||
          typeof ref.entity !== "string" ||
          !isEntityId(ref.entity) ||
          (ref.context !== undefined &&
            (!ref.context ||
              typeof ref.context !== "object" ||
              Array.isArray(ref.context) ||
              Object.values(ref.context).some((value) => typeof value !== "string")))
        ) {
          diagnostics.push({
            code: "DOCS_RELATION_UNKNOWN",
            severity: "error",
            entity: id,
            source: origin,
            message: `Invalid external reference from ${id}.`,
          })
          continue
        }
        const target = {
          project: ref.project,
          inventoryRevision: ref.inventoryRevision,
          entity: ref.entity,
          context: ref.context ?? {},
        }
        refs.set(canonicalJson(target), target)
      }
      if (refs.size)
        variant.externalReferences = [...refs.keys()].sort().map((key) => refs.get(key)!)
    }
    if (variant.externalReferences)
      variant.revision = revision(
        input.type,
        data,
        variant.provenance,
        schemaVersion,
        variant.externalReferences,
        input.priority,
      )
    for (const relation of input.relations ?? [])
      relate(input.id, relation, provenance, input.context)
  }

  const singleTargets = new Map<string, { context: Context; target: string }[]>()
  function relate(
    source: string,
    input: RelationInput,
    provenance: readonly Provenance[],
    sourceContext?: Context,
  ) {
    const custom = options.registry?.relations.get(input.type)
    if (
      !builtInRelations.has(input.type) &&
      (!custom ||
        !source.startsWith(custom.from + ":") ||
        !input.target.startsWith(custom.to + ":") ||
        (custom.ordered === true && (!Number.isSafeInteger(input.order) || input.order! < 0)))
    ) {
      diagnostics.push({
        code: "DOCS_RELATION_UNKNOWN",
        severity: "error",
        entity: source,
        source: provenance[0]?.source,
        message: `Invalid or unregistered relation ${source} ${input.type} ${input.target}.`,
      })
      return
    }
    if (input.context && sourceContext && !compatible(sourceContext, input.context)) {
      diagnostics.push({
        code: "DOCS_RELATION_CONTEXT",
        severity: "error",
        entity: source,
        source: provenance[0]?.source,
        message: `The ${input.type} relation to ${input.target} contradicts the source edition ${variantId(source, sourceContext)}.`,
      })
      return
    }
    const dimensions = { ...sourceContext, ...input.context }
    const context =
      Object.keys(dimensions).length || input.type === "derivesFrom" ? dimensions : undefined
    if (
      input.targetContext !== undefined &&
      !crossEdition.has(input.type) &&
      custom?.context !== "explicit"
    ) {
      diagnostics.push({
        code: "DOCS_RELATION_CONTEXT",
        severity: "error",
        entity: source,
        source: provenance[0]?.source,
        message: `The ${input.type} relation to ${input.target} must use the source edition.`,
      })
      return
    }
    const id = relationId(input.type, source, input.target, context, input.targetContext)
    if (custom?.cardinality === "one") {
      const key = canonicalJson([source, input.type])
      const choices = singleTargets.get(key) ?? []
      const target = canonicalJson([input.target, input.targetContext ?? null])
      if (
        choices.some((choice) => compatible(choice.context, dimensions) && choice.target !== target)
      ) {
        diagnostics.push({
          code: "DOCS_RELATION_CONFLICT",
          severity: "error",
          entity: source,
          relation: id,
          message: `Multiple targets for ${input.type} on ${source}.`,
        })
        return
      }
      choices.push({ context: dimensions, target })
      singleTargets.set(key, choices)
    }
    const existing = relations.get(id)
    if (existing) {
      if (existing.order !== input.order || existing.evidence !== (input.evidence ?? "declared")) {
        diagnostics.push({
          code: "DOCS_RELATION_CONFLICT",
          severity: "error",
          relation: id,
          entity: source,
          message: `Contributions disagree about the order or evidence of ${id}.`,
        })
      } else existing.provenance = dedupe([...existing.provenance, ...provenance], "canonical")
    } else
      relations.set(id, {
        id,
        ...(custom?.impact === "dependants" && { propagatesImpact: true as const }),
        type: input.type,
        source,
        target: input.target,
        evidence: input.evidence ?? "declared",
        ...(input.targetContext !== undefined && { targetContext: input.targetContext }),
        ...(context ? { context } : {}),
        ...(input.order === undefined ? {} : { order: input.order }),
        provenance: dedupe(provenance),
      })
  }

  collect(add)

  for (const input of options.relations ?? []) {
    const source = entities.get(input.source)
    const edition = variantId(input.source, input.sourceContext ?? {})
    if (!source?.variants.some((variant) => variant.variantId === edition)) {
      diagnostics.push({
        code: source ? "DOCS_RELATION_CONTEXT" : "DOCS_RELATION_UNKNOWN",
        severity: "error",
        entity: input.source,
        source: input.provenance[0]?.source,
        message: `No source edition ${edition} for the ${input.type} relation to ${input.target}.`,
      })
      continue
    }
    relate(input.source, input, input.provenance, input.sourceContext)
  }

  for (const relation of relations.values()) {
    revisionRelation(relation, options)
    if (validateTargets) validateTarget(relation, entities, diagnostics)
  }

  for (const entity of entities.values())
    if (entity.variants.length > 1)
      entity.variants.sort((left, right) => sort(left.variantId, right.variantId))
  const index: SemanticIndex = {
    schemaVersion: 1,
    entities: [...entities.values()].sort((left, right) => sort(left.id, right.id)),
    relations: [...relations.values()].sort((left, right) => sort(left.id, right.id)),
  }
  return { index, diagnostics }
}

interface ShardInputs {
  entities: SemanticEntity[]
  relations: Relation[]
}
interface EncodedShard {
  text: string
  revision: string
}
interface ShardOptions {
  digest(text: string): string
  directory?: string
}

function encodeSubject(
  subject: string,
  inputs: ShardInputs,
  digest: ShardOptions["digest"],
): EncodedShard {
  const shard: SemanticShard = {
    schemaVersion: 1,
    subject,
    sources: [],
    entities: [],
    relations: [],
  }
  const sources = new Map<string, number>()
  const refs = (provenance: readonly Provenance[]) =>
    provenance.map((item) => {
      const key = canonicalJson(item)
      let ref = sources.get(key)
      if (ref === undefined) sources.set(key, (ref = shard.sources.push(item) - 1))
      return ref
    })
  for (const entity of inputs.entities)
    shard.entities.push({
      id: entity.id,
      type: entity.type,
      variants: entity.variants.map(({ variantId: _id, provenance, ...variant }) => ({
        ...variant,
        provenance: refs(provenance),
      })),
    })
  for (const { id: _id, provenance, ...relation } of inputs.relations)
    shard.relations.push({ ...relation, provenance: refs(provenance) })
  const text = canonicalJson(shard)
  return { text, revision: digest(text) }
}

function writeShards(
  index: SemanticIndex,
  options: ShardOptions,
  encode: (subject: string, inputs: ShardInputs) => EncodedShard,
) {
  const directory = options.directory ?? "semantic"
  const groups = new Map<string, ShardInputs>()
  function group(subject: string) {
    let inputs = groups.get(subject)
    if (!inputs) groups.set(subject, (inputs = { entities: [], relations: [] }))
    return inputs
  }
  for (const entity of index.entities) group(shardKey(entity.id)).entities.push(entity)
  for (const relation of index.relations) {
    const source = shardKey(relation.source),
      target = shardKey(relation.target)
    group(source).relations.push(relation)
    if (source !== target) group(target).relations.push(relation)
  }
  const paths = new Set<string>()
  const files: { path: string; text: string }[] = []
  const pointer: SemanticPointer = {
    schemaVersion: 2,
    revision: "",
    entities: index.entities.length,
    relations: index.relations.length,
    shards: Object.create(null) as SemanticPointer["shards"],
  }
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
  return writeShards(index, options, (subject, inputs) =>
    encodeSubject(subject, inputs, options.digest),
  )
}

/** Cache for derived build text. Use a separate namespace for each builder and compiler version. */
export interface IndexTextCache {
  get(key: string): string | undefined
  set(key: string, value: string): void
}

/** Keep one generation of encoded shards. Compare complete inputs, including incoming relations and evidence order. */
export function createSemanticShardEncoder(
  { digest, directory }: ShardOptions,
  cache?: IndexTextCache,
) {
  const options = { digest, directory }
  type Entry = EncodedShard & { key: string }
  let previous = new Map<string, Entry>()
  let reused = 0,
    encoded = 0
  return {
    stats: () => ({ reused, encoded }),
    encode(index: SemanticIndex) {
      const next = new Map<string, Entry>()
      const result = writeShards(index, options, (subject, inputs) => {
        const key = canonicalJson(inputs)
        const storedKey = cache ? JSON.stringify(subject) + key : key
        const prior = previous.get(subject)
        const stored = prior?.key === key ? undefined : cache?.get(storedKey)
        const cached =
          prior?.key === key
            ? prior
            : stored === undefined
              ? undefined
              : { key, text: stored, revision: digest(stored) }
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

/** Cache compiled entities together with their outgoing edges. The current graph owns membership
 * and target validation, so dropping a producer cannot retain entities or relations. */
export function createSemanticIndexBuilder(store?: {
  get(key: string): string | undefined
  set(key: string, value: string): void
}) {
  let previous = new Map<string, { key: string; value: string }>()
  let reused = 0,
    compiled = 0
  const build: typeof buildSemanticIndex = (documents, options) => {
    type Group = {
      inputs: Contribution[]
      relations: RelationContribution[]
    }
    const groups = new Map<string, Group>()
    function group(id: string) {
      let item = groups.get(id)
      if (!item) groups.set(id, (item = { inputs: [], relations: [] }))
      return item
    }
    collectInputs(documents, options, (input, origin) =>
      group(input.id).inputs.push({ input, origin }),
    )
    for (const edge of options.relations ?? []) group(edge.source).relations.push(edge)
    const entities = new Map<string, SemanticEntity>()
    const relations = new Map<string, Relation>()
    const next = new Map<string, { key: string; value: string }>()
    const pendingWrites = new Map<string, string>()
    for (const [id, item] of groups) {
      // Registered validators and relation policies can be executable; rerun the affected groups.
      const cacheable =
        !item.inputs.some(
          ({ input }) =>
            options.registry?.entities.has(input.type) ||
            input.relations?.some((edge) => options.registry?.relations.has(edge.type)),
        ) && !item.relations.some((edge) => options.registry?.relations.has(edge.type))
      const key = cacheable ? options.digest(JSON.stringify([id, item])) : ""
      const saved = previous.get(id)
      let value = key ? (saved?.key === key ? saved.value : store?.get(key)) : undefined
      let result: { entity: SemanticEntity; relations: Relation[] } | undefined
      if (value) {
        try {
          const parsed = JSON.parse(value) as {
            entity?: { id?: unknown; variants?: unknown }
            relations?: unknown
          } | null
          if (
            parsed?.entity?.id === id &&
            Array.isArray(parsed.entity.variants) &&
            Array.isArray(parsed.relations)
          )
            result = parsed as { entity: SemanticEntity; relations: Relation[] }
        } catch {
          /* Recompile invalid cache bytes from captured inputs. */
        }
      }
      if (result) reused++
      else {
        compiled++
        const part = assembleIndex(
          (add) => {
            for (const { input, origin } of item.inputs) add(input, origin)
          },
          { ...options, relations: item.relations },
          false,
        )
        // Preserve the full compiler's diagnostic ordering and error recovery.
        if (part.diagnostics.length || !part.index.entities[0])
          return buildSemanticIndex(documents, options)
        result = { entity: part.index.entities[0], relations: part.index.relations }
        value = key ? JSON.stringify(result) : undefined
        if (value && store) pendingWrites.set(key, value)
      }
      if (value) next.set(id, { key, value })
      entities.set(id, result.entity)
      for (const edge of result.relations) {
        if (relations.has(edge.id)) return buildSemanticIndex(documents, options)
        relations.set(edge.id, edge)
      }
    }
    const diagnostics: SemanticDiagnostic[] = []
    for (const edge of relations.values()) validateTarget(edge, entities, diagnostics)
    if (diagnostics.length) return buildSemanticIndex(documents, options)
    for (const [key, value] of pendingWrites) store?.set(key, value)
    previous = next
    return finishIndex(
      {
        index: {
          schemaVersion: 1,
          entities: [...entities.values()].sort((a, b) => sort(a.id, b.id)),
          relations: [...relations.values()].sort((a, b) => sort(a.id, b.id)),
        },
        diagnostics,
      },
      documents,
      options,
    )
  }
  return { build, stats: () => ({ reused, compiled }) }
}
