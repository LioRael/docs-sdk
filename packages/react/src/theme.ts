import type {
  DocsLayoutProps as LayoutProps,
  DocsRegions as Regions,
  NativeDocsTheme,
  ThemeRegionProps as RegionProps,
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
    regions.header(),
    regions.search(),
    createElement(
      "div",
      {
        className: "layout",
        "data-docs-layout": "",
        "data-layout": full ? "full" : document.meta?.layout === "home" ? "home" : undefined,
      },
      regions.navigation(),
      regions.article(),
      regions.outline(),
    ),
    regions.footer(),
  )
}

export const uiSdkTheme = defineTheme({
  Layout: (props) => pageLayout(props),
  FullLayout: (props) => pageLayout(props, true),
})
