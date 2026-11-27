import { compileMarkdown, parseContentMarkdown, stringifyContentBlock } from "./markdown.js"
import { DocsError, type Provenance } from "./model.js"
import type { createSemanticReader } from "./reader.js"
import { isEntityId, type Context, type EntityVariant } from "./semantic.js"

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
  | { type: "codeBlock"; value: string; language?: string; meta?: string }
  | { type: "markdown"; value: string }
  | { type: "table"; align: TableAlignment[]; rows: Inline[][][] }
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue }
export type ParameterValue = string | number | boolean | null
export interface FragmentParameter { type: "string" | "number" | "boolean"; nullable?: boolean; default?: ParameterValue }
type Arguments = Readonly<Record<string, ParameterValue>>
export interface FragmentInclude {
  type: "include"
  target: string
  factRevision?: string
  arguments?: Arguments
  overrides?: Record<string, InstanceBlock[]>
}
export interface ContentReference { type: "reference"; target: string; label: string; factRevision?: string }
export interface CustomBlock { type: "custom"; name: string; attrs: JsonValue; version?: number }
export type InstanceBlock = LiteralBlock | FragmentInclude | ContentReference | CustomBlock
export type ContentBlock = (InstanceBlock | { type: "slot"; name: string; fallback: InstanceBlock[] }) & { blockId?: string }
export interface ContentTree { schemaVersion: 1; blocks: ContentBlock[]; parameters?: Record<string, FragmentParameter> }
export interface DocumentView { id: string; document: string; context: Context; arguments?: Arguments; links?: Readonly<Record<string, string>> }
type Reader = Pick<ReturnType<typeof createSemanticReader>, "resolve">
type ReadFact = (id: string) => EntityVariant
export interface CustomBlockSchema {
  version: number
  validate(attrs: JsonValue): boolean
  /** The migration at version n produces the attributes for version n + 1. */
  migrations?: ReadonlyMap<number, (attrs: JsonValue) => JsonValue>
}
export interface BlockProjection {
  schema?: CustomBlockSchema
  /** Trusted host code validates attributes, then projects them to portable blocks. Reads are tracked. */
  project(attrs: JsonValue, read: ReadFact, parameters?: Arguments): readonly LiteralBlock[]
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

const validVersion = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value > 0

/** Upgrade a copy. An authoring host can explicitly commit the result using a revision-checked block replacement. */
export function upgradeCustomBlock(block: CustomBlock & { blockId?: string }, schema: CustomBlockSchema) {
  const current = block.version ?? 1
  if (!validVersion(current) || !validVersion(schema.version) || current > schema.version)
    throw new DocsError("DOCS_BLOCK_SCHEMA", `Unsupported ${block.name} schema version ${current} for version ${schema.version}.`)
  let attrs = structuredClone(block.attrs)
  for (let version = current; version < schema.version; version++) {
    const migrate = schema.migrations?.get(version)
    if (!migrate) throw new DocsError("DOCS_BLOCK_SCHEMA", `Missing ${block.name} migration from version ${version}.`)
    attrs = migrate(attrs)
    if (!json(attrs)) throw new DocsError("DOCS_BLOCK_SCHEMA", `Invalid JSON from ${block.name} migration at version ${version}.`)
  }
  if (!schema.validate(attrs)) throw new DocsError("DOCS_BLOCK_SCHEMA", `Invalid ${block.name} attributes for version ${schema.version}.`)
  return { ...block, version: schema.version, attrs }
}

function matchesParameter(type: FragmentParameter["type"], nullable: boolean, value: unknown) {
  return value === null ? nullable : typeof value === type && (type !== "number" || Number.isFinite(value))
}
function parameterSpec(value: unknown): value is FragmentParameter {
  return record(value) && (value.type === "string" || value.type === "number" || value.type === "boolean")
    && (value.nullable === undefined || typeof value.nullable === "boolean")
    && (!Object.hasOwn(value, "default") || matchesParameter(value.type, value.nullable === true, value.default))
}
function bindArguments(id: string, specs: Record<string, FragmentParameter> = {}, args: Arguments = {}): Arguments {
  const result: Record<string, ParameterValue> = Object.create(null)
  for (const name of Object.keys(args)) if (!Object.hasOwn(specs, name))
    throw new DocsError("DOCS_CONTENT_ARGUMENT", `Unknown parameter ${name} in ${id}.`)
  for (const [name, spec] of Object.entries(specs)) {
    const value = Object.hasOwn(args, name) ? args[name] : spec.default
    if (value === undefined || !matchesParameter(spec.type, spec.nullable === true, value))
      throw new DocsError("DOCS_CONTENT_ARGUMENT", `Expected ${spec.type} for parameter ${name} in ${id}.`)
    result[name] = value
  }
  return Object.freeze(result)
}

/** Validate data decoded from JSON before using it as document or fragment content. */
export function isContentTree(value: unknown): value is ContentTree {
  if (!record(value) || value.schemaVersion !== 1 || !Array.isArray(value.blocks)) return false
  if (value.parameters !== undefined && (!record(value.parameters) || !Object.values(value.parameters).every(parameterSpec))) return false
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
      case "reference": return typeof block.target === "string" && isEntityId(block.target) && typeof block.label === "string" && !!block.label.trim()
        && (block.factRevision === undefined || typeof block.factRevision === "string")
      case "include": return typeof block.target === "string" && block.target.startsWith("fragment:")
        && (block.factRevision === undefined || typeof block.factRevision === "string")
        && (block.arguments === undefined || record(block.arguments) && Object.values(block.arguments).every(value => value === null
          || typeof value === "string" || typeof value === "boolean" || typeof value === "number" && Number.isFinite(value)))
        && (block.overrides === undefined || record(block.overrides) && Object.values(block.overrides).every(children => validBlocks(children, false)))
      case "slot": return allowSlots && typeof block.name === "string" && !!block.name && validBlocks(block.fallback, false)
      case "custom": return typeof block.name === "string" && json(block.attrs) && (block.version === undefined || validVersion(block.version))
      case "list": return validList(block)
      case "table": {
        const { align, rows } = block
        return Array.isArray(align) && align.length > 0 && align.every(value => [null, "left", "center", "right"].includes(value))
          && Array.isArray(rows) && rows.length > 0 && rows.every(row => Array.isArray(row) && row.length === align.length
            && row.every(cell => Array.isArray(cell) && cell.every(inline)))
      }
      case "codeBlock": return typeof block.value === "string"
        && (block.language === undefined || typeof block.language === "string" && /^\S+$/u.test(block.language))
        && (block.meta === undefined || !!block.language && typeof block.meta === "string" && !!block.meta.trim() && !/[\r\n]/.test(block.meta))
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
  return { view, ...materialize(view, { type: "include", target: view.document, arguments: view.arguments }, reader, extensions) }
}

/** Copy the resolved instance into locally owned literal blocks, retaining a receipt for the original reads. */
export function detachFragment(instance: FragmentInclude, context: Context, reader: Reader,
  extensions: ReadonlyMap<string, BlockProjection> = new Map(), links?: DocumentView["links"]) {
  const resolved = materialize({ id: instance.target, context, links }, instance, reader, extensions)
  return { content: structuredClone(resolved.content), sources: structuredClone(resolved.dependencies) }
}

function materialize(view: Pick<DocumentView, "id" | "context" | "links">, root: FragmentInclude, reader: Reader,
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
  function target(id: string, pin?: string) {
    const fact = read(id)
    if (pin !== undefined && fact.factRevision !== pin) throw new DocsError("DOCS_CONTENT_PIN", `Stale fact pin for ${fact.variantId}.`)
    return fact
  }
  function include({ target: id, factRevision: pin, overrides, arguments: args }: FragmentInclude) {
    const fact = target(id, pin)
    if (path.has(id)) throw new DocsError("DOCS_CONTENT_CYCLE", [...path, id].join(" -> "))
    if (!isContentTree(fact.data)) throw new DocsError("DOCS_CONTENT_INVALID", `Invalid content tree in ${id}.`)
    const parameters = bindArguments(id, fact.data.parameters, args)
    path.add(id)
    const declared = new Set<string>()
    for (const { blockId: _address, ...block } of fact.data.blocks) {
      if (block.type === "slot") {
        if (declared.has(block.name)) throw new DocsError("DOCS_CONTENT_SLOT", `Duplicate slot ${block.name} in ${id}.`)
        declared.add(block.name)
        const children = overrides && Object.hasOwn(overrides, block.name) ? overrides[block.name]! : block.fallback
        for (const child of children) emit(child, parameters)
      } else emit(block, parameters)
    }
    for (const name of Object.keys(overrides ?? {})) {
      if (!declared.has(name)) throw new DocsError("DOCS_CONTENT_SLOT", `Unknown slot ${name} in ${id}.`)
    }
    path.delete(id)
  }
  function emit(block: InstanceBlock, parameters: Arguments) {
    if (block.type === "include") include(block)
    else if (block.type === "reference") {
      const fact = target(block.target, block.factRevision)
      const url = view.links && Object.hasOwn(view.links, block.target) ? view.links[block.target]
        : block.target.startsWith("document:") && record(fact.data) ? fact.data.route : undefined
      if (typeof url !== "string" || !url.trim()) throw new DocsError("DOCS_CONTENT_PLACEMENT", `Missing link for ${block.target} in ${view.id}.`)
      blocks.push({ type: "paragraph", children: [{ type: "link", url, children: [{ type: "text", value: block.label }] }] })
    } else if (block.type === "custom") {
      const extension = extensions.get(block.name)
      if (!extension) throw new DocsError("DOCS_CONTENT_BLOCK", `Missing projection for ${block.name} in ${view.id}.`)
      if (!extension.schema && (block.version ?? 1) !== 1)
        throw new DocsError("DOCS_BLOCK_SCHEMA", `No versioned schema registered for ${block.name}.`)
      const attrs = extension.schema ? upgradeCustomBlock(block, extension.schema).attrs : block.attrs
      blocks.push(...extension.project(attrs, read, parameters))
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
