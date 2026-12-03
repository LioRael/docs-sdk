import type { AccessRule } from "./access.js"
import type { SourceCollection, SourceInstance } from "./authoring.js"
import type { Content } from "./model.js"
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
  route?: string
  dimensions?: Record<string, string>
  content: readonly Content[]
  view?: ViewModule
}

export type ProjectView = SourceView | ComposedView | PageView
