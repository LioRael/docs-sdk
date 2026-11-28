import { DocsError, type ProjectionLoss } from "./model.js"
import { isEntityId } from "./semantic.js"

export interface InlineAnnotation { type: "annotation"; name: string; attrs: JsonValue; version?: number; children: Inline[] }
export type Inline = InlineAnnotation | { type: "text" | "code"; value: string } | { type: "strong" | "emphasis" | "strikethrough"; children: Inline[] }
  | { type: "hardBreak" }
  | { type: "link"; url: string; title?: string; children: Inline[] }
  | { type: "image"; url: string; alt: string; title?: string }
export type TableAlignment = "left" | "center" | "right" | null
export interface ParagraphBlock { type: "paragraph"; children: Inline[] }
export interface ListBlock {
  type: "list"
  ordered: boolean
  start?: number
  spread?: boolean
  items: { checked?: boolean; spread?: boolean; blocks: StructuredBlock[] }[]
}
export type LiteralBlock = { type: "markdown"; value: string; losses?: ProjectionLoss[] } | StructuredBlock
type StructuredBlock = (
  | ParagraphBlock
  | ListBlock
  | { type: "heading"; depth: 1 | 2 | 3 | 4 | 5 | 6; children: Inline[] }
  | { type: "codeBlock"; value: string; language?: string; meta?: string }
  | { type: "blockquote"; blocks: StructuredBlock[] }
  | { type: "table"; align: TableAlignment[]; rows: Inline[][][] }) & { losses?: ProjectionLoss[] }
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue }
export type ParameterValue = string | number | boolean | null
export interface FragmentParameter { type: "string" | "number" | "boolean"; nullable?: boolean; default?: ParameterValue }
export type Arguments = Readonly<Record<string, ParameterValue>>
export interface FragmentInclude {
  type: "include"
  target: string
  factRevision?: string
  arguments?: Arguments
  overrides?: Record<string, InstanceBlock[]>
}
export interface ContentReference { type: "reference"; target: string; label: string; factRevision?: string }
export interface CustomBlock { type: "custom"; name: string; attrs: JsonValue; version?: number; fallbackText?: string }
export type InstanceBlock = LiteralBlock | FragmentInclude | ContentReference | CustomBlock
export type ContentBlock = (InstanceBlock | { type: "slot"; name: string; fallback: InstanceBlock[] }) & { blockId?: string }
export interface ContentTree { schemaVersion: 1; blocks: ContentBlock[]; parameters?: Record<string, FragmentParameter> }
export interface CustomBlockSchema {
  version: number
  validate(attrs: JsonValue): boolean
  /** The migration at version n produces the attributes for version n + 1. */
  migrations?: ReadonlyMap<number, (attrs: JsonValue) => JsonValue>
}

export type AttributeSchema = CustomBlockSchema

export function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value)
}
function validInline(value: unknown, insideLink: boolean): boolean {
  if (!record(value)) return false
  if (value.type === "hardBreak") return true
  if (value.type === "text" || value.type === "code") return typeof value.value === "string"
  if (value.type === "annotation") return typeof value.name === "string" && value.name.trim().length > 0 && json(value.attrs)
    && (value.version === undefined || validVersion(value.version)) && Array.isArray(value.children)
    && value.children.every(child => validInline(child, insideLink))
  if (value.type === "image" || value.type === "link") {
    if (typeof value.url !== "string" || (value.title !== undefined && typeof value.title !== "string")) return false
    if (value.type === "image") return typeof value.alt === "string"
    return !insideLink && Array.isArray(value.children) && value.children.every(child => validInline(child, true))
  }
  return (value.type === "strong" || value.type === "emphasis" || value.type === "strikethrough") && Array.isArray(value.children)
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
  return { ...block, version: schema.version, attrs: extensionAttributes(block, schema) }
}

export function extensionAttributes(block: Pick<CustomBlock, "name" | "attrs" | "version">, schema: AttributeSchema, source?: string) {
  const location = source === undefined ? {} : { source }
  const current = block.version ?? 1
  if (!validVersion(current) || !validVersion(schema.version) || current > schema.version)
    throw new DocsError("DOCS_BLOCK_SCHEMA", `Unsupported ${block.name} schema version ${current} for version ${schema.version}.`, location)
  let attrs = structuredClone(block.attrs)
  for (let version = current; version < schema.version; version++) {
    const migrate = schema.migrations?.get(version)
    if (!migrate) throw new DocsError("DOCS_BLOCK_SCHEMA", `Missing ${block.name} migration from version ${version}.`, location)
    attrs = migrate(attrs)
    if (!json(attrs)) throw new DocsError("DOCS_BLOCK_SCHEMA", `Invalid JSON from ${block.name} migration at version ${version}.`, location)
  }
  if (!schema.validate(attrs)) throw new DocsError("DOCS_BLOCK_SCHEMA", `Invalid ${block.name} attributes for version ${schema.version}.`, location)
  return attrs
}

