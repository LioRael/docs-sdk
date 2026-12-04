import { ProductMenu } from "./product-menu.js"
import { ThemeControlsProvider } from "./theme-controls.js"
import { createElement, Fragment, type ComponentType, type ReactNode } from "react"
import type { Document as CompiledDocument, Identity, ResolvedMetadata } from "@docs-sdk-dev/core"
import { Document } from "./document.js"
import type { PublishedContext } from "@docs-sdk-dev/core/context"
import {
  createDimensionInspector,
  type Manifest,
  type Navigation,
  type OutlineItem,
} from "@docs-sdk-dev/core/reader"
import {
  contextDimensionBindings,
  createContextSnapshot,
  createRequestContextSnapshot,
} from "@docs-sdk-dev/web/context-bridge"
import { ScrollSpy } from "./outline-binding.js"
import {
  firstDirectoryRoute,
  mountNavigationRoute,
  navigationWindow,
  productNavigation,
} from "@docs-sdk-dev/web/navigation"
import {
  editionTextFor,
  fill,
  labelsFor,
  englishLabels,
  type Labels,
} from "@docs-sdk-dev/web/labels"
import { docsChrome, resolveDocsLayout, type RegionName } from "@docs-sdk-dev/web/theme"
import {
  documentRendererProfile,
  mergeRenderers,
  nativePageDocument,
  nativeViewAnchorContract,
  nativeViewAnchorContractAttribute,
  type NativePageDocument,
} from "@docs-sdk-dev/web/renderers"
import { defaultRenderers, type IslandPreviews } from "./content.js"
import {
  AdjacentPages,
  EditionNavigation,
  MobileTableOfContents,
  NavigationTree,
  TableOfContents,
  type DocsLink,
} from "./navigation.js"
import { themeRenderers, uiSdkTheme, type DocsLayoutProps, type ReactDocsTheme } from "./theme.js"
import { ContextSurface, type ContextSurfaceProps } from "./context.js"
import { ProtectedPage } from "./protected-page.js"
import { IslandResourceHints, eagerResourcePreviews } from "./island-resources.js"
import { DocsAccess, type DocsAccessProps } from "./access-status.js"

export * from "./content.js"
export { Document } from "./document.js"
export { IslandResourceHints } from "./island-resources.js"
export * from "./navigation.js"
export * from "./theme.js"
export { DocsMetadata, renderMetadataHead } from "./metadata.js"
export { DocsAccess, type DocsAccessProps } from "./access-status.js"
export {
  createDocsRuntime,
  createDocumentPresenter,
  createPublishedDocumentPresenter,
} from "@docs-sdk-dev/web/runtime"
export {
  createCompiledPublication,
  type CompiledPublication,
} from "@docs-sdk-dev/web/compiled-publication"

export interface PresentedPage {
  themeLabels?: Labels
  locale?: string
  document: CompiledDocument
  navigation: Navigation
  outline: readonly OutlineItem[]
  context?: PublishedContext
  contextSnapshot?: ContextSurfaceProps["snapshot"]
  contextBindings?: ContextSurfaceProps["bindings"]
  contextUrlKeys?: ContextSurfaceProps["urlKeys"]
  persistence?: Pick<
    NonNullable<ContextSurfaceProps["persistence"]>,
    "projectId" | "namespace" | "account" | "legacyBasePath" | "migrateLegacyContext"
  >
  resourceBase?: string
  basePath?: string
  metadata?: ResolvedMetadata
  private?: true
  native?: NativePageModule
}

type ContextRequestPreferences = Pick<
  Parameters<typeof createRequestContextSnapshot>[1],
  "namespace" | "account" | "adapters" | "migrations"
>

