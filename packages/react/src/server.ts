import { createElement, Fragment, type ComponentType, type ReactNode } from "react"
import type { Document, ResolvedMetadata } from "@docs-sdk-dev/core"
import type { PublishedContext } from "@docs-sdk-dev/core/context"
import type { Navigation, OutlineItem } from "@docs-sdk-dev/core/reader"
import { ScrollSpy } from "./reading.js"
import { docsChrome } from "@docs-sdk-dev/web/theme"
import {
  documentRendererProfile,
  mergeRenderers,
  nativePageDocument,
  nativeViewAnchorContract,
  nativeViewAnchorContractAttribute,
  type NativePageDocument,
} from "@docs-sdk-dev/web/renderers"
import { DocumentContent, defaultRenderers, type IslandPreviews } from "./content.js"
import {
  AdjacentPages,
  EditionNavigation,
  MobileTableOfContents,
  NavigationTree,
  TableOfContents,
  type DocsLink,
} from "./navigation.js"
import { themeRenderers, uiSdkTheme, type DocsLayoutProps, type ReactDocsTheme } from "./theme.js"
import { ContextSurface } from "./context.js"
import { ProtectedPage } from "./protected-page.js"
import { IslandResourceHints, eagerResourcePreviews } from "./island-resources.js"
import { DocsAccess, type DocsAccessProps } from "./access-status.js"

export * from "./content.js"
export { IslandResourceHints } from "./island-resources.js"
export * from "./navigation.js"
export * from "./theme.js"
export { DocsMetadata, renderMetadataHead } from "./metadata.js"
export { DocsAccess, type DocsAccessProps } from "./access-status.js"
export { createDocsRuntime, createDocumentPresenter } from "@docs-sdk-dev/web/runtime"
export {
  createCompiledPublication,
  type CompiledPublication,
} from "@docs-sdk-dev/web/compiled-publication"

export interface PresentedPage {
  document: Document
  navigation: Navigation
  outline: readonly OutlineItem[]
  context?: PublishedContext
  resourceBase?: string
  metadata?: ResolvedMetadata
  private?: true
  native?: NativePageModule
}

export interface NativePageProps {
  document: NativePageDocument
  children?: ReactNode
}

export interface NativePageModule {
  default: ComponentType<NativePageProps>
  Layout?: ComponentType<DocsLayoutProps>
}

const empty = () => null

function pageLayout(page: PresentedPage, theme: ReactDocsTheme, surface: "page" | "embedded") {
  const layout = page.native && page.document.nativeView?.layout
  if (layout === "custom") {
    if (!page.native?.Layout) throw new Error(`Missing native Layout for ${page.document.route}.`)
    return page.native.Layout
  }
  if (surface === "embedded" && theme.EmbeddedLayout) return theme.EmbeddedLayout
  if (layout === "full") return theme.FullLayout ?? uiSdkTheme.FullLayout!
  return theme.Layout ?? uiSdkTheme.Layout!
}

interface PageOptions {
  page: PresentedPage
  theme?: ReactDocsTheme
  profile?: string
  siteTitle?: string
  link?: DocsLink
  search?: ReactNode
  islands?: ReactNode
  footer?: ReactNode
  access?: Omit<DocsAccessProps, "theme">
  surface?: "page" | "embedded"
  islandPreviews?: IslandPreviews
}

