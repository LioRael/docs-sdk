import { isJsonValue, type JsonValue } from "@docs-sdk-dev/reader/content-schema"
import { isDocumentCollection, isDocumentView } from "./document-views.js"
import { isSource } from "@docs-sdk-dev/core/sources"
import { type OutlineDefinition } from "@docs-sdk-dev/reader"
import { DocsError, type NavigationDefinition, type TemplateDefinition } from "@docs-sdk-dev/core"
import type {
  Connection,
  SourceCollectionDefinition,
  DocumentCollection,
  ProjectViewDefinition,
} from "@docs-sdk-dev/core/authoring"
import type { SourceInstance } from "@docs-sdk-dev/core/sources"
import type { PublishedContext } from "@docs-sdk-dev/core/context"
import type { Extension } from "@docs-sdk-dev/core/extensions"
import type { ComponentDefinition } from "@docs-sdk-dev/core"
import {
  metadataDefinition,
  type MetadataDefinition,
  type OgRendererDefinition,
  type OgTemplateDefinition,
} from "@docs-sdk-dev/core"
import { projectResourceFile } from "@docs-sdk-dev/core/resources"
import { isSourceView } from "./source-views.js"

export type ResourceCandidate = NonNullable<ReturnType<typeof projectResourceFile>>
export type Located<T> = { value: T; file: string; id?: string }

