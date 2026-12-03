import { contentScope, mergeContentScope } from "./source-reference.js"
import { valueToken, type ValueReference } from "./values.js"
import { boundTabs } from "./bound-tabs.js"
import { dynamicContent } from "./context.js"
import { DocsError } from "./model.js"
import { validateData, type DataSchema, type InputOf, type OutputOf } from "./extension-schema.js"
import {
  isLiteralProjection,
  isJsonValue,
  type AttributeSchema,
  type ContentBlock,
  type CustomBlock,
  type Inline,
  type InlineAnnotation,
  type InstanceBlock,
  type JsonValue,
  type LiteralBlock,
  type ParagraphBlock,
} from "./content-schema.js"
import type { AnnotationProjection, BlockProjection } from "@docs-sdk-dev/reader/composition"
import { accessRules, type AccessRule } from "./access.js"

type InlineInput = string | Inline | readonly (string | Inline)[]
const inlines = (value: InlineInput): Inline[] =>
  (Array.isArray(value) ? value : [value]).map((item) =>
    typeof item === "string" ? { type: "text", value: item } : item,
  )
function valueBlock(
  ref: import("./values.js").ValueReference,
): import("./content-schema.js").ValueBlock
function valueBlock(target: string, select: string, factRevision?: string): InstanceBlock
function valueBlock(
  ref: string | import("./values.js").ValueReference,
  select?: string,
  factRevision?: string,
): InstanceBlock {
  return typeof ref === "string"
    ? { type: "reference", target: ref, select: select!, ...(factRevision && { factRevision }) }
    : { type: "value", ref }
}
const builtins = {
  example: (
    id: string,
    scope?: { context: Record<string, string>; locked?: readonly string[] },
  ): import("./model.js").Content => ({
    markdown: id,
    exampleRef: id,
    ...(scope && { contextScope: contentScope(scope.context, scope.locked) }),
  }),
  scope: (scope: {
    context: Record<string, string>
    locked?: readonly string[]
    children: readonly import("./model.js").Content[]
  }): import("./model.js").Content[] => {
    const parent = contentScope(scope.context, scope.locked)
    return scope.children.map((child) => ({
      ...child,
      contextScope: child.contextScope ? mergeContentScope(parent, child.contextScope) : parent,
    }))
  },
  dynamic: dynamicContent,
  tabs: boundTabs,
  group: (blocks: readonly ContentBlock[]) => ({ schemaVersion: 1 as const, blocks: [...blocks] }),
  restrict<Block extends ContentBlock>(
    block: Block,
    access: AccessRule,
  ): Block & { access: AccessRule } {
    if (block.access !== undefined)
      throw new DocsError(
        "DOCS_ACCESS_INVALID",
        "Combine existing and additional block policies with all or any.",
      )
    accessRules(access)
    return { ...block, access }
  },
  text: (value: string): Inline => ({ type: "text", value }),
  inlineCode: (value: string): Inline => ({ type: "code", value }),
  markdown: (value: string): LiteralBlock => ({ type: "markdown", value }),
  paragraph: (value: InlineInput): ParagraphBlock => ({
    type: "paragraph",
    children: inlines(value),
  }),
  heading: (value: InlineInput, depth: 1 | 2 | 3 | 4 | 5 | 6 = 2): LiteralBlock => ({
    type: "heading",
    depth,
    children: inlines(value),
  }),
  link: (url: string, value: InlineInput): Inline => ({
    type: "link",
    url,
    children: inlines(value),
  }),
  image: (url: string, alt: string): Inline => ({ type: "image", url, alt }),
  code: (value: string | ValueReference, language?: string): LiteralBlock => ({
    type: "codeBlock",
    value: typeof value === "string" ? value : valueToken(value),
    ...(typeof value !== "string" && { meta: "docs-values", language: language ?? "text" }),
    ...(language && { language }),
  }),
  reference: (target: string, label: string, factRevision?: string): InstanceBlock => ({
    type: "reference",
    target,
    label,
    ...(factRevision && { factRevision }),
  }),
  value: valueBlock,
  include: (target: string): InstanceBlock => ({ type: "include", target }),
  list(items: readonly InlineInput[], ordered = false): LiteralBlock {
    return {
      type: "list",
      ordered,
      items: items.map((value) => ({ blocks: [{ type: "paragraph", children: inlines(value) }] })),
    }
  },
  table({
    columns,
    rows,
  }: {
    columns: readonly InlineInput[]
    rows: readonly (readonly InlineInput[])[]
  }): LiteralBlock {
    if (!columns.length || rows.some((row) => row.length !== columns.length))
      throw new DocsError("DOCS_CONTENT_INVALID", "Table rows must match the declared columns.")
    return {
      type: "table",
      align: columns.map(() => null),
      rows: [columns, ...rows].map((row) => row.map(inlines)),
    }
  },
}

export interface TypeMetadata<Name extends string, S extends DataSchema> {
  id: string
  name: Name
  version: number
  schema: S
  migrations?: AttributeSchema["migrations"]
  allowsSource?: BlockProjection["allowsSource"]
  mdx?: string
}
export type BlockType<Name extends string, S extends DataSchema> = TypeMetadata<Name, S> & {
  kind: "block" | "container"
  outline?(data: OutputOf<S>): { title: string; reference?: string }
  fallback(data: OutputOf<S>): string
  project(data: OutputOf<S>, children: readonly LiteralBlock[]): readonly LiteralBlock[]
}
export type InlineType<Name extends string, S extends DataSchema> = TypeMetadata<Name, S> & {
  kind: "inline"
  project(data: OutputOf<S>): ReturnType<AnnotationProjection["project"]>
}
export type ContentType = BlockType<string, DataSchema> | InlineType<string, DataSchema>
export function defineContentType<
  const N extends string,
  S extends DataSchema,
  K extends "block" | "container",
