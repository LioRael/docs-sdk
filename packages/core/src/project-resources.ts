import type { SourceCollection, SourceCollectionDefinition } from "./authoring.js"
import type { SourceInstance } from "./source.js"
import type { QueryDefinition } from "@docs-sdk-dev/reader/collection"
import type { PageInput } from "./template.js"
import type { Context, LocalizedText } from "@docs-sdk-dev/reader"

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

/** A query can reference a collection whose origin will be supplied by project discovery. */
export type SourceViewDefinition = Omit<SourceView, "id" | "from"> & {
  id?: string
  from: SourceInstance<any> | SourceCollectionDefinition<any>
}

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

/** Select and order published documents without creating a producer collection. */
export function defineDocumentCollection<const C extends DocumentCollection>(definition: C): C {
  return definition
}

/** Place a query over published documents. Document composition belongs in an authored document. */
export function defineDocumentView<const V extends DocumentViewDefinition>(definition: V): V {
  return definition
}

export type ProjectViewDefinition = SourceViewDefinition | DocumentViewDefinition

export type ProjectView = SourceView | DocumentViewDefinition