function documentShell({
  page,
  theme,
  profile,
  siteTitle,
  link,
  search,
  islands,
  footer,
  access,
  surface,
  islandPreviews,
}: PageOptions & Required<Pick<PageOptions, "theme" | "siteTitle" | "surface">>) {
  const { document, navigation } = page
  const { native } = page
  const nativeLayout = native && document.nativeView?.layout
  const outline = native && !document.nativeView?.semantic ? [] : page.outline
  const rendererProfile = profile ?? documentRendererProfile(document)
  const windowSize =
    navigation.groups.reduce((count, group) => count + group.items.length, 0) > 100 ? 20 : undefined
  const locale = document.identity.dimensions.locale ?? "en"
  const sidebar = navigation.views?.sidebar
  const region = { document, navigation, locale, siteTitle }
  const slot = (
    component: "Header" | "Sidebar" | "Outline" | "Footer" | "ArticleHeader" | "Pagination",
    children: ReactNode,
  ) => {
    const Region = theme[component]
    return Region ? createElement(Region, { ...region, children }) : children
  }
  const semantic = () =>
    createElement(DocumentContent, {
      document,
      locale,
      profile: rendererProfile,
      surface,
      renderers: mergeRenderers(defaultRenderers, themeRenderers(theme, rendererProfile)),
      resourceBase: page.resourceBase,
      nativeBody: !!native,
      restricted: page.private,
      previews: islandPreviews,
    })
  const content = native
    ? () =>
        createElement(native.default, {
          key: document.key,
          document: nativePageDocument(document),
          children: document.nativeView?.semantic ? semantic() : undefined,
        })
    : semantic
  const articleHeader = () =>
    slot(
      "ArticleHeader",
      createElement(
        "header",
        { className: "article-head", "data-slot": "docs-title" },
        createElement("div", docsChrome.articleTitle, createElement("h1", null, document.title)),
        document.description &&
          createElement("p", { className: "article-lead" }, document.description),
      ),
    )
  const pagination = () => slot("Pagination", createElement(AdjacentPages, { navigation, link }))
  const Layout = pageLayout(page, theme, surface)
  const defaultOutline =
    surface === "page" &&
    Layout === uiSdkTheme.Layout &&
    !theme.Outline &&
    document.meta?.layout !== "home"
  const mobileOutline = defaultOutline && createElement(MobileTableOfContents, { items: outline })
  const desktopOutline = () => {
    const contents = createElement(TableOfContents, { items: outline, rail: defaultOutline })
    return defaultOutline && outline.length
      ? createElement("div", { className: "ui-outline-rail" }, contents)
      : slot("Outline", contents)
  }
  const body =
    nativeLayout === false
      ? content()
      : createElement(Layout, {
          ...region,
          regions: {
            header:
              surface === "embedded"
                ? empty
                : () =>
                    slot(
                      "Header",
                      createElement(
                        "header",
                        docsChrome.header,
                        createElement(link ?? "a", { ...docsChrome.brand, children: siteTitle }),
                        search,
                        access && createElement(DocsAccess, { ...access, theme }),
                      ),
                    ),
            search: surface === "embedded" ? () => search : empty,
            footer: () => slot("Footer", footer),
            pagination,
            content,
            articleHeader,
            article: () =>
              createElement(
                "main",
                null,
                createElement(
                  "article",
                  null,
                  !native && articleHeader(),
                  createElement(EditionNavigation, {
                    editions: navigation.editions,
                    switchers: navigation.switchers,
                    link,
                  }),
                  mobileOutline,
                  content(),
                  pagination(),
                ),
              ),
            navigation: () =>
              slot(
                "Sidebar",
                createElement(NavigationTree, {
                  ...(sidebar
                    ? { view: sidebar, documentKey: document.key }
                    : { sections: navigation.sections }),
                  link,
                  windowSize,
                }),
              ),
            outline: nativeLayout === "full" ? empty : desktopOutline,
          },
        })
  return createElement(
    "div",
    {
      className: nativeLayout === false ? undefined : "docs-ui-panel",
      "data-docs-page": "",
      ...(native && { [nativeViewAnchorContractAttribute]: nativeViewAnchorContract(document) }),
    },
    body,
    islands,
    nativeLayout !== false &&
      nativeLayout !== "full" &&
      outline.length > 0 &&
      createElement(ScrollSpy),
  )
}

export function DocsPage({
  page,
  theme = uiSdkTheme,
  siteTitle = "Documentation",
  surface = "page",
  ...options
}: PageOptions): ReactNode {
  const layout = documentShell({ page, theme, siteTitle, surface, ...options })
  const view = page.context
    ? createElement(ContextSurface, {
        key: page.document.key,
        contract: page.context,
        edition: page.document.identity.dimensions,
        children: layout,
      })
    : layout
  if (page.private) return createElement(ProtectedPage, { children: view })
  return page.resourceBase === undefined || (page.native && !page.document.nativeView?.semantic)
    ? view
    : createElement(
        Fragment,
        null,
        createElement(IslandResourceHints, {
          candidates: eagerResourcePreviews(page.document, page.resourceBase),
        }),
        view,
      )
}
