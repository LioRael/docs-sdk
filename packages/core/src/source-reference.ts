import { DocsError, isPublicationPath, isSoftwarePackageName } from "@docs-sdk-dev/reader"
import type { Fragment, ExampleControl, ExampleControls } from "./model.js"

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

/** A versioned example remains ordinary template content with a portable first paint. */
export function defineExample(definition: {
  id: string; source: string | ModuleSource; markdown: string
  propsSchema?: import("./schema.js").PortableSchema<any, any>; initialProps?: Record<string, string | number | boolean>
  execution?: { framework: "solid" | "react" | "vue" | "svelte" }; controls?: ExampleControls; context?: Record<string, string>
}): Fragment & { example: NonNullable<Fragment["example"]> } {
  if (!definition.id?.trim() || !definition.markdown?.trim()) throw new DocsError("DOCS_EXAMPLE_INVALID", "Expected an example identity and portable Markdown.")
  const { id, markdown, context } = definition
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
  return { markdown, source: module.path, example: { id, ...(framework && framework !== "solid" && { framework }), source: module.path, export: module.export, ...(context && { context }), ...(controls && { controls }) } }
}
