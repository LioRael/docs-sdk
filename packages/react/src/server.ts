import { ProductMenu } from "./product-menu.js"
import { ThemeControlsProvider } from "./theme-controls.js"
import { createElement, Fragment, type ComponentType, type ReactNode } from "react"
import type { Document as CompiledDocument, ResolvedMetadata } from "@docs-sdk-dev/core"
import { Document } from "./document.js"
import type { PublishedContext } from "@docs-sdk-dev/core/context"
import { type Navigation, type OutlineItem } from "@docs-sdk-dev/core"
import { ScrollSpy } from "./outline-binding.js"
import { OutlineLink } from "./outline.js"
import { portableOutlineList } from "./portable-document.js"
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
import {
  docsChrome,
  isDefaultDocsLayout,
  resolveDocsLayout,
  resolveDocumentPresentation,
  isStaticRegion,
  type RegionName,
  type ThemeSlot,
} from "@docs-sdk-dev/web/theme"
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
  NavigationTree,
  navigationIcon,
  TableOfContents,
  type DocsLink,
} from "./navigation.js"
import {
  DocsArticle,
  DocsRegion,
  themeRenderers,
  uiSdkTheme,
  type DocsLayoutProps,
  type ReactDocsTheme,
} from "./theme.js"
import { ContextSurface, type ContextSurfaceProps } from "./context.js"
import { SidebarPreferences, type SidebarPreferenceProps } from "./sidebar-preference.js"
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
    "projectId" | "namespace" | "account"
  >
  resourceBase?: string
  basePath?: string
  metadata?: ResolvedMetadata
  private?: true
  native?: NativePageModule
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

function CompactOutline({
  items,
  label,
  actions,
}: {
  items: readonly OutlineItem[]
  label: string
  actions: ReactNode
}) {
  if (!items.length && !actions) return null
  const icon = (path: string) =>
    createElement(
      "svg",
      { width: 16, height: 16, viewBox: "0 0 16 16", fill: "none", "aria-hidden": true },
      createElement("path", { d: path, stroke: "currentColor", strokeLinecap: "round" }),
    )
  const links = items.some((entry) => "group" in entry && entry.group)
    ? portableOutlineList(items)
    : items.map((entry) => createElement(OutlineLink, { key: entry.anchor, entry }))
  return createElement(
    "details",
    { className: "islands-compact-outline" },
    createElement(
      "summary",
      null,
      icon("M2 4h12M2 8h8M2 12h4"),
      createElement("span", { className: "islands-outline-title" }, label),
      icon("m4 6 4 4 4-4"),
    ),
    createElement(
      "nav",
      { "aria-label": label },
      items.length > 0 && createElement("div", { "data-docs-toc": "" }, links),
      actions && createElement("div", { className: "outline-actions" }, actions),
    ),
  )
}

function pageLayout(page: PresentedPage, theme: ReactDocsTheme, surface: "page" | "embedded") {
  const layout =
    (page.native && page.document.nativeView?.layout) ?? page.document.presentation?.layout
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
  /** Allow a Site layout to request search while keeping its header fallback. */
  searchInLayout?: boolean
  headerActions?: ReactNode
  outlineActions?: ReactNode
  islands?: ReactNode
  footer?: ReactNode
  access?: Omit<DocsAccessProps, "theme">
  surface?: "page" | "embedded"
  labels?: Parameters<typeof labelsFor>[1]
  articleAttributes?: Readonly<Record<`data-${string}`, string | undefined>>
  dimensionControls?: NonNullable<import("./theme.js").ThemeRegionProps["dimensionControls"]>
  islandPreviews?: IslandPreviews
}

/** The product menu and package manager tabs choose their own dimensions, so the sidebar shows the other preferences. */
function sidebarPreferences(
  contract: PublishedContext | undefined,
  text: ReturnType<typeof editionTextFor>,
): Omit<SidebarPreferenceProps, "placement">[] {
  if (!contract) return []
  const selection = contract.dimensionSelection
  return contract.keys.flatMap(({ id }) => {
    if (!Object.hasOwn(contract.dimensionBindings ?? {}, id) || contract.locked?.includes(id))
      return []
    const name = selection?.names[id] ?? id
    const axis = selection?.policy?.dimensions[name]
    if (axis?.kind !== "preference" || name === "product" || name === "packageManager") return []
    return [
      {
        name,
        contextKey: id,
        label: axis.label ?? text.dimension(name),
        valueLabels: axis.presentation?.valueLabels,
      },
    ]
  })
}

