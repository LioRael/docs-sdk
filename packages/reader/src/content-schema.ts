import { DocsError, type ProjectionLoss } from "./model.js"
import { isEntityId } from "./semantic.js"

export interface InlineAnnotation {
  type: "annotation"
  name: string
  attrs: JsonValue
  version?: number
  children: Inline[]
}
export type Inline =
  | InlineAnnotation
  | { type: "text" | "code"; value: string }
  | { type: "strong" | "emphasis" | "strikethrough"; children: Inline[] }
  | { type: "hardBreak" }
  | { type: "link"; url: string; title?: string; children: Inline[] }
  | { type: "image"; url: string; alt: string; title?: string }
export type TableAlignment = "left" | "center" | "right" | null
export interface ParagraphBlock {
  type: "paragraph"
  children: Inline[]
}
export interface ListBlock {
  type: "list"
  ordered: boolean
  start?: number
  spread?: boolean
  items: { checked?: boolean; spread?: boolean; blocks: StructuredBlock[] }[]
}
export interface MediaBlock {
  type: "media"
  kind: "audio" | "video"
  url: string
  title: string
  transcript?: { url: string; title: string }
  losses?: ProjectionLoss[]
}

/** Media can be owned by the host site or served by an absolute HTTP(S) URL. */
export function mediaUrl(value: string) {
  if (value.startsWith("/")) {
    if (value.startsWith("//") || /[\\\x00-\x20\x7f]/.test(value)) return
    const url = new URL(value, "https://docs.invalid")
    if (!url.pathname.startsWith("//") && !/%(?:2f|5c)/i.test(url.pathname))
      return url.pathname + url.search + url.hash
    return
  }
  const url = URL.parse(value)
  if (url?.protocol === "http:" || url?.protocol === "https:") return url.href
}

function validMediaLink(value: Record<string, unknown>) {
  return (
    typeof value.title === "string" &&
    !!value.title.trim() &&
    typeof value.url === "string" &&
    mediaUrl(value.url) !== undefined
  )
}

export function isMediaBlock(value: unknown): value is MediaBlock {
  return (
    record(value) &&
    value.type === "media" &&
    (value.kind === "audio" || value.kind === "video") &&
    validMediaLink(value) &&
    (value.transcript === undefined ||
      (record(value.transcript) && validMediaLink(value.transcript)))
  )
}

export type LiteralBlock = (
  MediaBlock | { type: "markdown"; value: string; losses?: ProjectionLoss[] } | StructuredBlock
) & { outline?: import("./outline.js").ProjectedOutline }
type StructuredBlock = (
  | ParagraphBlock
  | ListBlock
  | { type: "heading"; depth: 1 | 2 | 3 | 4 | 5 | 6; children: Inline[] }
  | { type: "codeBlock"; value: string; language?: string; meta?: string }
  | { type: "blockquote"; blocks: StructuredBlock[] }
  | {
      type: "table"
      align: TableAlignment[]
      rows: Inline[][][]
      /** Corresponds to rows, including the header at index zero. */
      rowOutlines?: readonly (import("./outline.js").ProjectedOutline | null)[]
    }
) & { losses?: ProjectionLoss[] }
export type JsonValue =
  null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue }
