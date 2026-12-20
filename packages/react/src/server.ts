import { navigationChrome } from "./navigation-chrome.js"
import { SelectorHover } from "./selector-hover.js"
import { resolveTheme, type SiteThemeChrome, type ThemeConfig } from "@docs-sdk-dev/core/theme"
import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
import { ProductMenu } from "./product-menu.js"
import { ThemeControlsProvider } from "./theme-controls.js"
import {
  Children,
  createElement,
  Fragment,
  lazy,
  Suspense,
  type ComponentType,
  type ReactNode,
} from "react"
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
  planNavigationChrome,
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
import { PresentationRegion, type PresentationRenderOptions } from "./presentation.js"
import { resolvePresentationLayout } from "@docs-sdk-dev/web/document"
import type { PresentationRegion as PresentationRegionName } from "@docs-sdk-dev/reader"
import {
  ArticleNeighbors,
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

const LayoutAppearance = lazy(async () => ({
  default: (await import("./layout-appearance.js")).LayoutAppearance,
}))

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
  supplement,
  actions,
}: {
  items: readonly OutlineItem[]
  label: string
  supplement?: ReactNode
  actions: ReactNode
}) {
  if (!items.length && !actions && !supplement) return null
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
    { className: "islands-compact-outline", "data-docs-compact-outline": "" },
    createElement(
      "summary",
      { "data-docs-outline-label": label },
      icon("M2 4h12M2 8h8M2 12h4"),
      createElement(
        "span",
        { className: "islands-outline-title" },
        createElement("span", { "data-docs-compact-outline-label": "" }, label),
      ),
      icon("m4 6 4 4 4-4"),
    ),
    createElement(
      "nav",
      { id: "docs-compact-outline-panel", "aria-label": label },
      items.length > 0 &&
        createElement(
          "div",
          { "data-docs-toc": "", "data-docs-outline-range": items.length > 1 ? "" : undefined },
          links,
        ),
      supplement,
      actions && createElement("div", { className: "outline-actions" }, actions),
    ),
  )
}

