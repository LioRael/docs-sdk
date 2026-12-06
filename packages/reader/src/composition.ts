import { isValueReference, type ValueReference } from "./content-schema.js"
import { materializeAnnotations } from "./annotation-projection.js"
import { DocsError, type Provenance, type ProjectionLoss } from "./model.js"
import { createSemanticReader } from "./reader.js"
import type { ReadDocumentExport } from "./module.js"
import {
  resolveContext,
  variantId,
  type Context,
  type SemanticEntity,
  type EntityVariant,
} from "./semantic.js"

import {
  bindArguments,
  isContentTree,
  record,
  upgradeCustomBlock,
  type Arguments,
  type AttributeSchema,
  type FragmentInclude,
  type CustomBlockSchema,
  type JsonValue,
  type LiteralBlock,
  type ContentTree,
  type InstanceBlock,
} from "./content-schema.js"

/** A location chosen by a consuming application. Embedded placements can omit a route. */
export interface ViewPlacement {
  id: string
  route?: string
}

export interface DocumentView extends ViewPlacement {
  document: string
  factRevision?: string
  context: Context
  arguments?: Arguments
  overrides?: FragmentInclude["overrides"]
  links?: Readonly<Record<string, string>>
}
type Reader = Pick<ReturnType<typeof createSemanticReader>, "resolve">
type ReadFact = (id: string) => EntityVariant
/** Owner of content, including the caller that supplied a slot override. */
export type BlockOrigin =
  | { kind: "placement"; placement: string }
  | { kind: "entity"; entity: string; variant: string; provenance: readonly Provenance[] }

export interface ContentRenderGroup {
  type: string
  props: JsonValue
  start: number
  end: number
}
export interface BlockProjection {
  /** Trusted content type dispatched by an optional renderer after semantic projection. */
  renderer?: string
  /** Host policy, checked before attribute validation, migration and projection. */
  allowsSource?(origin: BlockOrigin): boolean
  schema?: CustomBlockSchema
  /** Trusted host code validates attributes, then projects them to portable blocks. Reads are tracked. */
  project(
    attrs: JsonValue,
    read: ReadFact,
    parameters?: Arguments,
    children?: readonly LiteralBlock[],
  ): readonly LiteralBlock[]
}

export interface ContentProjections {
  /** Resolve producer-owned or request-specific data. Untrusted published nodes carry descriptions only. */
  observeValue?(ref: ValueReference, value: JsonValue, variant?: string): void
  value?(ref: ValueReference, parameters: Arguments, origin: BlockOrigin): JsonValue
  blocks?: ReadonlyMap<string, BlockProjection>
  annotations?: ReadonlyMap<string, AnnotationProjection>
}
type Projections = ReadonlyMap<string, BlockProjection> | ContentProjections

export interface ViewDependency {
  entity: string
  variant: string
  revision: string
  provenanceRevision?: string
  provenance: Provenance[]
}

/** Resolve the same scalar selector for JSON blocks and authored MDX. */
export function readFactScalar(data: unknown, target: string, selector: string, source: string) {
  let value = data
  for (const key of selector.split(".")) {
    if (!key || !record(value) || !Object.hasOwn(value, key))
      throw new DocsError(
        "DOCS_CONTENT_SELECTOR",
        `Missing ${selector} on ${target} in ${source}.`,
        { source },
      )
    value = value[key]
  }
  if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean")
    throw new DocsError(
      "DOCS_CONTENT_SELECTOR",
      `Expected a scalar at ${target}.${selector} in ${source}.`,
      { source },
    )
  return value
}

export function selectFactValue(data: unknown, target: string, selector: string, source: string) {
  return String(readFactScalar(data, target, selector, source))
}

/** Materialize an independently placed document. Includes and custom blocks read the same context-pinned index. */
export function composeView(view: DocumentView, reader: Reader, extensions: Projections = {}) {
  return {
    view,
    ...materialize(
      view,
      {
        type: "include",
        target: view.document,
        factRevision: view.factRevision,
        arguments: view.arguments,
        overrides: view.overrides,
      },
      reader,
      extensions,
    ),
  }
}

