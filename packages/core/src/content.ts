import { compileMarkdown, parseContentMarkdown, stringifyContentBlock } from "./markdown.js"
import { DocsError, type Provenance } from "./model.js"
import type { createSemanticReader } from "./reader.js"
import type { Context, EntityVariant } from "./semantic.js"

export { parseContentMarkdown }
export type Inline = { type: "text" | "code"; value: string } | { type: "strong" | "emphasis"; children: Inline[] }
export type LiteralBlock =
  | { type: "paragraph"; children: Inline[] }
  | { type: "heading"; depth: 1 | 2 | 3 | 4 | 5 | 6; children: Inline[] }
  | { type: "markdown"; value: string }
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue }
export type ContentBlock = LiteralBlock | { type: "include"; target: string; factRevision?: string }
  | { type: "custom"; name: string; attrs: JsonValue }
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
function inline(value: unknown): boolean {
  if (!record(value)) return false
  if (value.type === "text" || value.type === "code") return typeof value.value === "string"
  return (value.type === "strong" || value.type === "emphasis") && Array.isArray(value.children) && value.children.every(inline)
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
  return value.blocks.every((block: unknown) => {
    if (!record(block)) return false
    switch (block.type) {
      case "include": return typeof block.target === "string" && block.target.startsWith("fragment:")
        && (block.factRevision === undefined || typeof block.factRevision === "string")
      case "custom": return typeof block.name === "string" && json(block.attrs)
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
  function include(id: string, pin?: string) {
    const fact = read(id)
    if (pin !== undefined && fact.factRevision !== pin) throw new DocsError("DOCS_CONTENT_PIN", `Stale fact pin for ${fact.variantId}.`)
    if (path.has(id)) throw new DocsError("DOCS_CONTENT_CYCLE", [...path, id].join(" -> "))
    if (!isContentTree(fact.data)) throw new DocsError("DOCS_CONTENT_INVALID", `Invalid content tree in ${id}.`)
    path.add(id)
    for (const block of fact.data.blocks) {
      if (block.type === "include") include(block.target, block.factRevision)
      else if (block.type === "custom") {
        const extension = extensions.get(block.name)
        if (!extension) throw new DocsError("DOCS_CONTENT_BLOCK", `Missing projection for ${block.name} in ${id}.`)
        blocks.push(...extension.project(block.attrs, read))
      } else blocks.push(block)
    }
    path.delete(id)
  }
  include(view.document)
  return { view, content: { schemaVersion: 1 as const, blocks }, dependencies: [...dependencies.values()] }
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
