import { DocsError, isPublicationPath, isSoftwarePackageName } from "@docs-sdk-dev/reader"
import type { Fragment, ExampleControls } from "./model.js"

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
  return "example:" + JSON.stringify([example.framework ?? "solid", example.source, example.export ?? "default"])
}

/** A versioned example remains ordinary template content with a portable first paint. */
export function defineExample(definition: {
  id: string; source: string | ModuleSource; markdown: string
  execution?: { framework: "solid" | "react" | "vue" | "svelte" }; controls?: ExampleControls; context?: Record<string, string>
}): Fragment & { example: NonNullable<Fragment["example"]> } {
  if (!definition.id?.trim() || !definition.markdown?.trim()) throw new DocsError("DOCS_EXAMPLE_INVALID", "Expected an example identity and portable Markdown.")
  const { id, markdown, context, controls } = definition
  const module = typeof definition.source === "string" ? source.module(definition.source, { export: "default" }) : definition.source
  const framework = definition.execution?.framework
  if (framework && framework !== "solid" && controls) throw new DocsError("DOCS_EXAMPLE_INVALID", "Automatic playground controls currently require a Solid component.")
  return { markdown, source: module.path, example: { id, ...(framework && framework !== "solid" && { framework }), source: module.path, export: module.export, ...(context && { context }), ...(controls && { controls }) } }
}
