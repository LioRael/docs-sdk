import { createElement, type ReactNode } from "react"
import type { Document } from "@docs-sdk-dev/core"
import type { PublishedContext } from "@docs-sdk-dev/core/context"
import type { Navigation, OutlineItem } from "@docs-sdk-dev/core/reader"
import { ScrollSpy } from "./reading.js"
import { docsChrome } from "@docs-sdk-dev/web/theme"
import { documentRendererProfile, mergeRenderers } from "@docs-sdk-dev/web/renderers"
import { DocumentContent, defaultRenderers } from "./content.js"
import { AdjacentPages, EditionNavigation, MobileTableOfContents, NavigationTree, TableOfContents, type DocsLink } from "./navigation.js"
import { themeRenderers, uiSdkTheme, type ReactDocsTheme } from "./theme.js"
import { ContextSurface } from "./context.js"
import { ProtectedPage } from "./protected-page.js"
import { DocsAccess, type DocsAccessProps } from "./access-status.js"

export * from "./content.js"
export * from "./navigation.js"
export * from "./theme.js"
export { DocsAccess, type DocsAccessProps } from "./access-status.js"
export { createDocsRuntime, createDocumentPresenter } from "@docs-sdk-dev/web/runtime"

export interface PresentedPage {
  document: Document
  navigation: Navigation
  outline: readonly OutlineItem[]
  context?: PublishedContext
  resourceBase?: string
  private?: true
}

const empty = () => null

export function DocsPage({ page, theme = uiSdkTheme, profile, siteTitle = "Documentation", link, search, footer, access, surface = "page" }: {
  page: PresentedPage; theme?: ReactDocsTheme; profile?: string; siteTitle?: string; link?: DocsLink; search?: ReactNode; footer?: ReactNode
  access?: Omit<DocsAccessProps, "theme">; surface?: "page" | "embedded"
}): ReactNode {
  const { document, navigation, outline } = page
  const rendererProfile = profile ?? documentRendererProfile(document)
  const windowSize = navigation.groups.reduce((count, group) => count + group.items.length, 0) > 100 ? 20 : undefined
  const locale = document.identity.dimensions.locale ?? "en"
  const sidebar = navigation.views?.sidebar
  const region = { document, navigation, locale, siteTitle }
  const slot = (component: "Header" | "Sidebar" | "Outline" | "Footer" | "ArticleHeader" | "Pagination", children: ReactNode) => {
    const Region = theme[component]
    return Region ? createElement(Region, { ...region, children }) : children
  }
  const content = () => createElement(DocumentContent, { document, locale, profile: rendererProfile, surface,
    renderers: mergeRenderers(defaultRenderers, themeRenderers(theme, rendererProfile)), resourceBase: page.resourceBase })
  const articleHeader = () => slot("ArticleHeader",
    createElement("header", { className: "article-head", "data-slot": "docs-title" },
      createElement("div", docsChrome.articleTitle, createElement("h1", null, document.title)),
      document.description && createElement("p", { className: "article-lead" }, document.description)))
  const pagination = () => slot("Pagination", createElement(AdjacentPages, { navigation, link }))
  const Layout = (surface === "embedded" && theme.EmbeddedLayout) || theme.Layout || uiSdkTheme.Layout!
  const defaultOutline = surface === "page" && Layout === uiSdkTheme.Layout && !theme.Outline && document.meta?.layout !== "home"
  const mobileOutline = defaultOutline && createElement(MobileTableOfContents, { items: outline })
  const desktopOutline = () => {
    const contents = createElement(TableOfContents, { items: outline, rail: defaultOutline })
    return defaultOutline && outline.length
      ? createElement("div", { className: "ui-outline-rail" }, contents)
      : slot("Outline", contents)
  }
  const layout = createElement("div", { className: "docs-ui-panel", "data-docs-page": "" }, createElement(Layout, {
    ...region, regions: {
      header: surface === "embedded" ? empty : () => slot("Header", createElement("header",
        docsChrome.header, createElement("a", docsChrome.brand, siteTitle), search,
        access && createElement(DocsAccess, { ...access, theme }))),
      search: surface === "embedded" ? () => search : empty,
      footer: () => slot("Footer", footer), pagination, content, articleHeader,
      article: () => createElement("main", null, createElement("article", null, articleHeader(),
        createElement(EditionNavigation, { editions: navigation.editions, switchers: navigation.switchers, link }), mobileOutline, content(), pagination())),
      navigation: () => slot("Sidebar", createElement(NavigationTree, {
        ...(sidebar ? { view: sidebar, documentKey: document.key } : { sections: navigation.sections }), link, windowSize,
      })),
      outline: desktopOutline,
    },
  }), outline.length > 0 && createElement(ScrollSpy))
  const view = page.context ? createElement(ContextSurface, { key: document.key, contract: page.context,
    edition: document.identity.dimensions, children: layout }) : layout
  return page.private ? createElement(ProtectedPage, { children: view }) : view
}

export { createCompiledPublication, type CompiledPublication } from "@docs-sdk-dev/web/compiled-publication"