export interface ValueReference {
  kind:
    | "value"
    | "param"
    | "context"
    | "data"
    | "props"
    | "state"
    | "entity"
    | "resource"
    | "provider"
    | "compute"
  key: string
  select?: string
  args?: JsonValue
}
/** Serialized read of an explicitly bound document input. */
export type DocumentValueReference = Pick<ValueReference, "key" | "select"> & {
  kind: "state" | "props" | "context"
}
export type DocumentInputs = Readonly<Record<string, DocumentValueReference>>
export type DocumentStateDerivations = Readonly<Record<string, string>>
export function isDocumentStateDerivations(value: unknown): value is DocumentStateDerivations {
  return (
    record(value) &&
    Object.entries(value).every(
      ([key, source]) =>
        /^[\w$-]+$/.test(key) &&
        typeof source === "string" &&
        /^state\.[\w$-]+(?:\.[\w$-]+)*$/.test(source),
    )
  )
}
export function isValueReference(value: unknown): value is ValueReference {
  return (
    record(value) &&
    typeof value.kind === "string" &&
    [
      "value",
      "param",
      "context",
      "data",
      "props",
      "state",
      "entity",
      "resource",
      "provider",
      "compute",
    ].includes(value.kind) &&
    typeof value.key === "string" &&
    !!value.key &&
    (value.select === undefined || (typeof value.select === "string" && !!value.select)) &&
    (value.args === undefined || (value.kind === "compute" && isComputeArguments(value.args)))
  )
}
/** Computation arguments cross a JSON boundary. Limit work before serializing a programmatically supplied graph. */
export function isComputeArguments(value: unknown): value is JsonValue {
  let remaining = 10000
  function visit(item: unknown, depth: number): boolean {
    if (--remaining < 0 || depth > 64) return false
    if (item === null || typeof item === "string" || typeof item === "boolean") return true
    if (typeof item === "number") return Number.isFinite(item)
    if (Array.isArray(item)) {
      if (item.length > remaining || Reflect.ownKeys(item).length !== item.length + 1) return false
      for (let index = 0; index < item.length; index++) {
        const property = Object.getOwnPropertyDescriptor(item, index)
        if (!property?.enumerable || !("value" in property) || !visit(property.value, depth + 1))
          return false
      }
      return true
    }
    if (!record(item) || ![Object.prototype, null].includes(Object.getPrototypeOf(item)))
      return false
    return Reflect.ownKeys(item).every((key) => {
      const property = Object.getOwnPropertyDescriptor(item, key)!
      return (
        typeof key === "string" &&
        property.enumerable &&
        "value" in property &&
        visit(property.value, depth + 1)
      )
    })
  }
  return visit(value, 0)
}
export interface ValueBlock {
  type: "value"
  ref: ValueReference
}
export interface DocumentProp {
  type: "string" | "number" | "boolean" | "null" | "object" | "array"
  nullable?: boolean
  required?: boolean
  default?: JsonValue
}
export type Arguments = Readonly<Record<string, JsonValue>>
export interface FragmentInclude {
  type: "include"
  target: string
  factRevision?: string
  arguments?: Arguments
  overrides?: Record<string, InstanceBlock[]>
}
export type ContentReference = { type: "reference"; target: string; factRevision?: string } & (
  { label: string; select?: never } | { select: string; label?: never }
)
export interface CustomBlock {
  type: "custom"
  name: string
  attrs: JsonValue
  version?: number
  fallbackText?: string
  children?: InstanceBlock[]
}
export type InstanceBlock =
  ValueBlock | LiteralBlock | FragmentInclude | ContentReference | CustomBlock
export type ContentBlock = (
  InstanceBlock | { type: "slot"; name: string; fallback: InstanceBlock[] }
) & { blockId?: string }
export interface ContentTree {
  schemaVersion: 1
  blocks: ContentBlock[]
  parameters?: Record<string, DocumentProp>
}
export interface CustomBlockSchema {
  version: number
  validate(attrs: JsonValue): boolean
  normalize?(attrs: JsonValue): JsonValue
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
  if (value.type === "annotation")
    return (
      typeof value.name === "string" &&
      value.name.trim().length > 0 &&
      isJsonValue(value.attrs) &&
      (value.version === undefined || validVersion(value.version)) &&
      Array.isArray(value.children) &&
      value.children.every((child) => validInline(child, insideLink))
    )
  if (value.type === "image" || value.type === "link") {
    if (
      typeof value.url !== "string" ||
      (value.title !== undefined && typeof value.title !== "string")
    )
      return false
    if (value.type === "image") return typeof value.alt === "string"
    return (
      !insideLink &&
      Array.isArray(value.children) &&
      value.children.every((child) => validInline(child, true))
    )
  }
  return (
    (value.type === "strong" || value.type === "emphasis" || value.type === "strikethrough") &&
    Array.isArray(value.children) &&
    value.children.every((child) => validInline(child, insideLink))
  )
}
function inline(value: unknown): boolean {
  return validInline(value, false)
}
export function isJsonValue(value: unknown): value is JsonValue {
  if (value === null || typeof value === "string" || typeof value === "boolean") return true
  if (typeof value === "number") return Number.isFinite(value)
  if (Array.isArray(value)) return value.every(isJsonValue)
  return (
    record(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null) &&
    Object.values(value).every(isJsonValue)
  )
}

const validVersion = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0

/** Upgrade a copy. An authoring host can explicitly commit the result using a revision-checked block replacement. */
export function upgradeCustomBlock(
  block: CustomBlock & { blockId?: string },
  schema: CustomBlockSchema,
) {
  return { ...block, version: schema.version, attrs: extensionAttributes(block, schema) }
}