/** Copy the resolved instance into locally owned literal blocks, retaining a receipt for the original reads. */
export function detachFragment(
  instance: FragmentInclude,
  context: Context,
  reader: Reader,
  extensions: Projections = {},
  links?: DocumentView["links"],
) {
  const resolved = materialize(
    { id: instance.target, context, links },
    instance,
    reader,
    extensions,
  )
  return {
    content: structuredClone(resolved.content),
    sources: structuredClone(resolved.dependencies),
  }
}

/** Resolve a directly authored tree with the same reference and projection rules as an included fragment. */
export function composeContent(
  content: ContentTree,
  origin: BlockOrigin,
  context: Context,
  extensions: Projections = {},
  reader?: Reader,
  args?: Arguments,
) {
  return materialize(
    { id: origin.kind === "entity" ? origin.entity : origin.placement, context },
    { content, origin, args },
    reader ?? { resolve: () => ({ status: "not-found" as const }) },
    extensions,
  )
}

function materialize(
  view: Pick<DocumentView, "id" | "context" | "links">,
  root: FragmentInclude | { content: ContentTree; origin: BlockOrigin; args?: Arguments },
  reader: Reader,
  extensions: Projections,
) {
  const { blocks: blockProjections, annotations } =
    "get" in extensions ? { blocks: extensions } : extensions
  const valueProvider = "get" in extensions ? undefined : extensions.value
  function resolveValue(ref: ValueReference, args: Arguments, origin: BlockOrigin): JsonValue {
    function observed(value: JsonValue, variant?: string) {
      if (!("get" in extensions)) extensions.observeValue?.(ref, value, variant)
      return value
    }
    if (ref.kind === "entity" && ref.select) {
      const fact = read(ref.key)
      return observed(readFactScalar(fact.data, ref.key, ref.select, view.id), fact.variantId)
    }
    if (ref.kind === "props" && Object.hasOwn(args, ref.key) && !ref.select)
      return observed(args[ref.key]!)
    if (
      ref.kind === "context" &&
      view.context &&
      Object.hasOwn(view.context, ref.key) &&
      !ref.select
    )
      return observed(view.context[ref.key]!)
    if (ref.kind === "props") {
      const field = ref.select ? ref.key + "." + ref.select : ref.key
      let value: JsonValue | Arguments | undefined = args
      for (const key of field.split(".")) {
        if (!value || typeof value !== "object" || !Object.hasOwn(value, key)) {
          value = undefined
          break
        }
        value = Array.isArray(value) ? value[Number(key)] : value[key]
      }
      if (value !== undefined) return observed(value)
    }
    if (valueProvider) return valueProvider(ref, args, origin)
    throw new DocsError("DOCS_VALUE_MISSING", "No value provider for " + ref.key, {
      source: view.id,
    })
  }
  function resolveAttrs(attrs: JsonValue, args: Arguments, origin: BlockOrigin): JsonValue {
    if (attrs === null || typeof attrs !== "object") return attrs
    if (Array.isArray(attrs)) return attrs.map((item) => resolveAttrs(item, args, origin))
    if (Object.keys(attrs).length === 1 && Object.hasOwn(attrs, "$value")) {
      if (!isValueReference(attrs.$value))
        throw new DocsError("DOCS_VALUE_REFERENCE", "Invalid native value reference.", {
          source: view.id,
        })
      return resolveValue(attrs.$value, args, origin)
    }
    return Object.fromEntries(
      Object.entries(attrs).map(([key, value]) => [key, resolveAttrs(value, args, origin)]),
    )
  }
  const dependencies = new Map<string, ViewDependency>()
  const blocks: LiteralBlock[] = []
  type Group = Pick<ContentRenderGroup, "type" | "props">
  let owners: WeakMap<LiteralBlock, Group[]> | undefined
  const path = new Set<string>()
  function read(entity: string) {
    const result = reader.resolve(entity, view.context)
    if (result.status !== "exact")
      throw new DocsError("DOCS_CONTENT_REFERENCE", `${view.id}: ${entity} (${result.status}).`)
    const fact = result.value
    dependencies.set(entity, {
      entity,
      variant: fact.variantId,
      revision: fact.revision,
      provenanceRevision: fact.provenanceRevision,
      provenance: fact.provenance,
    })
    return fact
  }
  function target(id: string, pin?: string) {
    const fact = read(id)
    if (pin !== undefined && fact.factRevision !== pin)
      throw new DocsError("DOCS_CONTENT_PIN", `Stale fact pin for ${fact.variantId}.`)
    return fact
  }
  function include(
    { target: id, factRevision: pin, overrides, arguments: args }: FragmentInclude,
    overrideOrigin: BlockOrigin = { kind: "placement", placement: view.id },
    parent?: Arguments,
  ) {
    const fact = target(id, pin)
    if (path.has(id)) throw new DocsError("DOCS_CONTENT_CYCLE", [...path, id].join(" -> "))
    if (!isContentTree(fact.data))
      throw new DocsError("DOCS_CONTENT_INVALID", `Invalid content tree in ${id}.`)
    const resolved =
      args &&
      parent &&
      Object.fromEntries(
        Object.entries(args).map(([name, input]) => [
          name,
          resolveAttrs(input, parent, overrideOrigin),
        ]),
      )
    const parameters = bindArguments(id, fact.data.parameters, resolved ?? args)
    const owner: BlockOrigin = {
      kind: "entity",
      entity: id,
      variant: fact.variantId,
      provenance: fact.provenance,
    }
    path.add(id)
    const declared = new Set<string>()
    for (const { blockId: _address, ...block } of fact.data.blocks) {
      if (block.type === "slot") {
        if (declared.has(block.name))
          throw new DocsError("DOCS_CONTENT_SLOT", `Duplicate slot ${block.name} in ${id}.`)
        declared.add(block.name)
        const local = overrides && Object.hasOwn(overrides, block.name)
        for (const child of local ? overrides[block.name]! : block.fallback)
          emit(child, parameters, local ? overrideOrigin : owner)
      } else emit(block, parameters, owner)
    }
    for (const name of Object.keys(overrides ?? {})) {
      if (!declared.has(name))
        throw new DocsError("DOCS_CONTENT_SLOT", `Unknown slot ${name} in ${id}.`)
    }
    path.delete(id)
  }
  function emit(block: InstanceBlock, parameters: Arguments, origin: BlockOrigin) {
    if (block.type === "include") include(block, origin, parameters)
    else if (block.type === "value") {
      const value = resolveValue(block.ref, parameters, origin)
      if (typeof value === "object" && value !== null)
        throw new DocsError("DOCS_VALUE_TYPE", "Native text needs a scalar value.", {
          source: view.id,
        })
      blocks.push({ type: "paragraph", children: [{ type: "text", value: String(value) }] })
    } else if (block.type === "reference") {
      const fact = target(block.target, block.factRevision)
      if (block.select !== undefined) {
        const value = selectFactValue(fact.data, block.target, block.select, view.id)
        blocks.push({ type: "paragraph", children: [{ type: "text", value }] })
        return
      }
      const url =
        view.links && Object.hasOwn(view.links, block.target)
          ? view.links[block.target]
          : block.target.startsWith("document:") && record(fact.data)
            ? fact.data.route
            : undefined
      if (typeof url !== "string" || !url.trim())
        throw new DocsError(
          "DOCS_CONTENT_PLACEMENT",
          `Missing link for ${block.target} in ${view.id}.`,
        )
      blocks.push({
        type: "paragraph",
        children: [{ type: "link", url, children: [{ type: "text", value: block.label }] }],
      })
    } else if (block.type === "custom") {
      const extension = blockProjections?.get(block.name)
      if (!extension || (extension.allowsSource && !extension.allowsSource(origin))) {
        const source =
          origin.kind === "entity"
            ? (origin.provenance[0]?.source ?? origin.entity)
            : origin.placement
        if (extension && !block.fallbackText)
          throw new DocsError(
            "DOCS_CONTENT_BLOCK_SOURCE",
            `Projection for ${block.name} does not allow this source in ${view.id}.`,
            { source },
          )
        if (!block.fallbackText)
          throw new DocsError(
            "DOCS_CONTENT_BLOCK",
            `Missing projection for ${block.name} in ${view.id}.`,
          )
        const losses = (["web", "markdown"] as const).map((target): ProjectionLoss => ({
          target,
          kind: "custom-block",
          severity: "warning",
          source,
          message: `Used the author's text alternative for ${block.name} in ${view.id}.`,
        }))
        blocks.push({
          type: "paragraph",
          children: [{ type: "text", value: block.fallbackText }],
          losses,
        })
        for (const child of block.children ?? []) emit(child, parameters, origin)
        return
      }
      if (!extension.schema && (block.version ?? 1) !== 1)
        throw new DocsError(
          "DOCS_BLOCK_SCHEMA",
          `No versioned schema registered for ${block.name}.`,
        )
      const input = resolveAttrs(block.attrs, parameters, origin)
      const attrs = extension.schema
        ? upgradeCustomBlock({ ...block, attrs: input }, extension.schema).attrs
        : input
      const start = blocks.length
      for (const child of block.children ?? []) emit(child, parameters, origin)
      const children = block.children?.length ? blocks.splice(start) : undefined
      const group = extension.renderer && { type: extension.renderer, props: attrs }
      for (const projected of extension.project(attrs, read, parameters, children)) {
        const output = append(projected, origin)
        if (group) (owners ??= new WeakMap()).set(output, [group, ...(owners.get(projected) ?? [])])
      }
    } else append(block, origin)
  }
  function append(block: LiteralBlock, origin: BlockOrigin) {
    const output = annotations ? materializeAnnotations(block, annotations, origin) : block
    blocks.push(output)
    return output
  }
  if ("content" in root) {
    if (!isContentTree(root.content))
      throw new DocsError("DOCS_CONTENT_INVALID", "Invalid structured content.", {
        source: view.id,
      })
    const parameters = bindArguments(view.id, root.content.parameters, root.args)
    for (const block of root.content.blocks) {
      if (block.type === "slot")
        for (const child of block.fallback) emit(child, parameters, root.origin)
      else emit(block, parameters, root.origin)
    }
  } else include(root)
  const renderGroups: ContentRenderGroup[] = []
  let active: { owner: Group; span: ContentRenderGroup }[] = []
  if (owners)
    for (const [index, block] of blocks.entries()) {
      const path = owners.get(block) ?? []
      active = path.map((owner, depth) => {
        const existing = active[depth]
        if (existing?.owner === owner) {
          existing.span.end = index + 1
          return existing
        }
        const span = { ...owner, start: index, end: index + 1 }
        renderGroups.push(span)
        return { owner, span }
      })
    }
  const losses = blocks.flatMap(blockLosses)
  return {
    content: {
      schemaVersion: 1 as const,
      blocks,
      ...(renderGroups.length && { renderGroups }),
      ...(losses.length && { losses }),
    },
    dependencies: [...dependencies.values()],
  }
}

