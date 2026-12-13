export { appearanceScript } from "@docs-sdk-dev/web/appearance"
import {
  completeDocsRegions,
  composeThemeLayers,
  defaultDocsLayout,
  docsChrome,
  docsLayoutMode,
  docsPageRegions,
  resolveDocsLayout,
  resolveThemeRegion,
  type DocsArticleProps as ArticleProps,
  type DocsLayoutProps as LayoutProps,
  type DocsRegionProps as RegionOverrideProps,
  type DocsRegions as Regions,
  type NativeDocsTheme,
  type ThemeRegionProps as RegionProps,
} from "@docs-sdk-dev/web/theme"
import { createElement, Fragment, type ReactNode } from "react"
import type { ContentRenderers, RendererProfile } from "@docs-sdk-dev/web/renderers"
export { themeRenderers } from "@docs-sdk-dev/web/renderers"
export { defineTokens, resolveTheme } from "@docs-sdk-dev/core/theme"
export { staticRegion } from "@docs-sdk-dev/web/theme"

export { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
export type { ContentRendererProps, ContentRenderers } from "@docs-sdk-dev/web/renderers"

export type { ContentRenderContext } from "@docs-sdk-dev/web/renderers"
export type DocsLayoutProps = LayoutProps<ReactNode>
export type DocsArticleProps = ArticleProps<ReactNode>
export type DocsRegions = Regions<ReactNode>
export type ThemeRegionProps = RegionProps<ReactNode>
export type ReactDocsTheme = NativeDocsTheme<ReactNode>

export type DocsRegionProps = RegionOverrideProps<ReactNode>

/** A region inherits its children, can be replaced, or can be hidden with an explicit null. */
export function DocsRegion({ override, select, theme, ...region }: DocsRegionProps): ReactNode {
  const Component = resolveThemeRegion({ override, select, theme })
  if (Component === null) return null
  return Component ? createElement(Component, region) : region.children
}

/** Compose article slots and supplied regions inside a host-owned document container. */
export function DocsArticle({ theme, regions, ...region }: DocsArticleProps): ReactNode {
  return createElement(
    Fragment,
    null,
    DocsRegion({
      ...region,
      theme,
      select: { slot: "article.before" },
      children: regions.before?.(),
    }),
    regions.articleHeader?.(),
    DocsRegion({ ...region, theme, select: { slot: "article.actions" }, children: undefined }),
    regions.reading?.(),
    regions.content(),
    regions.pagination?.(),
    DocsRegion({
      ...region,
      theme,
      select: { slot: "article.after" },
      children: regions.after?.(),
    }),
  )
}

export const defineRenderers = (
  renderers: ContentRenderers<ReactNode>,
): ContentRenderers<ReactNode> => renderers
export const defineThemeProfile = (
  profile: RendererProfile<ReactNode>,
): RendererProfile<ReactNode> => profile

/** Compose theme plugins in order: renderers merge and later plugins wrap earlier ones' regions. */
export const composeThemes = (...themes: readonly ReactDocsTheme[]): ReactDocsTheme =>
  composeThemeLayers<ReactNode>(createElement, themes)

export function defineTheme({
  extends: parent,
  ...overrides
}: ReactDocsTheme & { extends?: ReactDocsTheme }): ReactDocsTheme {
  return parent ? composeThemes(parent, overrides) : overrides
}

function pageLayout({ document, regions }: DocsLayoutProps, full = false) {
  return createElement(
    Fragment,
    null,
    ...docsPageRegions.before.map((region) => regions[region]()),
    createElement(
      "div",
      {
        ...docsChrome.grid,
        "data-layout": docsLayoutMode(document.presentation?.layout === "home", full),
      },
      ...docsPageRegions.grid.map((region) => regions[region]()),
    ),
    ...docsPageRegions.after.map((region) => regions[region]()),
  )
}

export const uiSdkTheme = defineTheme({
  Layout: defaultDocsLayout((props: DocsLayoutProps) => pageLayout(props)),
  FullLayout: defaultDocsLayout((props: DocsLayoutProps) => pageLayout(props, true)),
})

export function DocsLayout({
  theme,
  surface = "embedded",
  full,
  regions,
  ...props
}: Omit<DocsLayoutProps, "regions"> & {
  theme?: ReactDocsTheme
  surface?: "page" | "embedded"
  full?: boolean
  regions: Pick<DocsRegions, "article"> & Partial<DocsRegions>
}): ReactNode {
  const Layout = resolveDocsLayout(theme, surface, full)
  return Layout
    ? createElement(Layout, { ...props, regions: completeDocsRegions(regions) })
    : regions.article()
}
