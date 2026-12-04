import type { Labels } from "./labels-runtime.js"
import type { Artifact, Document, RenderElement, RenderKind, Section } from "@docs-sdk-dev/core"

export const anchorContractAttribute = "data-docs-anchor-contract"
export const nativeViewAnchorContractAttribute = "data-docs-native-contract"
export const nativeBodyAttribute = "data-docs-native-body"

export type NativePageDocument = Pick<Document, "identity" | "route" | "title" | "description">

export function nativePageDocument({
  identity,
  route,
  title,
  description,
}: NativePageDocument): NativePageDocument {
  return { identity, route, title, description }
}

export function nativeViewAnchorContract(document: Document) {
  if (!document.nativeView?.semantic) return undefined
  return JSON.stringify({
    source: document.route,
    headings: document.sections.flatMap((section) =>
      section.artifacts.flatMap(
        (artifact) => artifact.headings?.map((heading) => heading.id) ?? [],
      ),
    ),
    anchors: document.sections.flatMap((section) =>
      section.artifacts.flatMap((artifact) => artifact.anchors ?? []),
    ),
  })
}

export function artifactAnchors(artifact: Pick<Artifact, "headings" | "anchors">) {
  return [...(artifact.headings?.map((heading) => heading.id) ?? []), ...(artifact.anchors ?? [])]
}

export interface ContentRenderContext {
  readonly document: Pick<
    Document,
    "identity" | "title" | "route" | "meta" | "template" | "references"
  >
  readonly section: Pick<Section, "id" | "title">
  readonly source: Artifact["provenance"][number] | undefined
  readonly locale: string
  readonly labels?: Labels
  readonly surface: "page" | "embedded" | "print"
  readonly profile?: string
  /** Published or composed view identity supplied by the embedding host. */
  readonly view?: string
}

export interface ContentRendererProps<Node> {
  readonly node: RenderElement
  readonly context: ContentRenderContext
  readonly children: Node
  renderDefault(): Node
  /** Render a trusted replacement for the visible preview while retaining the client mount and its original child slot. */
  renderIslandFallback?(render: (portable: Node) => Node): Node
}
export type ContentRenderer<Node> = (props: ContentRendererProps<Node>) => Node
type Variant<Kind> = Kind extends "heading"
  ? 1 | 2 | 3 | 4 | 5 | 6
  : Kind extends "link"
    ? "internal" | "external" | "anchor"
    : string

type Entry<Kind, Node> =
  | ContentRenderer<Node>
  | null
  | {
      default?: ContentRenderer<Node> | null
      variants?: Partial<Record<Variant<Kind>, ContentRenderer<Node> | null>>
    }
export type ContentRenderers<Node> = { [K in RenderKind]?: Entry<K, Node> }
export type RendererProfile<Node> = { renderers: ContentRenderers<Node> }

type ResolvedEntry<Node> = {
  default?: ContentRenderer<Node> | null
  variants?: Record<string, ContentRenderer<Node> | null | undefined>
}
function options<Node>(value: Entry<string, Node> | undefined): ResolvedEntry<Node> {
  return typeof value === "function" || value === null ? { default: value } : (value ?? {})
}

export function mergeRenderers<Node>(
  base: ContentRenderers<Node> = {},
  next: ContentRenderers<Node> = {},
): ContentRenderers<Node> {
  const result: Partial<Record<RenderKind, Entry<string, Node>>> = { ...base }
  for (const [kind, value] of Object.entries(next) as [RenderKind, Entry<string, Node>][]) {
    if (typeof value !== "object" || value === null) result[kind] = value
    else {
      const previous = options(base[kind])
      result[kind] = {
        ...previous,
        ...value,
        variants: { ...previous.variants, ...value.variants },
      }
    }
  }
  return result
}

export function rendererFor<Node>(renderers: ContentRenderers<Node>, node: RenderElement) {
  const entry = node.kind && Object.hasOwn(renderers, node.kind) ? renderers[node.kind] : undefined
  if (!entry || typeof entry === "function") return entry
  const variants: ResolvedEntry<Node>["variants"] = entry.variants
  if (node.variant && variants && Object.hasOwn(variants, node.variant))
    return variants[node.variant]
  return entry.default
}

export interface ThemeContent<Node> {
  renderers?: ContentRenderers<Node>
  profiles?: Record<string, RendererProfile<Node>>
}

export function documentRendererProfile(document: Pick<Document, "presentation" | "template">) {
  if (document.presentation?.rendererProfile) return document.presentation.rendererProfile
  return document.template ? "reference" : "page"
}

export function themeRenderers<Node>(theme: ThemeContent<Node>, profile?: string) {
  return profile && theme.profiles && Object.hasOwn(theme.profiles, profile)
    ? mergeRenderers(theme.renderers, theme.profiles[profile]!.renderers)
    : theme.renderers
}

export function composeTheme<Node, Theme extends ThemeContent<Node>>(
  parent: Theme | undefined,
  overrides: Theme,
): Theme {
  const profiles = { ...parent?.profiles }
  for (const [name, profile] of Object.entries(overrides.profiles ?? {}))
    profiles[name] = {
      renderers: mergeRenderers(parent?.profiles?.[name]?.renderers, profile.renderers),
    }
  return {
    ...parent,
    ...overrides,
    ...(parent?.renderers || overrides.renderers
      ? { renderers: mergeRenderers(parent?.renderers, overrides.renderers) }
      : {}),
    ...(Object.keys(profiles).length ? { profiles } : {}),
  }
}

export function referenceFragment(
  artifact: Pick<Artifact, "derivedFrom">,
  context: ContentRenderContext,
): RenderElement | undefined {
  const template = context.document.template?.id
  const kind =
    template === "api-reference"
      ? "apiReference"
      : template === "component-reference"
        ? "componentReference"
        : undefined
  return (
    kind && {
      kind,
      tag: "#fragment",
      variant: context.section.id,
      derivedFrom: artifact.derivedFrom,
    }
  )
}
