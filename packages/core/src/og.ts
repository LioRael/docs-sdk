import type { JsonValue } from "@docs-sdk-dev/reader/content-schema"

export interface OgCardInput {
  title: string
  description?: string
  category?: string
  siteName: string
  context: Readonly<Record<string, string>>
  /** Locale selected by the publication, when its semantic dimension uses a custom name. */
  locale?: string
}

export type OgNode =
  | { type: "container"; style?: OgStyle; children?: readonly OgNode[] }
  | { type: "text"; style?: OgStyle; text: string }
  | { type: "image"; style?: OgStyle; src: string }

type OgStyle = Readonly<Record<string, string | number>>

export interface OgRenderAsset {
  path: string
  bytes: Uint8Array
}

export interface OgRenderInput {
  document: OgCardInput
  props: Readonly<Record<string, JsonValue>>
  width: number
  height: number
  assets: readonly OgRenderAsset[]
  signal: AbortSignal
}

export interface OgTemplateDefinition {
  id: string
  revision?: string
  source?: string
  render(input: OgRenderInput): OgNode | Promise<OgNode>
}

export interface OgRendererDefinition {
  id: string
  revision?: string
  source?: string
  render(input: OgRenderInput & { node: OgNode }): Uint8Array | Promise<Uint8Array>
}

export const defineOgTemplate = (template: OgTemplateDefinition): OgTemplateDefinition => template
export const defineOgRenderer = (renderer: OgRendererDefinition): OgRendererDefinition => renderer