>(type: BlockType<N, S> & { kind: K }): BlockType<N, S> & { kind: K }
export function defineContentType<const N extends string, S extends DataSchema>(
  type: InlineType<N, S>,
): InlineType<N, S>
export function defineContentType(type: ContentType) {
  return type
}

type Builder<T extends ContentType> =
  T extends InlineType<string, DataSchema>
    ? (input: InputOf<T["schema"]>, children: InlineInput) => InlineAnnotation
    : T extends { kind: "container" }
      ? (input: InputOf<T["schema"]>, children: readonly InstanceBlock[]) => CustomBlock
      : (input: InputOf<T["schema"]>) => CustomBlock
type Builders<T extends readonly ContentType[]> = { [D in T[number] as D["name"]]: Builder<D> }
export type ContentBuilders<T extends readonly ContentType[]> = typeof builtins &
  Builders<T> & {
    extend<const E extends readonly ContentType[]>(types: E): ContentBuilders<readonly [...T, ...E]>
  }

export function createContent<const T extends readonly ContentType[] = []>({
  extensions = [] as unknown as T,
}: { extensions?: T } = {}): ContentBuilders<T> {
  const builders: Record<string, unknown> = Object.assign(Object.create(null), builtins)
  const ids = new Set<string>()
  for (const type of extensions) {
    if (
      !/^[a-z][a-z0-9.-]*\/[a-z][a-z0-9.-]*$/.test(type.id) ||
      !Number.isSafeInteger(type.version) ||
      type.version < 1
    )
      throw new DocsError(
        "DOCS_EXTENSION_INVALID",
        `Expected a namespaced content ID and positive schema version for ${type.name}.`,
      )
    if (
      !/^[a-z][a-zA-Z0-9]*$/.test(type.name) ||
      type.name in builtins ||
      type.name === "extend" ||
      Object.hasOwn(builders, type.name) ||
      ids.has(type.id)
    )
      throw new DocsError(
        "DOCS_EXTENSION_CONFLICT",
        `Conflicting content builder ${type.name} or type ID ${type.id}.`,
      )
    if (
      !["block", "container", "inline"].includes(type.kind) ||
      typeof type.project !== "function" ||
      (type.kind !== "inline" && typeof type.fallback !== "function") ||
      type.schema?.["~standard"]?.version !== 1
    )
      throw new DocsError("DOCS_EXTENSION_INVALID", `Invalid projection or schema for ${type.id}.`)
    ids.add(type.id)
    builders[type.name] = (input: unknown, children?: InlineInput | readonly InstanceBlock[]) => {
      const validated = validateData(type.schema, input, type.id)
      if (!isJsonValue(input))
        throw new DocsError("DOCS_EXTENSION_SCHEMA", `Expected portable attributes for ${type.id}.`)
      const node = { name: type.id, version: type.version, attrs: structuredClone(input) }
      if (type.kind === "inline")
        return { ...node, type: "annotation", children: inlines(children as InlineInput) }
      const fallbackText = type.fallback(validated)
      if (!fallbackText?.trim())
        throw new DocsError("DOCS_CONTENT_BLOCK", `Expected a text alternative for ${type.id}.`)
      return {
        ...node,
        type: "custom",
        fallbackText,
        ...(type.kind === "container" && { children: [...(children as readonly InstanceBlock[])] }),
      }
    }
  }
  builders.extend = (extra: readonly ContentType[]) =>
    createContent({ extensions: [...extensions, ...extra] })
  return Object.freeze(builders) as ContentBuilders<T>
}

export const content = createContent()

/** Bind a contribution to its actual projected heading; the compiler assigns the final, deduplicated anchor. */
export function projectRegisteredBlock(
  type: BlockType<string, DataSchema>,
  data: JsonValue,
  children: readonly LiteralBlock[],
) {
  if (children.length && type.kind === "block")
    throw new DocsError("DOCS_CONTENT_INVALID", `${type.id} does not accept children.`)
  const blocks = type.project(data, children)
  if (!isLiteralProjection(blocks))
    throw new DocsError("DOCS_COMPONENT_PROJECTION", `Invalid portable projection from ${type.id}.`)
  const entry = type.outline?.(data)
  if (!entry) return blocks
  if (!entry.title?.trim())
    throw new DocsError("DOCS_OUTLINE_INVALID", `Expected an outline title from ${type.id}.`)
  const first = blocks.find((block) => block.type === "heading" && !children.includes(block))
  if (!first)
    throw new DocsError(
      "DOCS_OUTLINE_INVALID",
      `${type.id} must project its own visible heading for an outline contribution.`,
    )
  return blocks.map((block) =>
    block === first
      ? {
          ...block,
          outline: {
            kind: type.id,
            text: entry.title,
            ...(entry.reference && { reference: entry.reference }),
          },
        }
      : block,
  )
}

export function contentProjections(types: readonly ContentType[]) {
  const blocks = new Map<string, BlockProjection>()
  const annotations = new Map<string, AnnotationProjection>()
  for (const type of types) {
    const schema: AttributeSchema = {
      version: type.version,
      migrations: type.migrations,
      validate: isJsonValue,
      normalize: (attrs) => validateData(type.schema, attrs, type.id),
    }
    if (type.kind === "inline")
      annotations.set(type.id, {
        schema,
        renderer: type.id,
        allowsSource: type.allowsSource,
        project: (attrs) => type.project(attrs),
      })
    else
      blocks.set(type.id, {
        schema,
        renderer: type.id,
        allowsSource: type.allowsSource,
        project: (attrs, _read, _parameters, children = []) =>
          projectRegisteredBlock(type, attrs, children),
      })
  }
  return { blocks, annotations }
}
