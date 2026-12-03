export { appearanceScript } from "@docs-sdk-dev/web/appearance"
import {
  docsChrome,
  docsLayoutMode,
  docsPageRegions,
  type DocsLayoutProps as LayoutProps,
  type DocsRegions as Regions,
  type NativeDocsTheme,
  type ThemeRegionProps as RegionProps,
} from "@docs-sdk-dev/web/theme"
import { createElement, Fragment, type ReactNode } from "react"
import {
  composeTheme,
  type ContentRenderers,
  type RendererProfile,
} from "@docs-sdk-dev/web/renderers"
export { themeRenderers } from "@docs-sdk-dev/web/renderers"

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

export function defineTheme({
  extends: parent,
  ...overrides
}: ReactDocsTheme & { extends?: ReactDocsTheme }): ReactDocsTheme {
  return composeTheme<ReactNode, ReactDocsTheme>(parent, overrides)
}

function pageLayout({ document, regions }: DocsLayoutProps, full = false) {
  return createElement(
    Fragment,
    null,
    ...docsPageRegions.before.map((region) => regions[region]()),
    createElement(
      "div",
      { ...docsChrome.grid, "data-layout": docsLayoutMode(document.meta?.layout === "home", full) },
      ...docsPageRegions.grid.map((region) => regions[region]()),
    ),
    ...docsPageRegions.after.map((region) => regions[region]()),
  )
}

export const uiSdkTheme = defineTheme({
  Layout: (props) => pageLayout(props),
  FullLayout: (props) => pageLayout(props, true),
})