/** Re-resolve recorded reads to catch removed, changed, ambiguous and newly more-specific variants. */
export function affectedViews(previous: readonly ReturnType<typeof composeView>[], next: Reader) {
  return previous
    .filter(({ view, dependencies }) =>
      dependencies.some((dep) => {
        const result = next.resolve(dep.entity, view.context)
        return (
          result.status !== "exact" ||
          result.value.variantId !== dep.variant ||
          result.value.revision !== dep.revision ||
          result.value.provenanceRevision !== dep.provenanceRevision
        )
      }),
    )
    .map((result) => result.view.id)
}

export function blockLosses(block: LiteralBlock): ProjectionLoss[] {
  const own = block.losses ?? []
  if (block.type === "blockquote") return [...own, ...block.blocks.flatMap(blockLosses)]
  if (block.type === "list")
    return [...own, ...block.items.flatMap((item) => item.blocks.flatMap(blockLosses))]
  return own
}

export interface AnnotationProjection {
  renderer?: string
  schema: AttributeSchema
  /** Host policy. A restricted projection requires an origin and is checked before running the schema. */
  allowsSource?(origin: BlockOrigin): boolean
  /** Wrap the annotated children in a portable format. Core retains their text and nested formatting. */
  project(
    attrs: JsonValue,
  ):
    | { type: "link"; url: string; title?: string }
    | { type: "strong" | "emphasis" | "strikethrough" }
}

