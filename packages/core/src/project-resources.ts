import type { AccessRule } from "./access.js"
import type { SourceCollection, SourceCollectionDefinition } from "./authoring.js"
import type { SourceInstance } from "./source.js"
import type { Content } from "./model.js"
import type { QueryDefinition } from "@docs-sdk-dev/reader/collection"
import type { PageInput } from "./template.js"
import type { DimensionDefinitions } from "@docs-sdk-dev/reader"

/** Shared configuration or credentials for trusted source adapters. */
export interface Connection {
  readonly kind: "connection"
  readonly id?: string
  readonly [option: string]: unknown
}

export function defineConnection<
  const C extends Readonly<Record<string, unknown>> & { id?: string },
>(connection: C): C & Connection {
  return { ...connection, kind: "connection" }
}

/** Producer-side placement of captured records or a named source collection. */
export type SourceView = QueryDefinition<any, SourceInstance<any> | SourceCollection<any>>

export type ViewModule = Omit<NonNullable<PageInput["nativeView"]>, "semantic">

export interface ComposedView {
  from?: never
  access?: AccessRule
  scope?: string
  dimensionDefinitions?: DimensionDefinitions
  id: string
  title?: string
  metadata?: import("./metadata.js").MetadataInput
  meta?: PageInput["meta"]
  showMetadata?: PageInput["showMetadata"]
  derivedFrom?: PageInput["derivedFrom"]
  route?: string
  dimensions?: Record<string, string>
  content: readonly Content[]
  view?: ViewModule
}

export type ProjectView = SourceView | ComposedView

/** A query can reference a collection whose origin will be supplied by project discovery. */
export type SourceViewDefinition = Omit<SourceView, "id" | "from"> & {
  id?: string
  from: SourceInstance<any> | SourceCollectionDefinition<any>
}

export type ComposedViewDefinition = Omit<ComposedView, "id"> & { id?: string }
export type ProjectViewDefinition = SourceViewDefinition | ComposedViewDefinition
