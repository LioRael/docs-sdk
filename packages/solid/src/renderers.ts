import type { Artifact, Document, RenderElement, RenderKind, Section } from "@docs-sdk-dev/core"
import type { JSX } from "@solidjs/web"

export interface ContentRenderContext {
  readonly document: Pick<Document, "identity" | "title" | "route" | "meta" | "template" | "references">
  readonly section: Pick<Section, "id" | "title">
  readonly source: Artifact["provenance"][number] | undefined
  readonly locale: string
  readonly surface: "page" | "embedded" | "print"
  readonly profile?: string
  /** Published or composed view identity supplied by the embedding host. */
  readonly view?: string
}

export interface ContentRendererProps {
  readonly node: RenderElement
  readonly context: ContentRenderContext
  readonly children: JSX.Element
  renderDefault(): JSX.Element
  /** Render a trusted replacement for the visible preview while retaining the client mount and its original child slot. */
  renderIslandFallback?(render: (portable: JSX.Element) => JSX.Element): JSX.Element
}
export type ContentRenderer = (props: ContentRendererProps) => JSX.Element
type Variant<Kind> = Kind extends "heading" ? 1 | 2 | 3 | 4 | 5 | 6
  : Kind extends "link" ? "internal" | "external" | "anchor" : string

type Entry<Kind> = ContentRenderer | null | {
  default?: ContentRenderer | null
  variants?: Partial<Record<Variant<Kind>, ContentRenderer | null>>
}
export type ContentRenderers = { [K in RenderKind]?: Entry<K> }
export type RendererProfile = { renderers: ContentRenderers }

export const defineRenderers = (renderers: ContentRenderers) => renderers
export const defineThemeProfile = (profile: RendererProfile) => profile

type ResolvedEntry = { default?: ContentRenderer | null; variants?: Record<string, ContentRenderer | null | undefined> }
function options(value: Entry<string> | undefined): ResolvedEntry {
  return typeof value === "function" || value === null ? { default: value } : value ?? {}
}

export function mergeRenderers(base: ContentRenderers = {}, next: ContentRenderers = {}): ContentRenderers {
  const result: Partial<Record<RenderKind, Entry<string>>> = { ...base }
  for (const [kind, value] of Object.entries(next) as [RenderKind, Entry<string>][]) {
    if (typeof value !== "object" || value === null) result[kind] = value
    else {
      const previous = options(base[kind])
      result[kind] = { ...previous, ...value, variants: { ...previous.variants, ...value.variants } }
    }
  }
  return result
}

export function rendererFor(renderers: ContentRenderers, node: RenderElement) {
  const entry = node.kind && Object.hasOwn(renderers, node.kind) ? renderers[node.kind] : undefined
  if (!entry || typeof entry === "function") return entry
  const variants: ResolvedEntry["variants"] = entry.variants
  if (node.variant && variants && Object.hasOwn(variants, node.variant)) return variants[node.variant]
  return entry.default
}