export type { ContentTree, ContentBlock, LiteralBlock, FragmentInclude } from "./content-schema.js"

/** A host-selected overlay supplies a semantic content entity for a named slot of a pinned upstream view. */
export interface SlotOverlay {
  owner: string
  entity: string
  slot: string
  priority: number
  upstreamFactRevision: string
  /** Exact applicability dimensions, such as the installed software version. */
  context?: Context
  /** Optional content pin for reproducible consumption. */
  factRevision?: string
}

export interface OverlayReceipt {
  /** Resolved includes and facts read by projections, including their provenance revision. */
  dependencies: Omit<ViewDependency, "provenance">[]
  publications?: {
    package: string
    version: string
    inventoryRevision: string
    export: string
    entity: string
  }[]
  upstream: { entity: string; variant: string; revision: string; factRevision: string }
  slots: {
    slot: string
    owner: string
    entity: string
    variant: string
    revision: string
    priority: number
    selected: boolean
  }[]
}

type OverlayDiagnostic = {
  slot?: string
  owner?: string
  entity: string
  reason: string
  expected?: string
  actual?: string
}

/** Resolve team overlays first, then feed the resulting includes to the ordinary view materializer. */
export function composeOverlays(
  view: DocumentView,
  overlays: readonly SlotOverlay[],
  reader: Reader,
  extensions: Projections = {},
) {
  const upstream = reader.resolve(view.document, view.context)
  const diagnostics: OverlayDiagnostic[] = []
  if (
    upstream.status !== "exact" ||
    !upstream.value.factRevision ||
    !isContentTree(upstream.value.data)
  )
    return {
      status: "blocked" as const,
      diagnostics: [
        {
          entity: view.document,
          reason: upstream.status === "exact" ? "unversioned-or-invalid-content" : upstream.status,
        },
      ] as OverlayDiagnostic[],
    }
  const fact = upstream.value
  const slots = new Set(
    upstream.value.data.blocks.flatMap((block) => (block.type === "slot" ? [block.name] : [])),
  )
  const receipt: OverlayReceipt = {
    dependencies: [],
    upstream: {
      entity: view.document,
      variant: fact.variantId,
      revision: fact.revision,
      factRevision: upstream.value.factRevision,
    },
    slots: [],
  }
  const groups = new Map<string, OverlayReceipt["slots"]>()
  // A copied declaration order must not choose a winner or perturb a lock.
  const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
  const ordered = [...overlays].sort(
    (a, b) =>
      compare(a.slot, b.slot) ||
      b.priority - a.priority ||
      compare(a.owner, b.owner) ||
      compare(a.entity, b.entity),
  )
  for (const overlay of ordered) {
    const { entity, owner, slot, priority } = overlay
    const report = (reason: string, expected?: string, actual?: string) =>
      diagnostics.push({
        entity,
        slot,
        owner,
        reason,
        ...(expected !== undefined && { expected }),
        ...(actual !== undefined && { actual }),
      })
    if (!owner.trim() || !Number.isSafeInteger(priority)) {
      report("invalid-declaration")
      continue
    }
    if (overlay.upstreamFactRevision !== fact.factRevision) {
      report("stale-upstream", overlay.upstreamFactRevision, fact.factRevision)
      continue
    }
    if (!slots.has(slot)) {
      report("missing-slot")
      continue
    }
    if (Object.hasOwn(view.overrides ?? {}, slot)) {
      report("placement-conflict")
      continue
    }
    const applicability = resolveContext([{ context: overlay.context ?? {} }], view.context)
    if (applicability.status !== "exact") {
      report(applicability.status)
      continue
    }
    const content = reader.resolve(entity, view.context)
    if (content.status !== "exact") {
      report(content.status)
      continue
    }
    if (!isContentTree(content.value.data)) {
      report("invalid-content")
      continue
    }
    if (overlay.factRevision !== undefined && overlay.factRevision !== content.value.factRevision) {
      report("stale-overlay", overlay.factRevision, content.value.factRevision)
      continue
    }
    const record = {
      slot,
      owner,
      entity,
      variant: content.value.variantId,
      revision: content.value.revision,
      priority,
      selected: false,
    }
    receipt.slots.push(record)
    const existing = groups.get(slot)
    if (existing) existing.push(record)
    else groups.set(slot, [record])
  }
  const overrides = Object.assign(Object.create(null), view.overrides) as NonNullable<
    DocumentView["overrides"]
  >
  for (const [slot, group] of groups) {
    const winner = group[0]!
    const tied = group.filter((item) => item.priority === winner.priority)
    if (tied.length > 1) {
      for (const item of tied)
        diagnostics.push({ slot, owner: item.owner, entity: item.entity, reason: "equal-priority" })
      continue
    }
    winner.selected = true
    overrides[slot] = [{ type: "include", target: winner.entity }]
  }
  if (diagnostics.length) return { status: "blocked" as const, diagnostics }
  const composed = composeView({ ...view, overrides }, reader, extensions)
  receipt.dependencies = composed.dependencies.map(
    ({ entity, variant, revision, provenanceRevision }) => ({
      entity,
      variant,
      revision,
      ...(provenanceRevision && { provenanceRevision }),
    }),
  )
  return { status: "ready" as const, receipt, ...composed }
}