export function extensionAttributes(
  block: Pick<CustomBlock, "name" | "attrs" | "version">,
  schema: AttributeSchema,
  source?: string,
) {
  const location = source === undefined ? {} : { source }
  const current = block.version ?? 1
  if (!validVersion(current) || !validVersion(schema.version) || current > schema.version)
    throw new DocsError(
      "DOCS_BLOCK_SCHEMA",
      `Unsupported ${block.name} schema version ${current} for version ${schema.version}.`,
      location,
    )
  let attrs = structuredClone(block.attrs)
  for (let version = current; version < schema.version; version++) {
    const migrate = schema.migrations?.get(version)
    if (!migrate)
      throw new DocsError(
        "DOCS_BLOCK_SCHEMA",
        `Missing ${block.name} migration from version ${version}.`,
        location,
      )
    attrs = migrate(attrs)
    if (!isJsonValue(attrs))
      throw new DocsError(
        "DOCS_BLOCK_SCHEMA",
        `Invalid JSON from ${block.name} migration at version ${version}.`,
        location,
      )
  }
  if (!schema.validate(attrs))
    throw new DocsError(
      "DOCS_BLOCK_SCHEMA",
      `Invalid ${block.name} attributes for version ${schema.version}.`,
      location,
    )
  if (!schema.normalize) return attrs
  const normalized = schema.normalize(attrs)
  if (!isJsonValue(normalized))
    throw new DocsError(
      "DOCS_BLOCK_SCHEMA",
      `Invalid JSON after normalizing ${block.name}.`,
      location,
    )
  return normalized
}

export type ContentExtensionSchemas =
  | ReadonlyMap<string, CustomBlockSchema>
  | {
      blocks?: ReadonlyMap<string, AttributeSchema>
      annotations?: ReadonlyMap<string, AttributeSchema>
    }

/** Visit only locally authored schema nodes. Paths are relative to the root blocks array. */
export function visitContentExtensions(
  content: ContentTree,
  schemas: ContentExtensionSchemas,
  visit: (
    node: CustomBlock | InlineAnnotation,
    schema: AttributeSchema,
    path: (string | number)[],
  ) => void,
) {
  const registry = "get" in schemas ? { blocks: schemas } : schemas
  type Path = (string | number)[]
  function inline(node: Inline, path: Path) {
    if (node.type === "annotation") {
      const schema = registry.annotations?.get(node.name)
      if (schema) visit(node, schema, path)
    }
    if ("children" in node)
      node.children.forEach((child, i) => inline(child, [...path, "children", i]))
  }
  function block(node: ContentBlock, path: Path) {
    if (
      !registry.annotations?.size &&
      node.type !== "custom" &&
      node.type !== "slot" &&
      node.type !== "include"
    )
      return
    switch (node.type) {
      case "custom": {
        const schema = registry.blocks?.get(node.name)
        if (schema) visit(node, schema, path)
        node.children?.forEach((child, i) => block(child, [...path, "children", i]))
        break
      }
      case "paragraph":
      case "heading":
        node.children.forEach((child, i) => inline(child, [...path, "children", i]))
        break
      case "table":
        node.rows.forEach((row, r) =>
          row.forEach((cell, c) =>
            cell.forEach((child, i) => inline(child, [...path, "rows", r, c, i])),
          ),
        )
        break
      case "blockquote":
        node.blocks.forEach((child, i) => block(child, [...path, "blocks", i]))
        break
      case "list":
        node.items.forEach((item, j) =>
          item.blocks.forEach((child, i) => block(child, [...path, "items", j, "blocks", i])),
        )
        break
      case "slot":
        node.fallback.forEach((child, i) => block(child, [...path, "fallback", i]))
        break
      case "include":
        for (const [slot, children] of Object.entries(node.overrides ?? {}))
          children.forEach((child, i) => block(child, [...path, "overrides", slot, i]))
    }
  }
  content.blocks.forEach((node, i) => block(node, [i]))
}

/** Upgrade registered blocks and inline annotations on a copy of their owning tree. */
export function upgradeContentBlocks(
  content: ContentTree,
  schemas: ContentExtensionSchemas,
): ContentTree {
  const candidate = structuredClone(content)
  visitContentExtensions(candidate, schemas, (node, schema) => {
    node.attrs = extensionAttributes(node, schema)
    node.version = schema.version
  })
  return candidate
}