function documentShell({
  page,
  theme,
  profile,
  siteTitle,
  link,
  search,
  searchInLayout,
  headerActions,
  outlineActions,
  islands,
  footer,
  access,
  surface,
  labels,
  dimensionControls,
  articleAttributes,
  islandPreviews,
}: Omit<PageOptions, "labels"> &
  Required<Pick<PageOptions, "theme" | "siteTitle" | "surface">> & { labels: Labels }) {
  const { document, navigation } = page
  const { native } = page
  const nativeLayout = (native && document.nativeView?.layout) ?? document.presentation?.layout
  const {
    toc,
    outlineActions: showOutlineActions,
    sidebar: sidebarSetting,
  } = resolveDocumentPresentation(document, navigation)
  const outline = !toc || (native && !document.nativeView?.semantic) ? [] : page.outline
  const rendererProfile = profile ?? documentRendererProfile(document)
  const windowSize =
    navigation.groups.reduce((count, group) => count + group.items.length, 0) > 100 ? 20 : undefined
  const locale = page.locale ?? document.identity.dimensions.locale ?? "en"
  const base = page.basePath ?? page.resourceBase
  const Layout = pageLayout(page, theme, surface)
  const hostIslandsShell =
    surface === "page" &&
    nativeLayout !== false &&
    isDefaultDocsLayout(Layout) &&
    articleAttributes?.["data-docs-site-shell"] === undefined
  const headerSearch =
    searchInLayout && search
      ? createElement("div", { "data-docs-header-search-fallback": "" }, search)
      : search
  const layoutSearch = () =>
    search && createElement("div", { "data-docs-layout-search": "" }, search)
  const view = navigation.views?.products
  const products =
    surface === "page" && view && isStaticRegion(Layout)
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
              children: createElement(
                Fragment,
                null,
                navigationIcon(section.icon, icon),
                section.title,
              ),
            }),
          ),
        )
      : null
  const sidebar =
    sidebarSetting === false ? undefined : navigation.views?.[sidebarSetting ?? "sidebar"]
  const header = navigation.views?.header
  // As in the Docs Site, the sidebar controls area holds each reading preference unless a theme replaces that area or
  // the host supplies its own dimension controls.
  const preferences =
    hostIslandsShell &&
    !dimensionControls &&
    sidebarSetting !== false &&
    nativeLayout !== "full" &&
    theme.slots?.["navigation.filters"] === undefined &&
    theme.slots?.["header.end"] === undefined
      ? sidebarPreferences(page.context, editionTextFor(labels))
      : []
  const Icon = theme.NavigationIcon
  const icon = Icon ? (name: string) => createElement(Icon, { name }) : undefined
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
        icon,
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
  const slot = (name: RegionName, children?: ReactNode) =>
    DocsRegion({ ...region, theme, select: { name }, children })
  const namedSlot = (slot: ThemeSlot, children?: ReactNode) =>
    DocsRegion({ ...region, theme, select: { slot }, children })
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
        createElement(Document.Metadata, { document }),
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
    nativeLayout !== "full" &&
    isStaticRegion(Layout) &&
    !theme.Outline &&
    document.presentation?.layout !== "home"
  const desktopOutline = () => {
    const actions = showOutlineActions
      ? namedSlot("outline.actions", slot("OutlineActions", outlineActions))
      : null
    const contents = createElement(TableOfContents, {
      items: outline,
      rail: defaultOutline,
      label: labels.onThisPage,
      actions,
    })
    const regions = createElement(
      Fragment,
      null,
      namedSlot("outline.before"),
      contents,
      namedSlot("outline.after"),
    )
    return defaultOutline &&
      (outline.length ||
        theme.OutlineActions ||
        outlineActions ||
        theme.slots?.["outline.before"] ||
        theme.slots?.["outline.after"] ||
        theme.slots?.["outline.actions"])
      ? createElement(
          "div",
          docsChrome.outlineRail,
          hostIslandsShell &&
            createElement(CompactOutline, {
              items: outline,
              label: labels.onThisPage,
              actions,
            }),
          regions,
        )
      : slot("Outline", regions)
  }
  const filters = (placement: "reading-filters" | "drawer-filters") =>
    createElement(
      "div",
      { className: "docs-navigation-filters", "data-docs-nav": placement },
      namedSlot(
        "navigation.filters",
        createElement(
          Fragment,
          null,
          dimensionControls?.("navigation.filters"),
          createElement(EditionNavigation, {
            editions: navigation.editions,
            switchers: dimensionControls ? undefined : navigation.switchers,
            link: Link,
            text: editionTextFor(labels),
          }),
        ),
      ),
    )
  // Custom filter slots own their placement and may include unique element IDs.
  const drawerFilters =
    hostIslandsShell && dimensionControls && theme.slots?.["navigation.filters"] === undefined
      ? filters("drawer-filters")
      : null
  const sidebarRail = (children: ReactNode) =>
    hostIslandsShell && sidebarSetting !== false && nativeLayout !== "full"
      ? createElement(
          "div",
          { className: "ui-sidebar-rail", "data-docs-page-region": "sidebar" },
          children,
        )
      : children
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
                        namedSlot("header.start"),
                        namedSlot("brand.before"),
                        products
                          ? productMenu(false)
                          : createElement(Link, { ...docsChrome.brand, children: siteTitle }),
                        namedSlot("brand.after"),
                        primaryNavigation(),
                        (preferences.length > 0 ||
                          headerSearch ||
                          headerActions ||
                          theme.slots?.["header.end"]) &&
                          createElement(
                            "div",
                            docsChrome.headerActions,
                            namedSlot(
                              "header.end",
                              createElement(
                                Fragment,
                                null,
                                preferences.length > 0 &&
                                  createElement(SidebarPreferences, {
                                    placement: "header",
                                    preferences,
                                  }),
                                headerSearch,
                                headerActions,
                              ),
                            ),
                          ),
                        access && createElement(DocsAccess, { ...access, labels, theme }),
                      ),
                    ),
            search: surface === "embedded" ? () => search : searchInLayout ? layoutSearch : empty,
            footer: () => slot("Footer", footer),
            pagination,
            content,
            articleHeader,
            article: () =>
              createElement(
                "main",
                {
                  ...articleAttributes,
                  ...docsChrome.article,
                  id: surface === "page" ? "main" : undefined,
                },
                createElement(
                  Document.Root,
                  null,
                  createElement(DocsArticle, {
                    ...region,
                    theme,
                    regions: {
                      articleHeader:
                        !native || document.nativeView?.bodyOnly ? articleHeader : undefined,
                      content,
                      pagination,
                    },
                  }),
                ),
              ),
            navigation: () =>
              slot(
                "Sidebar",
                sidebarRail(
                  createElement(
                    Fragment,
                    null,
                    namedSlot("navigation.before"),
                    filters("reading-filters"),
                    sidebarSetting !== false &&
                      nativeLayout !== "full" &&
                      createElement(NavigationTree, {
                        key: "navigation",
                        label: labels.documentationNavigation,
                        menuLabel: labels.menu,
                        ...(products
                          ? {
                              state: products.state,
                              grouped: true,
                            }
                          : sidebar
                            ? { view: sidebar, documentKey: document.key }
                            : { sections: navigation.sections }),
                        link: Link,
                        windowSize,
                        icon,
                        mobile: surface === "page",
                        mobileIntro: createElement(
                          Fragment,
                          null,
                          productMenu(true),
                          namedSlot("navigation.drawer"),
                          preferences.length > 0 &&
                            createElement(SidebarPreferences, { placement: "drawer", preferences }),
                          productSections(true),
                          drawerFilters,
                        ),
                      }),
                    namedSlot("navigation.after"),
                  ),
                ),
              ),

            outline: nativeLayout === "full" ? empty : desktopOutline,
          },
        })
  const shell = createElement(
    "div",
    {
      className: nativeLayout === false ? undefined : "docs-ui-panel",
      "data-docs-page": "",
      "data-docs-islands-shell": hostIslandsShell ? "" : undefined,
      "data-docs-theme-scope": "",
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