export function createPageContextPresenter(manifest: Manifest, base = manifest.basePath ?? "") {
  let registry: ReturnType<typeof createDimensionInspector>["registry"] | undefined
  return async (
    identity: Identity,
    contract: PublishedContext | undefined,
    {
      request,
      preferences,
      restricted,
    }: { request?: Request; preferences?: ContextRequestPreferences; restricted?: boolean } = {},
  ) => {
    if (!contract) return
    registry ??= createDimensionInspector(manifest).registry
    const axes = registry.definitions(identity)
    const bindings = contextDimensionBindings(contract, axes)
    const urlKeys = axes
      .filter((axis) => axis.url !== false && Object.hasOwn(bindings, axis.name))
      .map(({ name }) => name)
    const projectId =
      !restricted || preferences?.account !== undefined ? manifest.persistenceId : undefined
    const adapterIds = new Set(["cookie", ...(preferences?.adapters?.map(({ id }) => id) ?? [])])
    const personalized =
      !!projectId &&
      contract.keys.some((key) => {
        const policy = bindings[key.id]?.policy ?? key.persistence
        return (
          policy !== undefined &&
          !contract.locked?.includes(key.id) &&
          adapterIds.has(typeof policy === "string" ? policy : policy.adapter)
        )
      })
    const inputs = {
      identity: { scope: identity.scope, document: identity },
      edition: identity.dimensions,
      bindings,
      urlKeys,
      url: request && new URL(request.url),
    }
    const snapshot =
      request &&
      (personalized && projectId
        ? await createRequestContextSnapshot(contract, {
            ...inputs,
            ...preferences,
            projectId,
            signal: request.signal,
            cookie: request.headers.get("cookie") ?? undefined,
          })
        : await createContextSnapshot(contract, inputs))
    return {
      context: contract,
      contextSnapshot: snapshot,
      contextBindings: bindings,
      contextUrlKeys: urlKeys,
      personalized: !!request && personalized,
      persistence: projectId
        ? {
            projectId,
            namespace: preferences?.namespace,
            account: preferences?.account,
            legacyBasePath: base.replace(/\/$/, "") + "/",
            migrateLegacyContext: manifest.migrateLegacyContext === true,
          }
        : undefined,
    }
  }
}

export interface NativePageProps {
  document: NativePageDocument
  context?: NonNullable<ContextSurfaceProps["snapshot"]>["values"]
  children?: ReactNode
}

export interface NativePageModule {
  default: ComponentType<NativePageProps>
  Layout?: ComponentType<DocsLayoutProps>
}

const empty = () => null

