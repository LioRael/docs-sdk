import type { AccessRule } from "./access.js"
import type { SourceCollection, SourceCollectionDefinition, SourceInstance } from "./authoring.js"
import type { Content } from "./model.js"
import type { LocalizedText } from "./navigation.js"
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
export interface SourceView {
  dimensionDefinitions?: DimensionDefinitions
  id: string
  title?: LocalizedText
  from: SourceInstance<any> | SourceCollection<any>
  where?: Readonly<Record<string, string | number | boolean | null>>
  sortBy?: string
  groupBy?: string
  route?: string
  link?: (record: { id: string; value: any; variant: string }) => { href: string; title: string }
}

export type ViewModule = Omit<NonNullable<PageInput["nativeView"]>, "semantic">

/** Render an existing authored document with a trusted native module. */
export interface PageView {
  file: string
  view: ViewModule
}

export interface ComposedView {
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

export type ProjectView = SourceView | ComposedView | PageView

/** A query can reference a collection whose origin will be supplied by project discovery. */
export type SourceViewDefinition = Omit<SourceView, "id" | "from"> & {
  id?: string
  from: SourceInstance<any> | SourceCollectionDefinition<any>
}

export type ComposedViewDefinition = Omit<ComposedView, "id"> & { id?: string }
export type ProjectViewDefinition = SourceViewDefinition | ComposedViewDefinition | PageView
