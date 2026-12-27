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
import { omit } from "solid-js"
import { dynamic, type JSX } from "@solidjs/web"
import {
  completeDocsRegions,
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

export type ThemeRegionProps = RegionProps<JSX.Element>
export type { ThemeDimensionOptions, ThemeNavigationOptions } from "@docs-sdk-dev/web/theme"
export type DocsRegions = Regions<JSX.Element>
export type DocsLayoutProps = LayoutProps<JSX.Element>
export type DocsArticleProps = ArticleProps<JSX.Element>
export type SolidDocsTheme = NativeDocsTheme<JSX.Element> & {
  /** Explicit, synchronous server previews keyed by their existing authored component names. */
  islandPreviews?: Readonly<
    Record<string, import("@docs-sdk-dev/web/island-preview").IslandPreview>
  >
}
export type DocsRegionProps = RegionOverrideProps<JSX.Element>

const useRegionChildren = (props: ThemeRegionProps) => <>{props.children}</>
const hideRegion = () => null

/** A region inherits its children, can be replaced, or can be hidden with an explicit null. */
export function DocsRegion(props: DocsRegionProps): JSX.Element {
  const region = omit(props, "override", "theme", "select")
  const Component = dynamic(() => {
    const override = resolveThemeRegion(props)
    return override === null ? hideRegion : (override ?? useRegionChildren)
  })
  return <Component {...region} />
}

/** Compose article slots and supplied regions inside a host-owned document container. */
export function DocsArticle(props: DocsArticleProps): JSX.Element {
  const region = omit(props, "theme", "regions")
  return (
    <>
      <DocsRegion {...region} theme={props.theme} select={{ slot: "article.before" }}>
        {props.regions.before?.() ?? null}
      </DocsRegion>
      {props.regions.articleHeader?.()}
      <DocsRegion {...region} theme={props.theme} select={{ slot: "article.actions" }}>
        {null}
      </DocsRegion>
      {props.regions.reading?.()}
      {props.regions.content()}
      {props.regions.pagination?.()}
      <DocsRegion {...region} theme={props.theme} select={{ slot: "article.after" }}>
        {props.regions.after?.() ?? null}
      </DocsRegion>
    </>
  )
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
        return docsLayoutMode(props.document.presentation?.layout === "home", full)
      },
      get children() {
        return docsPageRegions.grid.map((region) => props.regions[region]())
      },
    }),
    ...docsPageRegions.after.map((region) => props.regions[region]()),
  ]
}

export const uiSdkTheme = defineTheme({
  Layout: defaultDocsLayout((props: DocsLayoutProps) => pageLayout(props)),
  FullLayout: defaultDocsLayout((props: DocsLayoutProps) => pageLayout(props, true)),
})

const articleOnly: Layout = (props) => <>{props.regions.article()}</>

/** Render public document metadata with host-owned routing, article content and controls. */
export function DocsLayout(
  props: Omit<DocsLayoutProps, "regions"> & {
    theme?: SolidDocsTheme
    surface?: "page" | "embedded"
    full?: boolean
    regions: Pick<DocsRegions, "article"> & Partial<DocsRegions>
  },
): JSX.Element {
  const Layout = dynamic(
    () => resolveDocsLayout(props.theme, props.surface ?? "embedded", props.full) || articleOnly,
  )
  return Layout({
    get outline() {
      return props.outline
    },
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
    get dimensionControls() {
      return props.dimensionControls
    },
    get navigationView() {
      return props.navigationView
    },
    get editionList() {
      return props.editionList
    },
    get regions() {
      return completeDocsRegions(props.regions)
    },
  })
}

export type MountTheme = (root: ParentNode, signal: AbortSignal) => void

export { defineTheme } from "./theme-definition.js"
export { staticRegion } from "@docs-sdk-dev/web/theme"
export { composeThemes } from "./theme-definition.js"