function pageLayout(page: PresentedPage, theme: ReactDocsTheme, surface: "page" | "embedded") {
  const layout = (page.native && page.document.nativeView?.layout) ?? page.document.meta?.layout
  if (layout === "custom") {
    if (!page.native?.Layout) throw new Error(`Missing native Layout for ${page.document.route}.`)
    return page.native.Layout
  }
  const full = layout === "full"
  return (
    resolveDocsLayout(theme, surface, full) ?? (full ? uiSdkTheme.FullLayout! : uiSdkTheme.Layout!)
  )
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
  labels?: Parameters<typeof labelsFor>[1]
  dimensionControls?: NonNullable<import("./theme.js").ThemeRegionProps["dimensionControls"]>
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
  labels,
  dimensionControls,
  islandPreviews,
}: Omit<PageOptions, "labels"> &
  Required<Pick<PageOptions, "theme" | "siteTitle" | "surface">> & { labels: Labels }) {
  const { document, navigation } = page
  const { native } = page
  const nativeLayout = (native && document.nativeView?.layout) ?? document.meta?.layout
  const outline = native && !document.nativeView?.semantic ? [] : page.outline
  const rendererProfile = profile ?? documentRendererProfile(document)
  const windowSize =
    navigation.groups.reduce((count, group) => count + group.items.length, 0) > 100 ? 20 : undefined
  const locale = page.locale ?? document.identity.dimensions.locale ?? "en"
  const base = page.basePath ?? page.resourceBase
  const Layout = pageLayout(page, theme, surface)
  const view = navigation.views?.products
  const products =
    surface === "page" && view && (Layout === uiSdkTheme.Layout || Layout === uiSdkTheme.FullLayout)
      ? productNavigation(view, document.key)
      : undefined
  const Link: DocsLink =
    link ??
    ((props) => createElement("a", { ...props, href: mountNavigationRoute(base, props.href) }))
  const productMenu = (mobile: boolean) =>
    products &&
    createElement(ProductMenu, {
      active: products.product.id,
      options: products.products.map(({ id, title, description, route }) => ({
        id,
        title,
        description,
        route: mountNavigationRoute(base, route),
      })),
      title:
        !mobile && products.prefix
          ? products.product.title.slice(products.prefix.length + 1)
          : products.product.title,
      label: fill(labels.productNavigation, { name: products.product.title }),
      mobileLabel: fill(labels.productNavigation, { name: "" }).trim(),
      mobile,
      brand: mobile
        ? undefined
        : { href: mountNavigationRoute(base, "/"), title: siteTitle, compact: products.prefix },
    })
  const productSections = (mobile: boolean) =>
    products?.sections.length
      ? createElement(
          "nav",
          {
            "aria-label": labels.documentationSections,
            className: mobile ? "docs-mobile-sections" : "docs-product-sections",
            ...(mobile ? {} : docsChrome.primaryNavigation),
          },
          products.sections.map((section) =>
            createElement(Link, {
              key: section.id,
              href: section.route,
              "aria-current": section.id === products.section?.id ? "page" : undefined,
              children: section.title,
            }),
          ),
        )
      : null
  const sidebar = navigation.views?.sidebar
  const header = navigation.views?.header
  const region = { document, navigation, locale, labels, siteTitle, dimensionControls }
  const primaryNavigation = () => {
    if (products) return productSections(false)
    if (header)
      return createElement(NavigationTree, {
        view: header,
        documentKey: document.key,
        label: labels.primaryNavigation,
        link: Link,
        windowSize,
      })
    if (navigation.sections.length === 0) return null
    const sections =
      windowSize === undefined
        ? navigation.sections
        : navigationWindow(navigation.sections, (section) => section.active, windowSize)
    return createElement(
      "nav",
      { ...docsChrome.primaryNavigation, "aria-label": labels.primaryNavigation },
      sections.map((section, index) => {
        if (!section) return createElement("span", { key: index, "aria-hidden": true }, "…")
        const href = firstDirectoryRoute(section)
        return (
          href &&
          createElement(Link, {
            key: section.scope,
            href,
            "aria-current": section.active ? "page" : undefined,
            children: section.label,
          })
        )
      }),
    )
  }
  const slot = (component: RegionName, children: ReactNode) => {
    const Region = theme[component]
    return Region ? createElement(Region, { ...region, children }) : children
  }
  const semantic = () =>
    createElement(Document.Content, {
      document,
      locale,
      labels,
      profile: rendererProfile,
      surface,
      renderers: mergeRenderers(defaultRenderers, themeRenderers(theme, rendererProfile)),
      resourceBase: page.resourceBase,
      nativeBody: !!native,
      restricted: page.private,
      previews: islandPreviews,
      ExampleStatus: theme.ExampleStatus,
    })
  const content = native
    ? () =>
        createElement(native.default, {
          key: document.key,
          document: nativePageDocument(document),
          context: page.contextSnapshot?.values,
          children: document.nativeView?.semantic ? semantic() : undefined,
        })
    : semantic
  const articleHeader = () =>
    slot(
      "ArticleHeader",
      createElement(
        "header",
        docsChrome.articleHeading,
        createElement("div", docsChrome.articleTitle, createElement(Document.Title, { document })),
        createElement(Document.Description, {
          document,
          className: docsChrome.articleDescription.className,
        }),
      ),
    )
  const pagination = () =>
    slot(
      "Pagination",
      createElement(AdjacentPages, {
        navigation: products?.state ?? navigation,
        link: Link,
        label: labels.pagination,
        previousLabel: labels.previousPage,
        nextLabel: labels.nextPage,
      }),
    )
  const defaultOutline =
    surface === "page" &&
    Layout === uiSdkTheme.Layout &&
    !theme.Outline &&
    document.meta?.layout !== "home"
  const mobileOutline =
    defaultOutline &&
    createElement(MobileTableOfContents, { items: outline, label: labels.onThisPage })
  const desktopOutline = () => {
    const contents = createElement(TableOfContents, {
      items: outline,
      rail: defaultOutline,
      label: labels.onThisPage,
    })
    return defaultOutline && outline.length
      ? createElement("div", docsChrome.outlineRail, contents)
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
                        products
                          ? productMenu(false)
                          : createElement(Link, { ...docsChrome.brand, children: siteTitle }),
                        primaryNavigation(),
                        search && createElement("div", docsChrome.headerActions, search),
                        access && createElement(DocsAccess, { ...access, labels, theme }),
                        dimensionControls?.("header"),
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
                { ...docsChrome.article, id: surface === "page" ? "main" : undefined },
                createElement(
                  Document.Root,
                  null,
                  !native && articleHeader(),
                  createElement(EditionNavigation, {
                    editions: navigation.editions,
                    switchers: navigation.switchers,
                    link: Link,
                    text: editionTextFor(labels),
                  }),
                  dimensionControls?.("document-header"),
                  mobileOutline,
                  content(),
                  pagination(),
                ),
              ),
            navigation: () =>
              slot("Sidebar", [
                dimensionControls?.("sidebar"),
                createElement(NavigationTree, {
                  key: "navigation",
                  label: labels.documentationNavigation,
                  menuLabel: labels.menu,
                  ...(products
                    ? {
                        state: products.state,
                        grouped: true,
                        mobileIntro: createElement(
                          Fragment,
                          null,
                          productMenu(true),
                          productSections(true),
                        ),
                      }
                    : sidebar
                      ? { view: sidebar, documentKey: document.key }
                      : { sections: navigation.sections }),
                  link: Link,
                  windowSize,
                  mobile: surface === "page",
                }),
              ]),
            outline: nativeLayout === "full" ? empty : desktopOutline,
          },
        })
  const shell = createElement(
    "div",
    {
      className: nativeLayout === false ? undefined : "docs-ui-panel",
      "data-docs-page": "",
      lang: locale,
      ...(native && { [nativeViewAnchorContractAttribute]: nativeViewAnchorContract(document) }),
    },
    body,
    islands,
    nativeLayout !== false &&
      nativeLayout !== "full" &&
      outline.length > 0 &&
      createElement(ScrollSpy),
  )
  const {
    appearance,
    systemTheme,
    lightTheme,
    darkTheme,
    searchDocumentation,
    closeSearch,
    searchPlaceholder,
    searchHint,
    searchLoading,
    searchNoResults,
    searchFailed,
  } = labels
  return createElement(ThemeControlsProvider, {
    locale,
    product: products && { id: products.product.id, title: products.product.title },
    labels: {
      appearance,
      systemTheme,
      lightTheme,
      darkTheme,
      searchDocumentation,
      closeSearch,
      searchPlaceholder,
      searchHint,
      searchLoading,
      searchNoResults,
      searchFailed,
    },
    children: shell,
  })
}

export function DocsPage({ page, labels, ...options }: PageOptions): ReactNode {
  const locale = page.locale ?? page.document.identity.dimensions.locale ?? "en"
  return createElement(PreparedDocsPage, {
    ...options,
    page: { ...page, locale, themeLabels: labelsFor(locale, labels, page.themeLabels) },
  })
}

/** Render the active language labels supplied with an already presented page. */
export function PreparedDocsPage({
  page,
  theme = uiSdkTheme,
  siteTitle = "Documentation",
  surface = "page",
  ...options
}: Omit<PageOptions, "labels">): ReactNode {
  const layout = documentShell({
    page,
    theme,
    siteTitle,
    surface,
    ...options,
    labels: page.themeLabels ?? englishLabels,
  })
  const view = page.context
    ? createElement(ContextSurface, {
        key: page.document.key,
        contract: page.context,
        edition: page.document.identity.dimensions,
        identity: page.document.identity,
        snapshot: page.contextSnapshot,
        bindings: page.contextBindings,
        urlKeys: page.contextUrlKeys,
        persistence: page.persistence,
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
