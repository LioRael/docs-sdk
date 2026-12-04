export { appearanceScript } from "@docs-sdk-dev/web/appearance"
import { defineTheme } from "./theme-definition.js"
export { themeRenderers } from "@docs-sdk-dev/web/renderers"
export { defineTokens, resolveTheme } from "@docs-sdk-dev/core/theme"
export { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
export {
  defineRenderers,
  defineThemeProfile,
  type ContentRenderContext,
  type ContentRendererProps,
  type ContentRenderers,
} from "./renderers.js"
import { dynamic, type JSX } from "@solidjs/web"
import {
  completeDocsRegions,
  docsChrome,
  docsLayoutMode,
  docsPageRegions,
  resolveDocsLayout,
  type DocsLayoutProps as LayoutProps,
  type DocsRegions as Regions,
  type NativeDocsTheme,
  type ThemeRegionProps as RegionProps,
} from "@docs-sdk-dev/web/theme"

export type ThemeRegionProps = RegionProps<JSX.Element>
export type DocsRegions = Regions<JSX.Element>
export type DocsLayoutProps = LayoutProps<JSX.Element>
export type SolidDocsTheme = NativeDocsTheme<JSX.Element> & {
  /** Explicit, synchronous server previews keyed by their existing authored component names. */
  islandPreviews?: Readonly<
    Record<string, import("@docs-sdk-dev/web/island-preview").IslandPreview>
  >
}
type Layout = NonNullable<SolidDocsTheme["Layout"]>

/** The first-party Site shell. Each host supplies its own region contents. */
function pageLayout(props: DocsLayoutProps, full = false) {
  const Grid = dynamic(() => "div" as const)
  return [
    ...docsPageRegions.before.map((region) => props.regions[region]()),
    Grid({
      class: docsChrome.grid.className,
      "data-docs-layout": docsChrome.grid["data-docs-layout"],
      get "data-layout"() {
        return docsLayoutMode(props.document.meta?.layout === "home", full)
      },
      get children() {
        return docsPageRegions.grid.map((region) => props.regions[region]())
      },
    }),
    ...docsPageRegions.after.map((region) => props.regions[region]()),
  ]
}

export const uiSdkTheme = defineTheme({
  Layout: (props) => pageLayout(props),
  FullLayout: (props) => pageLayout(props, true),
})

const articleOnly: Layout = (props) => props.regions.article()

/** Render public document metadata with host-owned routing, article content and controls. */
export function DocsLayout(
  props: Omit<DocsLayoutProps, "regions"> & {
    theme?: SolidDocsTheme
    surface?: "page" | "embedded"
    regions: Pick<DocsRegions, "article"> & Partial<DocsRegions>
  },
): JSX.Element {
  const Layout = dynamic(
    () => resolveDocsLayout(props.theme, props.surface ?? "embedded") || articleOnly,
  )
  return Layout({
    get document() {
      return props.document
    },
    get navigation() {
      return props.navigation
    },
    get locale() {
      return props.locale
    },
    get labels() {
      return props.labels
    },
    get siteTitle() {
      return props.siteTitle
    },
    get regions() {
      return completeDocsRegions(props.regions)
    },
  })
}

export type MountTheme = (root: ParentNode, signal: AbortSignal) => void

export { defineTheme, defineTheme as defineSolidTheme } from "./theme-definition.js"
export { staticRegion } from "@docs-sdk-dev/web/theme"
import { composeThemes as composeNativeThemes } from "@docs-sdk-dev/web/theme"
/** Compose theme plugins in order: renderers merge and later plugins wrap earlier ones' regions. */
export const composeThemes = (...themes: readonly SolidDocsTheme[]): SolidDocsTheme =>
  composeNativeThemes<JSX.Element>(...themes) as SolidDocsTheme
