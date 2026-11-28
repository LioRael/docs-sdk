import { parseContentMarkdown, projectContentBlocks } from "./markdown.js"
import { materializeAnnotations } from "./annotation-projection.js"
import { DocsError, type Provenance, type ProjectionLoss, type ViewPlacement } from "./model.js"
import type { createSemanticReader } from "./reader.js"
import type { Context, EntityVariant } from "./semantic.js"

import { bindArguments, isContentTree, record, upgradeCustomBlock, type Arguments, type AttributeSchema, type FragmentInclude, type CustomBlockSchema,
  type JsonValue, type LiteralBlock, type InstanceBlock } from "./content-schema.js"

export { isMediaBlock, type MediaBlock } from "./content-schema.js"
export { isContentTree, parseContentMarkdown, upgradeCustomBlock }
export { parseContentMdx } from "./markdown.js"
export { upgradeContentBlocks } from "./content-schema.js"
export type { ContentExtensionSchemas, AttributeSchema, InlineAnnotation, Inline, TableAlignment, ParagraphBlock, ListBlock, LiteralBlock, JsonValue, ParameterValue,
  FragmentParameter, FragmentInclude, ContentReference, CustomBlock, InstanceBlock, ContentBlock, ContentTree, CustomBlockSchema } from "./content-schema.js"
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
export type BlockOrigin = { kind: "placement"; placement: string } |
  { kind: "entity"; entity: string; variant: string; provenance: readonly Provenance[] }

export interface BlockProjection {
  /** Host policy, checked before attribute validation, migration and projection. */
  allowsSource?(origin: BlockOrigin): boolean
  schema?: CustomBlockSchema
  /** Trusted host code validates attributes, then projects them to portable blocks. Reads are tracked. */
  project(attrs: JsonValue, read: ReadFact, parameters?: Arguments): readonly LiteralBlock[]
}