function matchesParameter(type: DocumentProp["type"], nullable: boolean, value: unknown) {
  if (value === null) return nullable || type === "null"
  if (type === "array") return Array.isArray(value) && isComputeArguments(value)
  if (type === "object") return record(value) && isComputeArguments(value)
  return typeof value === type && (type !== "number" || Number.isFinite(value))
}
function parameterSpec(value: unknown): value is DocumentProp {
  return (
    record(value) &&
    (value.type === "string" ||
      value.type === "number" ||
      value.type === "boolean" ||
      value.type === "null" ||
      value.type === "array" ||
      value.type === "object") &&
    (value.required === undefined || typeof value.required === "boolean") &&
    (value.nullable === undefined || typeof value.nullable === "boolean") &&
    (!Object.hasOwn(value, "default") ||
      matchesParameter(value.type, value.nullable === true, value.default))
  )
}
export function isDocumentProps(value: unknown): value is Record<string, DocumentProp> {
  return (
    record(value) &&
    Object.entries(value).every(
      ([name, spec]) => /^[A-Za-z_$][\w$-]*$/.test(name) && parameterSpec(spec),
    )
  )
}
export function documentPropsJsonSchema(specs: Readonly<Record<string, DocumentProp>>) {
  return {
    type: "object" as const,
    additionalProperties: false,
    required: Object.entries(specs)
      .filter(([, spec]) => spec.required !== false && !Object.hasOwn(spec, "default"))
      .map(([name]) => name),
    properties: Object.fromEntries(
      Object.entries(specs).map(([name, spec]) => [
        name,
        {
          type: spec.nullable && spec.type !== "null" ? [spec.type, "null"] : spec.type,
          ...(Object.hasOwn(spec, "default") && { default: spec.default }),
        },
      ]),
    ),
  }
}
function copyProp(value: JsonValue): JsonValue {
  if (Array.isArray(value)) {
    const items = value.map(copyProp)
    Object.freeze(items)
    return items
  }
  return value && typeof value === "object"
    ? Object.freeze(
        Object.fromEntries(Object.entries(value).map(([key, item]) => [key, copyProp(item)])),
      )
    : value
}
export function bindArguments(
  id: string,
  specs: Record<string, DocumentProp> = {},
  args: Arguments = {},
  location: { source?: string; line?: number; field?: string } = {},
): Arguments {
  const result: Record<string, JsonValue> = Object.create(null)
  for (const name of Object.keys(args))
    if (!Object.hasOwn(specs, name))
      throw new DocsError("DOCS_CONTENT_ARGUMENT", `Unknown prop ${name} in ${id}.`, location)
  for (const [name, spec] of Object.entries(specs)) {
    const value = Object.hasOwn(args, name) ? args[name] : spec.default
    if (value === undefined && !Object.hasOwn(args, name) && spec.required === false) continue
    if (value === undefined || !matchesParameter(spec.type, spec.nullable === true, value))
      throw new DocsError(
        "DOCS_CONTENT_ARGUMENT",
        value === undefined
          ? `Missing required prop ${name} in ${id}.`
          : `Expected ${spec.type} for prop ${name} in ${id}.`,
        location,
      )
    result[name] = copyProp(value)
  }
  return Object.freeze(result)
}

/** Validate data decoded from JSON before using it as document or fragment content. */
export function isContentTree(value: unknown): value is ContentTree {
  if (!record(value) || value.schemaVersion !== 1 || !Array.isArray(value.blocks)) return false
  if (value.parameters !== undefined && !isDocumentProps(value.parameters)) return false
  const ids = new Set<string>()
  return (
    validBlocks(value.blocks, true) &&
    value.blocks.every((block) => {
      if (block.blockId === undefined) return true
      if (typeof block.blockId !== "string" || !block.blockId.trim() || ids.has(block.blockId))
        return false
      ids.add(block.blockId)
      return true
    })
  )
}

function validList(block: Record<string, unknown>): boolean {
  return (
    typeof block.ordered === "boolean" &&
    (block.spread === undefined || typeof block.spread === "boolean") &&
    (block.start === undefined ||
      (block.ordered &&
        typeof block.start === "number" &&
        Number.isInteger(block.start) &&
        block.start >= 0 &&
        block.start <= 999999999)) &&
    Array.isArray(block.items) &&
    block.items.length > 0 &&
    block.items.every(
      (item) =>
        record(item) &&
        (item.checked === undefined || typeof item.checked === "boolean") &&
        (item.spread === undefined || typeof item.spread === "boolean") &&
        validStructuredBlocks(item.blocks),
    )
  )
}

function validStructuredBlocks(blocks: unknown): boolean {
  return (
    Array.isArray(blocks) &&
    blocks.every(
      (child) =>
        record(child) &&
        typeof child.type === "string" &&
        ["paragraph", "heading", "codeBlock", "list", "table", "blockquote"].includes(child.type),
    ) &&
    validBlocks(blocks, false)
  )
}