export async function loadProjectResources(
  candidates: readonly (ResourceCandidate | string)[],
  importFile: (path: string) => Promise<{ default: unknown }>,
) {
  const resources = {
    collections: [] as Located<SourceCollectionDefinition<any>>[],
    documentCollections: [] as Located<DocumentCollection>[],
    components: [] as Located<ComponentDefinition<any>>[],
    connections: [] as Located<Connection>[],
    contexts: [] as Located<PublishedContext>[],
    outlines: [] as Located<OutlineDefinition>[],
    extensions: [] as Located<Extension>[],
    navigation: [] as (Located<readonly NavigationDefinition[]> & { directory: boolean })[],
    metadata: [] as (Located<MetadataDefinition> & { directory: boolean })[],
    ogRenderers: [] as Located<OgRendererDefinition>[],
    ogTemplates: [] as Located<OgTemplateDefinition>[],
    sources: [] as Located<SourceInstance<any>>[],
    templates: [] as (Located<TemplateDefinition<any>> & { directory: boolean })[],
    values: [] as (Located<Readonly<Record<string, JsonValue>>> & { directory: boolean })[],
    views: [] as Located<ProjectViewDefinition>[],
  }
  for (const candidate of candidates) {
    const descriptor = typeof candidate === "string" ? projectResourceFile(candidate) : candidate
    if (!descriptor) continue
    const { kind, file, id } = descriptor
    const invalid = (expected: string) =>
      new DocsError(
        "DOCS_RESOURCE_INVALID",
        `Default-export ${expected} from this .${kind} file.`,
        { source: file },
      )
    let value: unknown
    try {
      value = (await importFile(file)).default
    } catch (error) {
      if (
        kind !== "extension" ||
        error instanceof DocsError ||
        (error instanceof Error && "docsModuleSource" in error)
      )
        throw error
      const missing =
        error instanceof Error && "code" in error && error.code === "ERR_MODULE_NOT_FOUND"
      throw new DocsError(
        "DOCS_EXTENSION_LOAD",
        missing
          ? "An activation import could not be resolved. Install the package and check its public export."
          : "The extension activation module failed to load. Check the module and its configuration.",
        { source: file },
      )
    }
    const object =
      value && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : undefined
    switch (kind) {
      case "value":
        if (!object || !isJsonValue(object)) throw invalid("an object containing JSON values")
        resources.values.push({ value: object, file, id, directory: "directory" in descriptor })
        break
      case "template":
        if (!object || !Array.isArray(object.sections))
          throw invalid("a template from defineTemplate()")
        resources.templates.push({
          value: object as unknown as TemplateDefinition<any>,
          file,
          id,
          directory: "directory" in descriptor,
        })
        break
      case "source":
        if (!isSource(value)) throw invalid("a configured Source")
        resources.sources.push({ value, file, id })
        break
      case "collection":
        if (isDocumentCollection(value)) {
          resources.documentCollections.push({ value, file, id })
          break
        }
        if (
          !object ||
          (!isSource(object.from) && !(Array.isArray(object.from) && object.from.every(isSource)))
        )
          throw invalid("a collection from defineCollection()")
        resources.collections.push({
          value: object as unknown as SourceCollectionDefinition<any>,
          file,
          id,
        })
        break
      case "view": {
        if (!isSourceView(value) && !isDocumentView(value))
          throw invalid("a source or document query")
        resources.views.push({ value, file, id })
        break
      }
      case "navigation":
        if (!Array.isArray(value)) throw invalid("a navigation tree from defineNavigation()")
        resources.navigation.push({ value, file, id, directory: "directory" in descriptor })
        break
      case "component":
        if (!object || typeof object.name !== "string")
          throw invalid("a component with an MDX name from defineComponent()")
        resources.components.push({ value: object as unknown as ComponentDefinition<any>, file })
        break
      case "context":
        if (!object || !Array.isArray(object.keys) || !object.grants)
          throw invalid("a project context from defineContext({ keys, grants })")
        resources.contexts.push({ value: object as unknown as PublishedContext, file })
        break
      case "connection":
        if (
          object?.kind !== "connection" ||
          (object.id !== undefined && typeof object.id !== "string")
        )
          throw invalid("a connection from defineConnection()")
        resources.connections.push({ value: object as Connection, file, id })
        break
      case "outline":
        if (!object) throw invalid("an outline view from defineOutline()")
        resources.outlines.push({ value: object as OutlineDefinition, file, id })
        break
      case "extension":
        if (!object || typeof object.id !== "string" || typeof object.version !== "string")
          throw invalid("an extension from defineExtension() or a configured extension factory")
        resources.extensions.push({ value: object as unknown as Extension, file })
        break
      case "metadata":
        resources.metadata.push({
          value: metadataDefinition(value, file),
          file,
          id,
          directory: "directory" in descriptor,
        })
        break
      case "og-template":
      case "og-renderer":
        if (
          !object ||
          typeof object.render !== "function" ||
          typeof object.id !== "string" ||
          !object.id.trim()
        )
          throw invalid(
            kind === "og-template"
              ? "an OG template from defineOgTemplate()"
              : "an OG renderer from defineOgRenderer()",
          )
        if (kind === "og-template")
          resources.ogTemplates.push({ value: object as unknown as OgTemplateDefinition, file })
        else resources.ogRenderers.push({ value: object as unknown as OgRendererDefinition, file })
        break
    }
  }
  return resources
}

/** Direct imports and discovered entries share object identity. Independent definitions need distinct IDs. */
export function indexResources<T>(
  kind: string,
  entries: readonly Located<T>[],
  key: (entry: Located<T>) => string | undefined,
  dedupe = true,
) {
  const ids = new Map<string, Located<T>>()
  const values = new Set<T>()
  for (const entry of entries) {
    if (dedupe && values.has(entry.value)) continue
    const id = key(entry)
    if (!id)
      throw new DocsError("DOCS_RESOURCE_INVALID", `Give this ${kind} a stable ID.`, {
        source: entry.file,
      })
    const prior = ids.get(id)
    if (prior)
      throw new DocsError(
        "DOCS_PROJECT_INVALID",
        `Duplicate ${kind} ${id}. Previous definition: ${prior.file}. Use distinct IDs or import the same definition.`,
        { source: entry.file },
      )
    ids.set(id, entry)
    values.add(entry.value)
  }
  return ids
}