export interface ContentProjections {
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

/** Materialize an independently placed document. Includes and custom blocks read the same context-pinned index. */
export function composeView(view: DocumentView, reader: Reader, extensions: Projections = {}) {
  return { view, ...materialize(view, { type: "include", target: view.document, factRevision: view.factRevision, arguments: view.arguments, overrides: view.overrides }, reader, extensions) }
}

/** Copy the resolved instance into locally owned literal blocks, retaining a receipt for the original reads. */
export function detachFragment(instance: FragmentInclude, context: Context, reader: Reader,
  extensions: Projections = {}, links?: DocumentView["links"]) {
  const resolved = materialize({ id: instance.target, context, links }, instance, reader, extensions)
  return { content: structuredClone(resolved.content), sources: structuredClone(resolved.dependencies) }
}

function materialize(view: Pick<DocumentView, "id" | "context" | "links">, root: FragmentInclude, reader: Reader,
  extensions: Projections) {
  const { blocks: blockProjections, annotations } = "get" in extensions ? { blocks: extensions } : extensions
  const dependencies = new Map<string, ViewDependency>()
  const blocks: LiteralBlock[] = []
  const path = new Set<string>()
  function read(entity: string) {
    const result = reader.resolve(entity, view.context)
    if (result.status !== "exact") throw new DocsError("DOCS_CONTENT_REFERENCE", `${view.id}: ${entity} (${result.status}).`)
    const fact = result.value
    dependencies.set(entity, { entity, variant: fact.variantId, revision: fact.revision, provenanceRevision: fact.provenanceRevision, provenance: fact.provenance })
    return fact
  }
  function target(id: string, pin?: string) {
    const fact = read(id)
    if (pin !== undefined && fact.factRevision !== pin) throw new DocsError("DOCS_CONTENT_PIN", `Stale fact pin for ${fact.variantId}.`)
    return fact
  }
  function include({ target: id, factRevision: pin, overrides, arguments: args }: FragmentInclude, overrideOrigin: BlockOrigin = { kind: "placement", placement: view.id }) {
    const fact = target(id, pin)
    if (path.has(id)) throw new DocsError("DOCS_CONTENT_CYCLE", [...path, id].join(" -> "))
    if (!isContentTree(fact.data)) throw new DocsError("DOCS_CONTENT_INVALID", `Invalid content tree in ${id}.`)
    const parameters = bindArguments(id, fact.data.parameters, args)
    const owner: BlockOrigin = { kind: "entity", entity: id, variant: fact.variantId, provenance: fact.provenance }
    path.add(id)
    const declared = new Set<string>()
    for (const { blockId: _address, ...block } of fact.data.blocks) {
      if (block.type === "slot") {
        if (declared.has(block.name)) throw new DocsError("DOCS_CONTENT_SLOT", `Duplicate slot ${block.name} in ${id}.`)
        declared.add(block.name)
        const local = overrides && Object.hasOwn(overrides, block.name)
        for (const child of local ? overrides[block.name]! : block.fallback) emit(child, parameters, local ? overrideOrigin : owner)
      } else emit(block, parameters, owner)
    }
    for (const name of Object.keys(overrides ?? {})) {
      if (!declared.has(name)) throw new DocsError("DOCS_CONTENT_SLOT", `Unknown slot ${name} in ${id}.`)
    }
    path.delete(id)
  }
  function emit(block: InstanceBlock, parameters: Arguments, origin: BlockOrigin) {
    if (block.type === "include") include(block, origin)
    else if (block.type === "reference") {
      const fact = target(block.target, block.factRevision)
      const url = view.links && Object.hasOwn(view.links, block.target) ? view.links[block.target]
        : block.target.startsWith("document:") && record(fact.data) ? fact.data.route : undefined
      if (typeof url !== "string" || !url.trim()) throw new DocsError("DOCS_CONTENT_PLACEMENT", `Missing link for ${block.target} in ${view.id}.`)
      blocks.push({ type: "paragraph", children: [{ type: "link", url, children: [{ type: "text", value: block.label }] }] })
    } else if (block.type === "custom") {
      const extension = blockProjections?.get(block.name)
      if (!extension || extension.allowsSource && !extension.allowsSource(origin)) {
        const source = origin.kind === "entity" ? origin.provenance[0]?.source ?? origin.entity : origin.placement
        if (extension && !block.fallbackText)
          throw new DocsError("DOCS_CONTENT_BLOCK_SOURCE", `Projection for ${block.name} does not allow this source in ${view.id}.`, { source })
        if (!block.fallbackText) throw new DocsError("DOCS_CONTENT_BLOCK", `Missing projection for ${block.name} in ${view.id}.`)
        const losses = (["web", "markdown"] as const).map((target): ProjectionLoss => ({
          target, kind: "custom-block", severity: "warning", source, message: `Used the author's text alternative for ${block.name} in ${view.id}.` }))
        blocks.push({ type: "paragraph", children: [{ type: "text", value: block.fallbackText }], losses })
        return
      }
      if (!extension.schema && (block.version ?? 1) !== 1)
        throw new DocsError("DOCS_BLOCK_SCHEMA", `No versioned schema registered for ${block.name}.`)
      const attrs = extension.schema ? upgradeCustomBlock(block, extension.schema).attrs : block.attrs
      for (const projected of extension.project(attrs, read, parameters)) append(projected, origin)
    } else append(block, origin)
  }
  function append(block: LiteralBlock, origin: BlockOrigin) {
    blocks.push(annotations ? materializeAnnotations(block, annotations, origin) : block)
  }
  include(root)
  const losses = blocks.flatMap(blockLosses)
  return { content: { schemaVersion: 1 as const, blocks, ...(losses.length && { losses }) }, dependencies: [...dependencies.values()] }
}

/** Re-resolve recorded reads to catch removed, changed, ambiguous and newly more-specific variants. */
export function affectedViews(previous: readonly ReturnType<typeof composeView>[], next: Reader) {
  return previous.filter(({ view, dependencies }) => dependencies.some(dep => {
    const result = next.resolve(dep.entity, view.context)
    return result.status !== "exact" || result.value.variantId !== dep.variant || result.value.revision !== dep.revision
      || result.value.provenanceRevision !== dep.provenanceRevision
  })).map(result => result.view.id)
}

function blockLosses(block: LiteralBlock): ProjectionLoss[] {
  const own = block.losses ?? []
  if (block.type === "blockquote") return [...own, ...block.blocks.flatMap(blockLosses)]
  if (block.type === "list") return [...own, ...block.items.flatMap(item => item.blocks.flatMap(blockLosses))]
  return own
}

export interface AnnotationProjection {
  schema: AttributeSchema
  /** Host policy. A restricted projection requires an origin and is checked before running the schema. */
  allowsSource?(origin: BlockOrigin): boolean
  /** Wrap the annotated children in a portable format. Core retains their text and nested formatting. */
  project(attrs: JsonValue): { type: "link"; url: string; title?: string } | { type: "strong" | "emphasis" | "strikethrough" }
}

/** Project resolved blocks together so heading anchors and Markdown link definitions have document scope. */
export function projectContent(content: { schemaVersion: 1; blocks: readonly LiteralBlock[]; losses?: readonly ProjectionLoss[] },
  options: { annotations?: ReadonlyMap<string, AnnotationProjection>; source?: string; origin?: BlockOrigin } = {}) {
  const losses: ProjectionLoss[] = []
  const result = projectContentBlocks(content.blocks, options.annotations, options.source ?? "content.md", losses, options.origin)
  return { ...result, losses: [...result.losses, ...losses, ...(content.losses ?? content.blocks.flatMap(blockLosses))] }
}
