import type { AccessRule } from "./access.js"
import type { SourceCollection, SourceCollectionDefinition } from "./authoring.js"
import type { SourceInstance } from "./source.js"
import type { Content } from "./model.js"
import type { QueryDefinition } from "@docs-sdk-dev/reader/collection"
import type { PageInput } from "./template.js"
import type { Context, DimensionDefinitions, LocalizedText } from "@docs-sdk-dev/reader"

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
export interface DocumentQueryRow {
  id: string
  scope: string
  route: string
  title: string
  description: string
  dimensions: Context
  group: string
  meta: NonNullable<import("./model.js").Document["meta"]>
}

export interface DocumentQuery {
  readonly kind: "documents"
  readonly scope: string
  readonly recursive?: boolean
  /** Omit documents that live directly under the scope. */
  readonly descendantsOnly?: boolean
  readonly groupLabels?: Readonly<Record<string, LocalizedText>>
  readonly references?: string
  /** Query documents produced by the named collection. */
  readonly collection?: string
}

export const query = {
  documents(options: Omit<DocumentQuery, "kind">): DocumentQuery {
    return { ...options, kind: "documents" }
  },
}

export type DocumentCollection = Pick<
  QueryDefinition<DocumentQueryRow, DocumentQuery>,
  "from" | "where" | "sortBy" | "groupBy"
> & { id?: string }

export type DocumentViewDefinition = Omit<
  QueryDefinition<DocumentQueryRow, DocumentQuery | DocumentCollection>,
  "id" | "route" | "link"
> & {
  id?: string
  route: string
  scope?: string
  description?: LocalizedText
  introduction?: LocalizedText
  table?: { heading: LocalizedText; code?: boolean }
  /** Override the visible label without overriding the document's canonical URL. */
  label?: (row: Readonly<DocumentQueryRow>) => string
}

export type ProjectViewDefinition =
  SourceViewDefinition | ComposedViewDefinition | DocumentViewDefinition
