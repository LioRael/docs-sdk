import { compileMarkdown, parseContentMarkdown, stringifyContentBlock } from "./markdown.js"
import { DocsError, type Provenance } from "./model.js"
import type { createSemanticReader } from "./reader.js"
import type { Context, EntityVariant } from "./semantic.js"

export { parseContentMarkdown }
export type Inline = { type: "text" | "code"; value: string } | { type: "strong" | "emphasis"; children: Inline[] }
  | { type: "link"; url: string; title?: string; children: Inline[] }
  | { type: "image"; url: string; alt: string; title?: string }
export type TableAlignment = "left" | "center" | "right" | null
export interface ParagraphBlock { type: "paragraph"; children: Inline[] }
export interface ListBlock {
  type: "list"
  ordered: boolean
  start?: number
  spread?: boolean
  items: { checked?: boolean; spread?: boolean; blocks: (ParagraphBlock | ListBlock)[] }[]
}
export type LiteralBlock =
  | ParagraphBlock
  | ListBlock
  | { type: "heading"; depth: 1 | 2 | 3 | 4 | 5 | 6; children: Inline[] }
  | { type: "markdown"; value: string }
  | { type: "table"; align: TableAlignment[]; rows: Inline[][][] }
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue }
export interface FragmentInclude {
  type: "include"
  target: string
  factRevision?: string
  overrides?: Record<string, InstanceBlock[]>
}
export type InstanceBlock = LiteralBlock | FragmentInclude
  | { type: "custom"; name: string; attrs: JsonValue }
