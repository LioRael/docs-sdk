import { mergeRenderers, type ContentRenderers, type RendererProfile } from "./renderers.js"
export { defineRenderers, defineThemeProfile, type ContentRenderContext, type ContentRendererProps, type ContentRenderers } from "./renderers.js"
import { dynamic, type JSX } from "@solidjs/web"
import type { Document } from "@docs-sdk-dev/core"
import type { Navigation } from "@docs-sdk-dev/core/reader"

export interface ThemeRegionProps {
  document: Document
  navigation: Navigation
  locale: string
  siteTitle: string
  children: JSX.Element
}

export type DocsRegions = Record<"header" | "navigation" | "article" | "outline" | "footer" | "search" | "articleHeader" | "content" | "pagination", () => JSX.Element>

/** Both a compiled site and a manifest-only host can supply these values. */
export interface DocsLayoutProps {
  document: Pick<Document, "identity" | "title" | "description" | "route" | "meta" | "template">
  navigation: Navigation
  locale: string
  siteTitle: string
  regions: DocsRegions
}

type Layout = (props: DocsLayoutProps) => JSX.Element
type Region = (props: ThemeRegionProps) => JSX.Element

export type SolidDocsTheme = Partial<Record<"Header" | "Sidebar" | "Outline" | "Footer" | "ArticleHeader" | "Pagination", Region>> & {
  renderers?: ContentRenderers
  profiles?: Record<string, RendererProfile>
  Layout?: Layout
  EmbeddedLayout?: Layout
}

/** Extend only the layouts or region components that change. */
export function defineSolidTheme({ extends: parent, ...overrides }: SolidDocsTheme & { extends?: SolidDocsTheme }): SolidDocsTheme {
  const profiles = { ...parent?.profiles }
  for (const [name, profile] of Object.entries(overrides.profiles ?? {}))
    profiles[name] = { renderers: mergeRenderers(parent?.profiles?.[name]?.renderers, profile.renderers) }
  return { ...parent, ...overrides,
    ...(parent?.renderers || overrides.renderers ? { renderers: mergeRenderers(parent?.renderers, overrides.renderers) } : {}),
    ...(Object.keys(profiles).length ? { profiles } : {}) }
}

/** The first-party Site shell. Each host supplies its own region contents. */
export const uiSdkTheme = defineSolidTheme({
  Layout(props) {
    const Grid = dynamic(() => "div" as const)
    return [
      props.regions.header(),
      props.regions.search(),
      Grid({
        class: "layout",
        "data-docs-layout": "",
        get "data-layout"() { return props.document.meta?.layout === "home" ? "home" : undefined },
        get children() { return [props.regions.navigation(), props.regions.article(), props.regions.outline()] },
      }),
      props.regions.footer(),
    ]
  },
})

const empty = () => null
const articleOnly: Layout = props => props.regions.article()

/** Render public document metadata with host-owned routing, article content and controls. */
export function DocsLayout(props: Omit<DocsLayoutProps, "regions"> & {
  theme?: SolidDocsTheme
  surface?: "page" | "embedded"
  regions: Pick<DocsRegions, "article"> & Partial<DocsRegions>
}): JSX.Element {
  const Layout = dynamic(() => (props.surface !== "page" && props.theme?.EmbeddedLayout) || props.theme?.Layout || articleOnly)
  return Layout({
    get document() { return props.document },
    get navigation() { return props.navigation },
    get locale() { return props.locale },
    get siteTitle() { return props.siteTitle },
    get regions() { return { header: empty, navigation: empty, outline: empty, footer: empty, search: empty, articleHeader: empty, content: props.regions.article, pagination: empty, ...props.regions } },
  })
}

export type MountTheme = (root: ParentNode, signal: AbortSignal) => void

export { defineSolidTheme as defineTheme }

export function themeRenderers(theme: SolidDocsTheme, profile?: string) {
  return profile && theme.profiles && Object.hasOwn(theme.profiles, profile)
    ? mergeRenderers(theme.renderers, theme.profiles[profile]!.renderers) : theme.renderers
}