/** Upgrade registered custom blocks owned by this tree, including slot defaults and nested instance overrides. */
export function upgradeContentBlocks(content: ContentTree, schemas: ReadonlyMap<string, CustomBlockSchema>): ContentTree {
  const candidate = structuredClone(content)
  function upgrade(block: InstanceBlock): InstanceBlock {
    if (block.type === "custom") {
      const schema = schemas.get(block.name)
      if (schema) return upgradeCustomBlock(block, schema)
    }
    if (block.type === "include" && block.overrides)
      for (const [slot, blocks] of Object.entries(block.overrides)) block.overrides[slot] = blocks.map(upgrade)
    return block
  }
  candidate.blocks = candidate.blocks.map(block => {
    if (block.type !== "slot") return upgrade(block)
    block.fallback = block.fallback.map(upgrade)
    return block
  })
  return candidate
}

function matchesParameter(type: FragmentParameter["type"], nullable: boolean, value: unknown) {
  return value === null ? nullable : typeof value === type && (type !== "number" || Number.isFinite(value))
}
function parameterSpec(value: unknown): value is FragmentParameter {
  return record(value) && (value.type === "string" || value.type === "number" || value.type === "boolean")
    && (value.nullable === undefined || typeof value.nullable === "boolean")
    && (!Object.hasOwn(value, "default") || matchesParameter(value.type, value.nullable === true, value.default))
}
export function bindArguments(id: string, specs: Record<string, FragmentParameter> = {}, args: Arguments = {}): Arguments {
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
      && validStructuredBlocks(item.blocks))
}

function validStructuredBlocks(blocks: unknown): boolean {
  return Array.isArray(blocks) && blocks.every(child => record(child)
    && typeof child.type === "string" && ["paragraph", "heading", "codeBlock", "list", "table", "blockquote"].includes(child.type))
    && validBlocks(blocks, false)
}

function projectionLoss(value: unknown): value is ProjectionLoss {
  return record(value) && (value.target === "web" || value.target === "markdown")
    && (value.severity === "warning" || value.severity === "info")
    && ["raw-html", "interactive-example", "mdx-component", "custom-block", "custom-mark"].some(kind => kind === value.kind)
    && typeof value.source === "string" && typeof value.message === "string"
    && (value.line === undefined || typeof value.line === "number" && Number.isSafeInteger(value.line) && value.line >= 1)
}

function validBlocks(value: unknown, allowSlots: boolean): boolean {
  return Array.isArray(value) && value.every((block: unknown) => {
    if (!record(block) || (!allowSlots && block.blockId !== undefined)) return false
    if (block.losses !== undefined && (["slot", "reference", "include", "custom"].some(type => type === block.type)
      || !Array.isArray(block.losses) || !block.losses.every(projectionLoss))) return false
    switch (block.type) {
      case "reference": return typeof block.target === "string" && isEntityId(block.target) && typeof block.label === "string" && !!block.label.trim()
        && (block.factRevision === undefined || typeof block.factRevision === "string")
      case "include": return typeof block.target === "string" && block.target.startsWith("fragment:")
        && (block.factRevision === undefined || typeof block.factRevision === "string")
        && (block.arguments === undefined || record(block.arguments) && Object.values(block.arguments).every(value => value === null
          || typeof value === "string" || typeof value === "boolean" || typeof value === "number" && Number.isFinite(value)))
        && (block.overrides === undefined || record(block.overrides) && Object.values(block.overrides).every(children => validBlocks(children, false)))
      case "slot": return allowSlots && typeof block.name === "string" && !!block.name && validBlocks(block.fallback, false)
      case "custom": return typeof block.name === "string" && json(block.attrs)
        && (block.fallbackText === undefined || typeof block.fallbackText === "string" && !!block.fallbackText.trim()) && (block.version === undefined || validVersion(block.version))
      case "blockquote": return validStructuredBlocks(block.blocks)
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