type PublishedContent = Extract<ReadDocumentExport, { status: "exact" }>
type PublishedOverlay = Omit<SlotOverlay, "entity"> & { content: PublishedContent }

/** Compose only public exports the host opened. Retain the exact upstream and team releases in the overlay lock. */
export function composePublishedOverlays(
  view: Omit<DocumentView, "document">,
  upstream: PublishedContent,
  overlays: readonly PublishedOverlay[],
  imports: readonly PublishedContent[] = [],
  extensions: Projections = {},
) {
  const entities = new Map<string, SemanticEntity>()
  const owners = new Map<string, string>()
  const publications: NonNullable<OverlayReceipt["publications"]> = []
  const published = new Set<string>()
  for (const content of [upstream, ...overlays.map((overlay) => overlay.content), ...imports]) {
    const { entity, software, inventoryRevision } = content
    const owner = JSON.stringify([software.name, inventoryRevision])
    if (owners.has(entity) && owners.get(entity) !== owner)
      return {
        status: "blocked" as const,
        diagnostics: [{ entity, reason: "conflicting-publications" }],
      }
    owners.set(entity, owner)
    const source = JSON.stringify([owner, content.export])
    if (!published.has(source)) {
      publications.push({
        package: software.name,
        version: software.version,
        inventoryRevision,
        export: content.export,
        entity,
      })
      published.add(source)
    }
    const variant: EntityVariant =
      content.kind === "entity"
        ? content.value
        : {
            context: content.identity.dimensions,
            variantId: variantId(entity, content.identity.dimensions),
            revision: content.contentSha256,
            factRevision: content.contentSha256,
            provenance: content.value.provenance,
            data: {
              schemaVersion: 1,
              blocks: [{ type: "markdown", value: content.value.markdown }],
            },
          }
    const entry = entities.get(entity) ?? { id: entity, type: entity.split(":")[0]!, variants: [] }
    const prior = entry.variants.find((item) => item.variantId === variant.variantId)
    if (prior && prior.revision !== variant.revision)
      return {
        status: "blocked" as const,
        diagnostics: [{ entity, reason: "conflicting-exports" }],
      }
    if (!prior) entry.variants.push(variant)
    entities.set(entity, entry)
  }
  const reader = createSemanticReader({
    schemaVersion: 1,
    entities: [...entities.values()],
    relations: [],
  })
  const result = composeOverlays(
    { ...view, document: upstream.entity },
    overlays.map(({ content, ...overlay }) => ({ ...overlay, entity: content.entity })),
    reader,
    extensions,
  )
  if (result.status === "ready") {
    const key = (p: (typeof publications)[number]) =>
      JSON.stringify([p.package, p.inventoryRevision, p.export])
    result.receipt.publications = publications.sort((a, b) =>
      key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0,
    )
  }
  return result
}
