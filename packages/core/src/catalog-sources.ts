import type { SourceContext } from "./source.js"
import { defineSource } from "./source.js"
import { DocsError, isSoftwarePackageName } from "@docs-sdk-dev/reader"
import type { JsonValue } from "@docs-sdk-dev/reader/content-schema"
import type { SourceInstance } from "./source.js"
import { discoverProjectResources } from "./resource-discovery.js"
import { isPackageModuleSpecifier } from "./source-reference.js"

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const localPath = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[\w.-]+(?:\/[\w.-]+)*$/.test(value) &&
  value.split("/").every((part) => part !== "." && part !== "..")

const sourceTargets = {
  source: /^(?:site\/|content\/sources\/).+\.(?:[cm]?[jt]sx?|css)$/,
  component: /^(?:site\/|content\/components\/).+\.[jt]sx?$/,
  theme: /^site\/.+\.(?:[jt]sx?|css)$/,
  layout: /^site\/.+\.[jt]sx?$/,
  extension: /^content\/extensions\/.+\.[cm]?[jt]s$/,
  example: /^(?:examples\/|content\/examples\/).+\.(?:[jt]sx?|vue|svelte|css)$/,
  contract: /^content\/contracts\/.+\.[cm]?[jt]s$/,
  skill: /^skills\/.+\/SKILL\.md$/,
}
type SourceKind = keyof typeof sourceTargets
export interface RegistryEntry {
  kind?: SourceKind
  source: string
  target: string
  dependencies?: string[]
  /** Public package entry whose default export is an extension descriptor. */
  module?: string
}

/** The portable resource descriptor shared by source inspection and the CLI source installer. */
export function isRegistryEntry(value: unknown): value is RegistryEntry {
  if (
    !object(value) ||
    !localPath(value.source) ||
    !localPath(value.target) ||
    (value.kind !== undefined &&
      (typeof value.kind !== "string" || !Object.hasOwn(sourceTargets, value.kind)))
  )
    return false
  const kind = (value.kind ?? "source") as SourceKind
  const extensionTarget =
    kind === "extension" && discoverProjectResources([value.target])[0]?.kind === "extension"
  return (
    (sourceTargets[kind].test(value.target) || extensionTarget) &&
    (value.module === undefined ||
      (extensionTarget &&
        typeof value.module === "string" &&
        isPackageModuleSpecifier(value.module))) &&
    (value.dependencies === undefined ||
      (Array.isArray(value.dependencies) &&
        value.dependencies.every(
          (name) => typeof name === "string" && isSoftwarePackageName(name),
        )))
  )
}

const invalid = (source: string, message: string, field?: string): never => {
  throw new DocsError("DOCS_SOURCE_INVALID", message, { source, ...(field && { field }) })
}
type Options = { source: string }
type Named = { name: string }
function records<Data extends Named>(
  kind: string,
  options: Options,
  extract: (value: unknown, source: string) => Data[],
): SourceInstance<Data> {
  return defineSource({
    sourceId: kind,
    cache: { version: "1", inputs: "context" as const, options },
    load: async ({ scope, read }: SourceContext) => {
      const { text, revision, git } = await read(options.source)
      let value: unknown
      try {
        value = JSON.parse(text)
      } catch {
        return { records: invalid(options.source, "Expected valid JSON.") }
      }
      return {
        records: extract(value, options.source).map((data) => {
          // Preserve arbitrary property names, including case and punctuation, without slug collisions.
          const id =
            /^[a-z][a-z0-9-]*$/.test(data.name) && !data.name.startsWith("encoded-")
              ? data.name
              : "encoded-" +
                [...new TextEncoder().encode(data.name)]
                  .map((byte) => byte.toString(16).padStart(2, "0"))
                  .join("")
          const provenance = [
            { source: options.source, revision, symbol: data.name, ...(git && { git }) },
          ]
          return {
            id,
            title: data.name || "(empty key)",
            source: options.source,
            data,
            provenance,
            entities: [{ id: kind + ":" + scope + "/" + id, type: kind, data, provenance }],
          }
        }),
      }
    },
  })
}

