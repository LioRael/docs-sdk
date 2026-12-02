import { DocsError, contextKey, resolveContext, isPublicationPath, isSoftwarePackageName } from "@docs-sdk-dev/reader"
import type { Fragment, ExampleControl, ExampleControls, ExampleVariant, ExampleVerification } from "./model.js"

export interface FileSource { kind: "file"; path: string }
export interface ModuleSource { kind: "module"; path: string; export: string }
export interface PackageSource { kind: "package"; package: string; version: string; export: string }
export type SourceReference = FileSource | ModuleSource | PackageSource

function localPath(value: string) {
  const path = value.replace(/^\.\//, "")
  if (!isPublicationPath(path) || /[?#]/.test(path)) throw new DocsError("DOCS_SOURCE_REFERENCE", "Expected a project-relative source path.", { source: value })
  return path
}
function exportName(name: string) {
  if (!name?.trim()) throw new DocsError("DOCS_SOURCE_REFERENCE", "Expected an exported name.")
  return name
}

export const source = {
  file(path: string): FileSource { return { kind: "file", path: localPath(path) } },
  module(path: string, options: { export: string }): ModuleSource {
    return { kind: "module", path: localPath(path), export: exportName(options.export) }
  },
  package(name: string, options: { version: string; export: string }): PackageSource {
    if (!isSoftwarePackageName(name) || !options.version?.trim())
      throw new DocsError("DOCS_SOURCE_REFERENCE", "Expected an installed package name and version.")
    return { kind: "package", package: name, version: options.version, export: exportName(options.export) }
  },
}

/** A loader key identifies the executable, independently of the example's document-local display identity. */
export function exampleModuleKey(example: NonNullable<Fragment["example"]>) {
  return "example:" + JSON.stringify([example.framework ?? "solid", example.source, example.export ?? "default", ...(example.controls && example.framework ? [example.controls.source, example.controls.export] : [])])
}

function verification(value: ExampleVerification | undefined, id: string): ExampleVerification | undefined {
  if (value === undefined) return
  const invalid = () => new DocsError("DOCS_EXAMPLE_INVALID", "Expected a verification object with boolean types, build or render fields.", { source: id, field: "verify" })
  if (!value || typeof value !== "object" || Array.isArray(value)) throw invalid()
  const prototype = Object.getPrototypeOf(value)
  if (prototype !== null && prototype !== Object.prototype) throw invalid()
  const result: { types?: boolean; build?: boolean; render?: boolean } = {}
  for (const key of Reflect.ownKeys(value)) {
    if (key !== "types" && key !== "build" && key !== "render") throw invalid()
    const property = Object.getOwnPropertyDescriptor(value, key)!
    if (!property.enumerable || typeof property.value !== "boolean") throw invalid()
    result[key] = property.value
  }
  return result
}

/** A versioned example remains ordinary template content with a portable first paint. */
export interface ExampleDefinition {
  verify?: ExampleVerification
  id: string; source: string | ModuleSource; markdown: string
  propsSchema?: import("./schema.js").PortableSchema<any, any>; initialProps?: Record<string, string | number | boolean>
  execution?: { framework: "solid" | "react" | "vue" | "svelte" }; controls?: ExampleControls; context?: Record<string, string>
}
export type DefinedExample = Fragment & { example: NonNullable<Fragment["example"]> }
export interface ExampleVariantDefinition extends Omit<ExampleDefinition, "id" | "context" | "markdown"> { when: Record<string,string>; markdown?: string }
export interface ExampleGroupDefinition { id: string; markdown: string; verify?: ExampleVerification; variants: readonly ExampleVariantDefinition[] }
export function defineExample(definition: ExampleDefinition | ExampleGroupDefinition): DefinedExample {
  if ("variants" in definition) return groupExamples(definition.id, definition.markdown, definition.variants.map(variant =>
    defineExample({...variant, id: definition.id, context: variant.when, markdown: variant.markdown ?? definition.markdown})), definition.verify)

  if (!definition.id?.trim() || !definition.markdown?.trim()) throw new DocsError("DOCS_EXAMPLE_INVALID", "Expected an example identity and portable Markdown.")
  const { id, markdown, context } = definition
  const verify = verification(definition.verify, id)
  const module = typeof definition.source === "string" ? source.module(definition.source, { export: "default" }) : definition.source
  const framework = definition.execution?.framework
  let controls = definition.controls
  if (definition.propsSchema) {
    const properties = definition.propsSchema.jsonSchema.properties
    if (!properties) throw new DocsError("DOCS_EXAMPLE_INVALID", "A playground props schema must describe an object.", {source: module.path})
    const edits = new Map(controls?.props.map(control => [control.name, control]))
    const props: ExampleControl[] = []
    for (const [name, schema] of Object.entries(properties)) {
      const override = edits.get(name)
      edits.delete(name)
      const options = schema.enum?.every(item => typeof item === "string") ? schema.enum as readonly string[] : undefined
      const kind = options?.length ? "select" : schema.type === "integer" ? "number" : schema.type
      if (override) props.push(override)
      else if (kind === "string" || kind === "boolean" || kind === "number" || kind === "select")
        props.push({name, kind, ...(options && { options }), ...(schema.description && {description: schema.description}),
          ...(definition.initialProps && Object.hasOwn(definition.initialProps, name) && {value: definition.initialProps[name]})})
    }
    if (edits.size) throw new DocsError("DOCS_EXAMPLE_INVALID", "Unknown playground control " + [...edits.keys()][0], {source: module.path})
    if (props.length) controls = { source: module.path, export: module.export, ...controls, props }
  }
  return { markdown, source: module.path, example: { id, ...(verify && { verify }), ...(framework && framework !== "solid" && { framework }), source: module.path, export: module.export, ...(context && { context }), ...(controls && { controls }) } }
}

export function groupExamples(id: string, markdown: string, assets: readonly DefinedExample[], verify?: ExampleVerification): DefinedExample {
  if (!id.trim() || !markdown.trim() || !assets.length) throw new DocsError("DOCS_EXAMPLE_INVALID", "Expected a named example with variants and a portable fallback.")
  const defaults = verification(verify, id)
  const variants = assets.flatMap(asset => {
    const inherited = verification(asset.example.verify, id)
    const members = asset.example.variants ?? [{ ...asset.example, markdown: asset.markdown, context: asset.example.context ?? {} }]
    return members.map(member => {
      const own = verification(member.verify, id)
      return defaults || inherited || own ? { ...member, verify: { ...defaults, ...inherited, ...own } } : member
    })
  }).sort((a,b) => contextKey(a.context).localeCompare(contextKey(b.context)))
  const contexts = new Set<string>()
  for (const variant of variants) {
    const key = contextKey(variant.context)
    if (contexts.has(key)) throw new DocsError("DOCS_EXAMPLE_INVALID", "Duplicate example variant " + id + " " + key, {source: variant.source})
    contexts.add(key)
  }
  return {markdown, example: {id, source: variants[0]!.source, variants, ...(defaults && { verify: defaults })}}
}

export function projectExample(asset: DefinedExample, context: Record<string,string>): DefinedExample {
  if (!asset.example.variants) return asset
  const effective = {...context, ...asset.example.contextScope?.values}
  const selected = resolveContext(asset.example.variants, effective)
  const projected = {...asset, example:{...asset.example,projectionContext:effective}}
  if (selected.status === "ambiguous") throw new DocsError("DOCS_EXAMPLE_AMBIGUOUS", "Ambiguous example " + asset.example.id + ": " + selected.candidates.map(contextKey).join(", "))
  return selected.status === "exact" ? {...projected, markdown: selected.value.markdown} : projected
}

export function webExampleVariants(variants?: readonly ExampleVariant[]) {
  return variants?.map(({verify: _verify, ...variant}) => ({...variant, ...(variant.framework && {island: exampleModuleKey(variant)})}))
}

export function contentScope(values: unknown, locked?: unknown): import("./model.js").ContentScope {
  if (!values || typeof values !== "object" || Array.isArray(values) || Object.entries(values).some(([k,v]) => !k || typeof v !== "string")
    || locked !== undefined && (!Array.isArray(locked) || locked.some(key => typeof key !== "string")))
    throw new DocsError("DOCS_CONTEXT_SCOPE", "A placement scope needs string-valued context and optional locked key names.")
  return {values: {...values} as Record<string,string>, ...(locked !== undefined && {locked: [...locked as string[]]})}
}
export function mergeContentScope(parent: import("./model.js").ContentScope | undefined, local: import("./model.js").ContentScope) {
  for (const id of parent?.locked ?? []) if (Object.hasOwn(local.values, id) && local.values[id] !== parent?.values[id])
    throw new DocsError("DOCS_CONTEXT_READ_ONLY", "Cannot override locked context key " + id, {field:id})
  return {values: {...parent?.values, ...local.values}, locked: [...new Set([...parent?.locked ?? [], ...local.locked ?? []])]}
}