/** Drop outline entries of sections the Web shows through a presentation item, with their nested headings. */
function withoutSections(items: readonly OutlineItem[], sections: ReadonlySet<string>) {
  if (!sections.size) return items
  const kept: OutlineItem[] = []
  let hiddenLevel: number | undefined
  for (const item of items) {
    const level = "level" in item && typeof item.level === "number" ? item.level : 1
    if (hiddenLevel !== undefined && level > hiddenLevel) continue
    hiddenLevel = sections.has(item.anchor) ? level : undefined
    if (hiddenLevel === undefined) kept.push(item)
  }
  return kept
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
  chrome?: SiteThemeChrome
  navigationPreset?: ThemeConfig["navigationPreset"]
  /** Sidebar publication size. Omit to preserve framework defaults. */
  sidebarMode?: "all" | "section" | "window" | "auto"
  /** Site-wide presentation item settings, as in `site.theme.presentation`. */
  presentation?: ThemeConfig["presentation"]
  /**
   * Host theme settings, as in `site.theme`, resolved above the theme's own `tokens`. The page writes its token CSS
   * when the theme brings tokens or these settings are set. Pass false when the host writes all token CSS itself.
   */
  themeConfig?: ThemeConfig | false
  reading?: Readonly<Record<string, string>>
  quickstart?: ReactNode
  headerActions?: ReactNode
  outlineActions?: ReactNode
  islands?: ReactNode
  footer?: ReactNode
  footerAppearance?: ReactNode
  /** Mount the Islands appearance selector in the right rail, drawer or article fallback. */
  appearance?: "outline"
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
  chrome,
  navigationPreset,
  presentation: sitePresentation,
  reading,
  quickstart,
  headerActions,
  outlineActions,
  sidebarMode,
  islands,
  footer,
  footerAppearance,
  appearance: appearancePlacement,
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
  const presentation = resolvePresentationLayout(document, {
    layers: [theme.presentation?.items, sitePresentation?.items],
    renderers: Object.keys(theme.presentation?.renderers ?? {}),
  })
  const outline =
    !toc || (native && !document.nativeView?.semantic)
      ? []
      : withoutSections(page.outline, presentation.replaced)
  const rendererProfile = profile ?? documentRendererProfile(document)
  const windowSize =
    navigation.groups.reduce((count, group) => count + group.items.length, 0) > 100 ? 20 : undefined
  const sidebarWindowSize =
    sidebarMode === "window"
      ? 20
      : sidebarMode === undefined || sidebarMode === "auto"
        ? windowSize
        : undefined
  const locale = page.locale ?? document.identity.dimensions.locale ?? "en"
  const base = page.basePath ?? page.resourceBase
  const Layout = pageLayout(page, theme, surface)
  const hostIslandsShell =
    surface === "page" &&
    nativeLayout !== false &&
    isDefaultDocsLayout(Layout) &&
    articleAttributes?.["data-docs-site-shell"] === undefined
  const islandsSite = hostIslandsShell && !!articleAttributes
  const headerSearch =
    searchInLayout && search
      ? createElement("div", { "data-docs-header-search-fallback": "" }, search)
      : search
  const layoutSearch = () =>
    search && createElement("div", { "data-docs-layout-search": "" }, search)
  const plan = planNavigationChrome(
    navigation,
    document.key,
    sidebarSetting,
    chrome,
    navigationPreset ?? theme.navigationPreset ?? (dimensionControls ? undefined : "products"),
  )
  const { placed, composition, brandLabel, productScope } = plan
  const products = surface === "page" && isStaticRegion(Layout) ? plan.products : undefined
  const showSidebar =
    !dimensionControls ||
    (sidebarSetting !== false &&
      theme.Sidebar !== null &&
      (navigationPreset === "sidebar" ||
        theme.navigationPreset === "sidebar" ||
        chrome?.selectors?.length ||
        composition.primary ||
        composition.brand ||
        composition.actions ||
        composition.before ||
        composition.after ||
        chrome?.header === "hidden" ||
        products ||
        plan.sidebarView?.nodes.length ||
        theme.Sidebar ||
        Object.keys(theme.slots ?? {}).some((name) => name.startsWith("navigation."))))
  const docked =
    hostIslandsShell &&
    sidebarSetting !== false &&
    nativeLayout !== "full" &&
    nativeLayout !== "home" &&
    theme.Sidebar !== null &&
    (chrome?.header === "hidden" ||
      (chrome?.header !== "top" &&
        !!(composition.brand || composition.primary || composition.actions)))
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
      label:
        brandLabel ??
        (productScope
          ? fill(labels.productNavigation, { name: products.product.title })
          : products.product.title),
      semantic: !!productScope,
      mobileLabel:
        brandLabel ??
        (productScope
          ? fill(labels.productNavigation, { name: "" }).trim()
          : labels.primaryNavigation),
      mobile,
      brand: mobile
        ? undefined
        : { href: mountNavigationRoute(base, "/"), title: siteTitle, compact: products.prefix },
    })
  const productSections = (mobile: boolean, vertical = false) =>
    products && (products.sections.length || mobile)
      ? createElement(
          "nav",
          {
            hidden: !products.sections.length || undefined,
            "aria-label": labels.documentationSections,
            className: vertical
              ? "docs-sidebar-sections"
              : mobile
                ? "docs-mobile-sections"
                : "docs-product-sections",
            ...(vertical
              ? { "data-docs-nav": mobile ? undefined : "sidebar-sections" }
              : mobile
                ? {}
                : docsChrome.primaryNavigation),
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
  const sidebar = plan.sidebarView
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
  const regionProps = { document, navigation, locale, labels, siteTitle, dimensionControls }
  const { compose, navigationView } = navigationChrome(
    plan,
    regionProps,
    theme,
    Link,
    icon,
    reading ?? page.contextSnapshot?.values ?? document.identity.dimensions,
    { search: headerSearch, repository: headerActions, quickstart },
  )
  const region = { ...regionProps, navigationView }
  const primaryNavigation = () => {
    if (composition.primary) return compose("primary")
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
    if (dimensionControls || navigation.sections.length === 0) return null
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
  const presentationOptions: PresentationRenderOptions = {
    document,
    locale,
    labels,
    renderers: theme.presentation?.renderers,
    section: (id) => {
      const section = document.sections.find((candidate) => candidate.id === id)
      return (
        section &&
        createElement(
          "div",
          { "data-docs-presentation-section": id },
          sectionContent({ ...document, sections: [{ ...section, title: undefined }] }),
        )
      )
    },
  }
  const presentationRegion = (
    region: PresentationRegionName | "content",
    items = region === "content" ? presentation.trailing : presentation.region(region),
  ) =>
    createElement(PresentationRegion, { key: region, region, items, options: presentationOptions })
  // Body sections in reading order, with content items placed between them. Replaced sections appear only
  // through their items on the Web.
  const semantic = () => {
    const sections = document.sections.filter((section) => !presentation.replaced.has(section.id))
    const runs: { sections: typeof sections; before: ReactNode; after: ReactNode }[] = []
    for (const section of sections) {
      const before = presentation.around(section.id, "before")
      const after = presentation.around(section.id, "after")
      const current = runs.at(-1)
      if (current && !before.length && !current.after) current.sections.push(section)
      else
        runs.push({
          sections: [section],
          before: before.length ? presentationRegion("content", before) : null,
          after: null,
        })
      if (after.length) runs.at(-1)!.after = presentationRegion("content", after)
    }
    if (runs.length <= 1 && !runs[0]?.before && !runs[0]?.after && !presentation.trailing.length)
      return sectionContent(
        sections.length === document.sections.length ? document : { ...document, sections },
      )
    return createElement(
      Fragment,
      null,
      runs.map((run, index) =>
        createElement(
          Fragment,
          { key: index },
          run.before,
          sectionContent({ ...document, sections: run.sections }),
          run.after,
        ),
      ),
      presentationRegion("content"),
    )
  }
  const sectionContent = (document: typeof page.document) =>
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
  const adjacent = {
    navigation: products?.state ?? sidebar ?? navigation,
    link: Link,
    previousLabel: labels.previousPage,
    nextLabel: labels.nextPage,
  }
  const home = document.presentation?.layout === "home"
  const homeActions = home ? (document.presentation?.actions ?? []) : []
  const articleHeader = () =>
    slot(
      "ArticleHeader",
      home
        ? createElement(
            "header",
            { className: "hero" },
            createElement("h1", null, siteTitle),
            document.description && createElement("p", { className: "lead" }, document.description),
            presentationRegion("article.header"),
            homeActions.length > 0 &&
              createElement(
                "div",
                { className: "actions" },
                homeActions.map(({ href, text }, index) =>
                  createElement(
                    "a",
                    {
                      key: index,
                      className: "action",
                      "data-primary": index === 0 ? "" : undefined,
                      href: mountNavigationRoute(base, href),
                    },
                    text,
                  ),
                ),
              ),
          )
        : createElement(
            "header",
            docsChrome.articleHeading,
            createElement(
              "div",
              docsChrome.articleTitle,
              createElement(Document.Title, { document }),
              islandsSite && createElement(ArticleNeighbors, adjacent),
            ),
            createElement(Document.Description, {
              document,
              className: docsChrome.articleDescription.className,
            }),
            presentationRegion("article.header"),
          ),
    )
  const pagination = () =>
    slot(
      "Pagination",
      createElement(AdjacentPages, {
        ...adjacent,
        islands: islandsSite,
        label: labels.pagination,
      }),
    )
  const defaultOutline =
    surface === "page" &&
    nativeLayout !== "full" &&
    isStaticRegion(Layout) &&
    !theme.Outline &&
    document.presentation?.layout !== "home"
  const layoutAppearance = hostIslandsShell && appearancePlacement === "outline"
  const appearanceDrawer =
    showSidebar && sidebarSetting !== false && nativeLayout !== "full" && theme.Sidebar !== null
  const appearanceSlot = (
    position: "header" | "drawer" | "sidebar" | "outline" | "article-end",
  ) => {
    if (!islandsSite && !layoutAppearance) return null
    const inline =
      layoutAppearance &&
      (position === "outline" || position === "drawer" || position === "article-end")
    if (!islandsSite && !inline) return null
    return createElement(
      "div",
      {
        "data-docs-appearance-location": position,
        style: { display: "var(--docs-appearance-slot-display,contents)" },
      },
      inline &&
        createElement(
          Suspense,
          { fallback: null },
          createElement(LayoutAppearance, {
            location: position,
            outline: defaultOutline,
            drawer: Boolean(appearanceDrawer),
          }),
        ),
    )
  }
  const actions = showOutlineActions
    ? namedSlot("outline.actions", slot("OutlineActions", outlineActions))
    : null
  const hasRail = nativeLayout !== "full" && document.presentation?.layout !== "home"
  // Supplemental items sit between the table of contents and its actions.
  const hasOutlineAfter =
    presentation.region("outline.after").length > 0 || !!theme.slots?.["outline.after"]
  const hasSupplement = hasOutlineAfter || presentation.region("outline.before").length > 0
  const supplement = (compact = false) =>
    (compact ? hasSupplement : hasOutlineAfter) &&
    createElement(
      "div",
      { className: "outline-supplement", "data-docs-outline-supplement": "" },
      compact && presentationRegion("outline.before"),
      namedSlot("outline.after", presentationRegion("outline.after")),
    )
  const compact = () =>
    namedSlot(
      "outline.compact",
      createElement(CompactOutline, {
        items: hasRail ? outline : [],
        label: labels.onThisPage,
        supplement: supplement(true),
        actions,
      }),
    )
  const desktopOutline = () => {
    if (islandsSite && !hasRail && (actions || hasSupplement))
      return createElement(
        "div",
        { ...docsChrome.outlineRail, style: { display: "contents" } },
        compact(),
      )
    const singleStatic =
      islandsSite &&
      outline.length === 1 &&
      !document.sections.some((section) =>
        section.artifacts.some((artifact) => artifact.html.includes("data-docs-when=")),
      )
    const contents = createElement(TableOfContents, {
      items: singleStatic ? [] : outline,
      rail: defaultOutline,
      label: labels.onThisPage,
      supplement: supplement(),
      actions,
    })
    const regions = createElement(
      Fragment,
      null,
      namedSlot("outline.before", presentationRegion("outline.before")),
      compose("outline"),
      contents,
    )
    return defaultOutline &&
      (layoutAppearance ||
        outline.length ||
        composition.outline ||
        actions ||
        hasSupplement ||
        theme.slots?.["outline.compact"] ||
        theme.slots?.["outline.before"] ||
        theme.slots?.["outline.after"] ||
        theme.slots?.["outline.actions"])
      ? createElement(
          "div",
          docsChrome.outlineRail,
          hostIslandsShell && compact(),
          regions,
          appearanceSlot("outline"),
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
          !dimensionControls &&
            createElement(EditionNavigation, {
              editions: navigation.editions,
              switchers: navigation.switchers,
              link: Link,
              text: editionTextFor(labels),
            }),
        ),
      ),
    )
  const integrated = islandsSite && dimensionControls && (chrome?.selectors?.length || products)
  const automaticControls = (placement: "header" | "drawer") => {
    const controls = dimensionControls?.(placement)
    if (Children.toArray(controls).length) return controls
    return dimensionControls?.("navigation.filters")
  }
  const headerDimensions =
    (integrated || theme.slots?.["header.dimensions"]) &&
    createElement(
      "div",
      {
        className: "docs-header-dimensions",
        style: { display: "var(--docs-dimension-stack-display,contents)" },
      },
      createElement(
        "div",
        { className: "docs-header-preferences", "data-docs-nav": "header-preferences" },
        namedSlot("header.dimensions", integrated ? automaticControls("header") : null),
      ),
    )
  const drawerFilters = integrated
    ? createElement(
        "div",
        {
          className: "docs-drawer-dimensions",
          style: { display: "var(--docs-dimension-stack-display,contents)" },
        },
        automaticControls("drawer"),
      )
    : hostIslandsShell && dimensionControls && theme.slots?.["navigation.filters"] === undefined
      ? filters("drawer-filters")
      : null
  const sidebarRail = (children: ReactNode) =>
    hostIslandsShell && sidebarSetting !== false && nativeLayout !== "full"
      ? createElement("div", { className: "ui-sidebar-rail" }, children)
      : children
  const renderHeader = () =>
    slot(
      "Header",
      createElement(
        "header",
        {
          ...docsChrome.header,
          className: docsChrome.header.className + (docked ? " docs-docked" : ""),
        },
        namedSlot("header.start"),
        namedSlot("brand.before"),
        products
          ? productMenu(false)
          : createElement(Link, { ...docsChrome.brand, children: siteTitle }),
        namedSlot("brand.after"),
        compose("brand"),
        namedSlot("header.navigation", primaryNavigation()),
        (composition.actions ||
          quickstart ||
          preferences.length > 0 ||
          headerSearch ||
          headerActions ||
          islandsSite ||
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
                !placed.has("quickstart") && quickstart,
                headerDimensions,
                !placed.has("search") && headerSearch,
                !placed.has("repository") && headerActions,
                compose("actions"),
              ),
            ),
            appearanceSlot("header"),
          ),
        access && createElement(DocsAccess, { ...access, labels, theme }),
      ),
    )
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
                    docked
                      ? createElement("div", { className: "docs-mobile-bar-space" })
                      : renderHeader(),
            search: surface === "embedded" ? () => search : searchInLayout ? layoutSearch : empty,
            footer: () =>
              slot(
                "Footer",
                footerAppearance !== undefined || theme.slots?.["footer.appearance"] !== undefined
                  ? createElement(
                      "footer",
                      docsChrome.footer,
                      footer,
                      namedSlot("footer.appearance", footerAppearance),
                    )
                  : footer,
              ),
            pagination,
            content,
            articleHeader,
            article: () =>
              createElement(
                "main",
                {
                  ...articleAttributes,
                  "data-docs-search-product": islandsSite ? productScope?.product.id : undefined,
                  "data-docs-search-product-title": islandsSite
                    ? productScope?.product.title
                    : undefined,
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
                      reading: () => compose("article"),
                      pagination,
                      before: () => presentationRegion("article.before"),
                      after: () => presentationRegion("article.after"),
                    },
                  }),
                  islandsSite &&
                    !hasRail &&
                    (actions || hasSupplement) &&
                    createElement(
                      "div",
                      { "data-docs-article-actions": "wide" },
                      supplement(true),
                      actions && createElement("div", { className: "outline-actions" }, actions),
                    ),
                  appearanceSlot("article-end"),
                ),
              ),
            navigation: () =>
              !showSidebar
                ? null
                : slot(
                    "Sidebar",
                    sidebarRail(
                      createElement(
                        Fragment,
                        null,
                        docked && renderHeader(),
                        namedSlot("navigation.before"),
                        (!integrated || theme.slots?.["navigation.filters"]) &&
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
                                ? { state: sidebar }
                                : {
                                    grouped: islandsSite,
                                    sections:
                                      dimensionControls && navigationPreset !== "sidebar"
                                        ? []
                                        : navigation.sections,
                                  }),
                            link: Link,
                            windowSize: sidebarWindowSize,
                            collapseInactive:
                              sidebarMode === "section" || sidebarWindowSize !== undefined,
                            icon,
                            mobile: surface === "page",
                            desktopContent: (children) =>
                              namedSlot(
                                "navigation.desktop",
                                createElement(Fragment, null, children, compose("after")),
                              ),
                            mobileContent: (children) => namedSlot("navigation.mobile", children),
                            desktopBefore: createElement(
                              Fragment,
                              null,
                              compose("before"),
                              chrome?.sections === "vertical" && productSections(false, true),
                            ),
                            desktopAfter: appearanceSlot("sidebar"),
                            mobileAfter: createElement(
                              Fragment,
                              null,
                              compose("after", true),
                              !layoutAppearance && appearanceSlot("drawer"),
                            ),
                            mobileIntro: createElement(
                              Fragment,
                              null,
                              layoutAppearance && appearanceSlot("drawer"),
                              productSections(true),
                              !islandsSite && productMenu(true),
                              createElement(
                                "div",
                                { className: "docs-mobile-switchers" },
                                islandsSite && !docked && productMenu(true),
                                compose("brand", true),
                                compose("primary", true),
                                compose("actions", true),
                                compose("before", true),
                                namedSlot("navigation.drawer", drawerFilters),
                                preferences.length > 0 &&
                                  createElement(SidebarPreferences, {
                                    placement: "drawer",
                                    preferences,
                                  }),
                              ),
                              chrome?.sections === "vertical" && productSections(true, true),
                            ),
                          }),
                        namedSlot("navigation.after"),
                      ),
                    ),
                  ),

            outline: nativeLayout === "full" && !(islandsSite && actions) ? empty : desktopOutline,
          },
        })
  const shell = createElement(
    "div",
    {
      className: nativeLayout === false ? undefined : "docs-ui-panel",
      "data-docs-page": "",
      "data-docs-islands-shell": hostIslandsShell ? "" : undefined,
      "data-docs-renderer": "react",
      "data-docs-theme-scope":
        islandsSite || articleAttributes?.["data-docs-site-shell"] !== undefined ? undefined : "",
      lang: locale,
      ...(native && { [nativeViewAnchorContractAttribute]: nativeViewAnchorContract(document) }),
    },
    body,
    hostIslandsShell && !islandsSite && createElement(SelectorHover),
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
    product: productScope && { id: productScope.product.id, title: productScope.product.title },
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

/** Token CSS for the theme's tokens below the host settings, or nothing when the host keeps the defaults. */
function pageTokenStyles(
  theme: ReactDocsTheme,
  config: ThemeConfig | false | undefined,
): string | undefined {
  if (config === false || (config === undefined && theme.tokens === undefined)) return
  if (config?.cssMode === "replace" || config?.cssMode === "none") return
  return themeTokenStyles(resolveTheme(config, theme.tokens))
}

/** Render the active language labels supplied with an already presented page. */
export function PreparedDocsPage({
  page,
  theme = uiSdkTheme,
  siteTitle = "Documentation",
  surface = "page",
  themeConfig,
  ...options
}: Omit<PageOptions, "labels">): ReactNode {
  const tokens = pageTokenStyles(theme, themeConfig)
  const rendered = preparedDocsPage({ page, theme, siteTitle, surface, ...options })
  // Inline and unhoisted so client navigation to a page without these tokens removes them.
  return tokens
    ? createElement(
        Fragment,
        null,
        createElement("style", { "data-docs-theme-tokens": "" }, tokens),
        rendered,
      )
    : rendered
}

function preparedDocsPage({
  page,
  theme,
  siteTitle,
  surface,
  ...options
}: Omit<PageOptions, "labels" | "themeConfig"> &
  Required<Pick<PageOptions, "theme" | "siteTitle" | "surface">>): ReactNode {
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