export type RegistryItem =
  | { kind: "template"; definition: JsonValue; dependencies?: string[] }
  | ({ kind: SourceKind } & RegistryEntry)
export type RegistryFact = { name: string; package: string; version: string } & RegistryItem

/** Normalize the original template map and source descriptors into a single, collision-checked catalog. */
export function readRegistryCatalog(value: unknown, source: string) {
  if (
    !object(value) ||
    typeof value.name !== "string" ||
    !isSoftwarePackageName(value.name) ||
    typeof value.version !== "string" ||
    !value.version
  )
    return invalid(source, "Expected a named, versioned Docs SDK registry.")
  const entries = new Map<string, RegistryItem>()
  for (const key of ["docsSdkTemplates", "docsSdkRegistry"] as const) {
    const catalog = value[key]
    if (catalog === undefined) continue
    if (!object(catalog)) return invalid(source, "Expected a registry object.", key)
    for (const [name, item] of Object.entries(catalog)) {
      const field = key + "." + name
      if (!/^[a-z0-9][a-z0-9-]*$/.test(name) || entries.has(name))
        return invalid(source, "Invalid or conflicting registry name.", field)
      if (key === "docsSdkTemplates" || (object(item) && item.kind === "template")) {
        const definition =
          key === "docsSdkTemplates" ? item : (item as Record<string, unknown>).definition
        if (!object(definition)) return invalid(source, "Expected a template definition.", field)
        const dependencies =
          key === "docsSdkRegistry" && object(item) ? item.dependencies : undefined
        if (
          dependencies !== undefined &&
          (!Array.isArray(dependencies) ||
            !dependencies.every((dep) => typeof dep === "string" && isSoftwarePackageName(dep)))
        )
          return invalid(
            source,
            "Expected template dependency package names.",
            field + ".dependencies",
          )
        entries.set(name, {
          kind: "template",
          definition: definition as JsonValue,
          ...(dependencies && { dependencies }),
        })
      } else {
        if (!isRegistryEntry(item)) return invalid(source, "Invalid registry entry.", field)
        if (item.module && item.module !== value.name && !item.module.startsWith(value.name + "/"))
          return invalid(
            source,
            "An extension must activate a public entry of this package.",
            field + ".module",
          )
        entries.set(name, {
          kind: item.kind ?? "source",
          source: item.source,
          target: item.target,
          ...(item.dependencies && { dependencies: item.dependencies }),
          ...(item.module && { module: item.module }),
        })
      }
    }
  }
  if (value.docsSdkTemplates === undefined && value.docsSdkRegistry === undefined)
    return invalid(source, "Expected a Docs SDK registry catalog.")
  return { name: value.name, version: value.version, entries }
}

export function registry(options: Options): SourceInstance<RegistryFact> {
  return records("registry", options, (value, source) => {
    const catalog = readRegistryCatalog(value, source)
    return [...catalog.entries].map(([name, item]) => ({
      name,
      package: catalog.name,
      version: catalog.version,
      ...item,
    }))
  })
}

export interface ConfigurationFact {
  name: string
  required: boolean
  schema: JsonValue
}
/** Read declared options from a captured JSON Schema. Retain each complete property schema, including local references. */
export function configuration(options: Options): SourceInstance<ConfigurationFact> {
  return records("configuration", options, (value, source) => {
    if (!object(value) || !object(value.properties))
      return invalid(source, "Expected a JSON Schema properties object.", "properties")
    const required = value.required === undefined ? [] : value.required
    if (!Array.isArray(required) || required.some((key) => typeof key !== "string"))
      return invalid(source, "Expected required property names.", "required")
    return Object.entries(value.properties).map(([name, schema]) => {
      if (!object(schema) && typeof schema !== "boolean")
        return invalid(
          source,
          "Expected a property schema object or boolean.",
          "properties." + name,
        )
      return { name, required: required.includes(name), schema: schema as JsonValue }
    })
  })
}