export type ContentBlock = (InstanceBlock | { type: "slot"; name: string; fallback: InstanceBlock[] }) & { blockId?: string }
export interface ContentTree { schemaVersion: 1; blocks: ContentBlock[] }
export interface DocumentView { id: string; document: string; context: Context }
type Reader = Pick<ReturnType<typeof createSemanticReader>, "resolve">
type ReadFact = (id: string) => EntityVariant
export interface BlockProjection {
  /** Trusted host code validates attributes, then projects them to portable blocks. Reads are tracked. */
  project(attrs: JsonValue, read: ReadFact): readonly LiteralBlock[]
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value)
}
function validInline(value: unknown, insideLink: boolean): boolean {
  if (!record(value)) return false
  if (value.type === "text" || value.type === "code") return typeof value.value === "string"
  if (value.type === "image" || value.type === "link") {
    if (typeof value.url !== "string" || (value.title !== undefined && typeof value.title !== "string")) return false
    if (value.type === "image") return typeof value.alt === "string"
    return !insideLink && Array.isArray(value.children) && value.children.every(child => validInline(child, true))
  }
  return (value.type === "strong" || value.type === "emphasis") && Array.isArray(value.children)
    && value.children.every(child => validInline(child, insideLink))
}
function inline(value: unknown): boolean {
  return validInline(value, false)
}
function json(value: unknown): boolean {
  if (value === null || typeof value === "string" || typeof value === "boolean") return true
  if (typeof value === "number") return Number.isFinite(value)
  if (Array.isArray(value)) return value.every(json)
  return record(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
    && Object.values(value).every(json)
}

/** Validate data decoded from JSON before using it as document or fragment content. */
export function isContentTree(value: unknown): value is ContentTree {
  if (!record(value) || value.schemaVersion !== 1 || !Array.isArray(value.blocks)) return false
  const ids = new Set<string>()
  return validBlocks(value.blocks, true) && value.blocks.every(block => {
    if (block.blockId === undefined) return true
    if (typeof block.blockId !== "string" || !block.blockId.trim() || ids.has(block.blockId)) return false
    ids.add(block.blockId)
    return true
  })
}

function validList(block: Record<string, unknown>): boolean {
  return typeof block.ordered === "boolean" && (block.spread === undefined || typeof block.spread === "boolean")
    && (block.start === undefined || block.ordered && typeof block.start === "number" && Number.isInteger(block.start) && block.start >= 0 && block.start <= 999999999)
    && Array.isArray(block.items) && block.items.length > 0 && block.items.every(item => record(item)
      && (item.checked === undefined || typeof item.checked === "boolean") && (item.spread === undefined || typeof item.spread === "boolean")
      && Array.isArray(item.blocks) && item.blocks.every(child => record(child) && (child.type === "list" ? validList(child)
        : child.type === "paragraph" && Array.isArray(child.children) && child.children.every(inline))))
}

function validBlocks(value: unknown, allowSlots: boolean): boolean {
  return Array.isArray(value) && value.every((block: unknown) => {
    if (!record(block) || (!allowSlots && block.blockId !== undefined)) return false
    switch (block.type) {
      case "include": return typeof block.target === "string" && block.target.startsWith("fragment:")
        && (block.factRevision === undefined || typeof block.factRevision === "string")
        && (block.overrides === undefined || record(block.overrides) && Object.values(block.overrides).every(children => validBlocks(children, false)))
      case "slot": return allowSlots && typeof block.name === "string" && !!block.name && validBlocks(block.fallback, false)
      case "custom": return typeof block.name === "string" && json(block.attrs)
      case "list": return validList(block)
      case "table": {
        const { align, rows } = block
        return Array.isArray(align) && align.length > 0 && align.every(value => [null, "left", "center", "right"].includes(value))
          && Array.isArray(rows) && rows.length > 0 && rows.every(row => Array.isArray(row) && row.length === align.length
            && row.every(cell => Array.isArray(cell) && cell.every(inline)))
      }
      case "markdown": return typeof block.value === "string"
      case "heading":
      case "paragraph":
        return (block.type === "paragraph" || typeof block.depth === "number" && [1, 2, 3, 4, 5, 6].includes(block.depth))
          && Array.isArray(block.children) && block.children.every(inline)
      default: return false
    }
  })
}

export interface ViewDependency {
  entity: string
  variant: string
  revision: string
  provenanceRevision?: string
  provenance: Provenance[]
}

/** Materialize an independently placed document. Includes and custom blocks read the same context-pinned index. */
export function composeView(view: DocumentView, reader: Reader, extensions: ReadonlyMap<string, BlockProjection> = new Map()) {
  return { view, ...materialize(view, { type: "include", target: view.document }, reader, extensions) }
}

/** Copy the resolved instance into locally owned literal blocks, retaining a receipt for the original reads. */
export function detachFragment(instance: FragmentInclude, context: Context, reader: Reader,
  extensions: ReadonlyMap<string, BlockProjection> = new Map()) {
  const resolved = materialize({ id: instance.target, context }, instance, reader, extensions)
  return { content: structuredClone(resolved.content), sources: structuredClone(resolved.dependencies) }
}

function materialize(view: Pick<DocumentView, "id" | "context">, root: FragmentInclude, reader: Reader,
  extensions: ReadonlyMap<string, BlockProjection>) {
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
  function include({ target: id, factRevision: pin, overrides }: FragmentInclude) {
    const fact = read(id)
    if (pin !== undefined && fact.factRevision !== pin) throw new DocsError("DOCS_CONTENT_PIN", `Stale fact pin for ${fact.variantId}.`)
    if (path.has(id)) throw new DocsError("DOCS_CONTENT_CYCLE", [...path, id].join(" -> "))
    if (!isContentTree(fact.data)) throw new DocsError("DOCS_CONTENT_INVALID", `Invalid content tree in ${id}.`)
    path.add(id)
    const declared = new Set<string>()
    for (const { blockId: _address, ...block } of fact.data.blocks) {
      if (block.type === "slot") {
        if (declared.has(block.name)) throw new DocsError("DOCS_CONTENT_SLOT", `Duplicate slot ${block.name} in ${id}.`)
        declared.add(block.name)
        const children = overrides && Object.hasOwn(overrides, block.name) ? overrides[block.name]! : block.fallback
        for (const child of children) emit(child)
      } else emit(block)
    }
    for (const name of Object.keys(overrides ?? {})) {
      if (!declared.has(name)) throw new DocsError("DOCS_CONTENT_SLOT", `Unknown slot ${name} in ${id}.`)
    }
    path.delete(id)
  }
  function emit(block: InstanceBlock) {
    if (block.type === "include") include(block)
    else if (block.type === "custom") {
      const extension = extensions.get(block.name)
      if (!extension) throw new DocsError("DOCS_CONTENT_BLOCK", `Missing projection for ${block.name} in ${view.id}.`)
      blocks.push(...extension.project(block.attrs, read))
    } else blocks.push(block)
  }
  include(root)
  return { content: { schemaVersion: 1 as const, blocks }, dependencies: [...dependencies.values()] }
}

/** Re-resolve recorded reads to catch removed, changed, ambiguous and newly more-specific variants. */
export function affectedViews(previous: readonly ReturnType<typeof composeView>[], next: Reader) {
  return previous.filter(({ view, dependencies }) => dependencies.some(dep => {
    const result = next.resolve(dep.entity, view.context)
    return result.status !== "exact" || result.value.variantId !== dep.variant || result.value.revision !== dep.revision
      || result.value.provenanceRevision !== dep.provenanceRevision
  })).map(result => result.view.id)
}

/** Project resolved blocks together so heading anchors and Markdown link definitions have document scope. */
export function projectContent(content: { schemaVersion: 1; blocks: readonly LiteralBlock[] }) {
  const markdown = content.blocks.map(stringifyContentBlock).join("\n\n")
  return compileMarkdown(markdown, "content.md")
}