function projectionLoss(value: unknown): value is ProjectionLoss {
  return (
    record(value) &&
    (value.target === "web" || value.target === "markdown") &&
    (value.severity === "warning" || value.severity === "info") &&
    [
      "raw-html",
      "interactive-example",
      "mdx-component",
      "custom-block",
      "custom-mark",
      "media-player",
      "native-view",
    ].some((kind) => kind === value.kind) &&
    typeof value.source === "string" &&
    typeof value.message === "string" &&
    (value.line === undefined ||
      (typeof value.line === "number" && Number.isSafeInteger(value.line) && value.line >= 1))
  )
}

function validBlocks(value: unknown, allowSlots: boolean): boolean {
  return (
    Array.isArray(value) &&
    value.every((block: unknown) => {
      if (!record(block) || (!allowSlots && block.blockId !== undefined)) return false
      if (
        block.losses !== undefined &&
        (["slot", "reference", "include", "custom"].some((type) => type === block.type) ||
          !Array.isArray(block.losses) ||
          !block.losses.every(projectionLoss))
      )
        return false
      switch (block.type) {
        case "value":
          return isValueReference(block.ref)
        case "reference":
          return (
            typeof block.target === "string" &&
            isEntityId(block.target) &&
            (block.select === undefined
              ? typeof block.label === "string" && !!block.label.trim()
              : block.label === undefined &&
                typeof block.select === "string" &&
                /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/.test(block.select)) &&
            (block.factRevision === undefined || typeof block.factRevision === "string")
          )
        case "include":
          return (
            typeof block.target === "string" &&
            block.target.startsWith("fragment:") &&
            (block.factRevision === undefined || typeof block.factRevision === "string") &&
            (block.arguments === undefined ||
              (record(block.arguments) && isComputeArguments(block.arguments))) &&
            (block.overrides === undefined ||
              (record(block.overrides) &&
                Object.values(block.overrides).every((children) => validBlocks(children, false))))
          )
        case "slot":
          return (
            allowSlots &&
            typeof block.name === "string" &&
            !!block.name &&
            validBlocks(block.fallback, false)
          )
        case "custom":
          return (
            typeof block.name === "string" &&
            isJsonValue(block.attrs) &&
            (block.children === undefined || validBlocks(block.children, false)) &&
            (block.fallbackText === undefined ||
              (typeof block.fallbackText === "string" && !!block.fallbackText.trim())) &&
            (block.version === undefined || validVersion(block.version))
          )
        case "blockquote":
          return validStructuredBlocks(block.blocks)
        case "list":
          return validList(block)
        case "table": {
          const { align, rows, rowOutlines } = block
          return (
            Array.isArray(align) &&
            align.length > 0 &&
            align.every((value) => [null, "left", "center", "right"].includes(value)) &&
            Array.isArray(rows) &&
            rows.length > 0 &&
            (rowOutlines === undefined ||
              (Array.isArray(rowOutlines) &&
                rowOutlines.length === rows.length &&
                rowOutlines.every((item) => item === null || record(item)))) &&
            rows.every(
              (row) =>
                Array.isArray(row) &&
                row.length === align.length &&
                row.every((cell) => Array.isArray(cell) && cell.every(inline)),
            )
          )
        }
        case "codeBlock":
          return (
            typeof block.value === "string" &&
            (block.language === undefined ||
              (typeof block.language === "string" && /^\S+$/u.test(block.language))) &&
            (block.meta === undefined ||
              (!!block.language &&
                typeof block.meta === "string" &&
                !!block.meta.trim() &&
                !/[\r\n]/.test(block.meta)))
          )
        case "media":
          return isMediaBlock(block)
        case "markdown":
          return typeof block.value === "string"
        case "heading":
          if (
            block.outline !== undefined &&
            (!record(block.outline) ||
              typeof block.outline.kind !== "string" ||
              !block.outline.kind.trim() ||
              (block.outline.parent !== undefined &&
                (typeof block.outline.parent !== "string" || !block.outline.parent)) ||
              (block.outline.text !== undefined && typeof block.outline.text !== "string") ||
              (block.outline.reference !== undefined &&
                typeof block.outline.reference !== "string"))
          )
            return false
        case "paragraph":
          return (
            (block.type === "paragraph" ||
              (typeof block.depth === "number" && [1, 2, 3, 4, 5, 6].includes(block.depth))) &&
            Array.isArray(block.children) &&
            block.children.every(inline)
          )
        default:
          return false
      }
    })
  )
}
