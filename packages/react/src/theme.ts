export { appearanceScript } from "@docs-sdk-dev/web/appearance"
import {
  completeDocsRegions,
  composeNativeTheme,
  composeThemes as composeNativeThemes,
  docsChrome,
  docsLayoutMode,
  docsPageRegions,
  resolveDocsLayout,
  type DocsLayoutProps as LayoutProps,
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
export type DocsRegions = Regions<ReactNode>
export type ThemeRegionProps = RegionProps<ReactNode>
export type ReactDocsTheme = NativeDocsTheme<ReactNode>

export const defineRenderers = (
  renderers: ContentRenderers<ReactNode>,
): ContentRenderers<ReactNode> => renderers
export const defineThemeProfile = (
  profile: RendererProfile<ReactNode>,
): RendererProfile<ReactNode> => profile

/** Compose theme plugins in order: renderers merge and later plugins wrap earlier ones' regions. */
export const composeThemes = (...themes: readonly ReactDocsTheme[]): ReactDocsTheme =>
  composeNativeThemes<ReactNode>(...themes)

export function defineTheme({
  extends: parent,
  ...overrides
}: ReactDocsTheme & { extends?: ReactDocsTheme }): ReactDocsTheme {
  return composeNativeTheme<ReactNode>(parent, overrides)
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
  Layout: (props) => pageLayout(props),
  FullLayout: (props) => pageLayout(props, true),
})

export function DocsLayout({
  theme,
  surface = "embedded",
  regions,
  ...props
}: Omit<DocsLayoutProps, "regions"> & {
  theme?: ReactDocsTheme
  surface?: "page" | "embedded"
  regions: Pick<DocsRegions, "article"> & Partial<DocsRegions>
}): ReactNode {
  const Layout = resolveDocsLayout(theme, surface)
  return Layout
    ? createElement(Layout, { ...props, regions: completeDocsRegions(regions) })
    : regions.article()
}
