import { composeThemes } from "@docs-sdk-dev/solid/theme"
import { navigationPresentation } from "@docs-sdk-dev/web/navigation"
import { createNavigationRenderer } from "./render-navigation.tsx"
import {
  privatePageHistoryScript,
  pageContextAttributes,
  resolvePageState,
} from "./render-page-state.ts"
import { createArtifactRenderer } from "./render-artifacts.tsx"
import { dimensionValueIds } from "@docs-sdk-dev/reader"
import { selectContextProjection } from "@docs-sdk-dev/reader"
import { SearchTriggerContent } from "./search-trigger.tsx"
import { escapeAttribute, nativeHeadAdditions } from "./render-html.ts"

export { scrollableTables } from "./render-html.ts"
import { metadataHtml } from "@docs-sdk-dev/web/metadata"
import { nonPublicMetadata, resolveMetadata } from "@docs-sdk-dev/core/metadata"
import { planIslands } from "./island-plan.ts"
import { githubMark, siteDocumentLinks } from "./document-links.ts"
import { planPageResources } from "./page-resources.ts"
import { sidebarScrollScript } from "./sidebar-scroll.ts"
import { productNavigation } from "@docs-sdk-dev/web/navigation"
import {
  docsChrome,
  hasChangingShellSlots,
  isStaticRegion,
  type ThemeSlot,
} from "@docs-sdk-dev/web/theme"
import { appearanceScript } from "@docs-sdk-dev/web/appearance"
import {
  documentRendererProfile,
  nativeViewAnchorContractAttribute,
} from "@docs-sdk-dev/web/renderers"
import { checkRenderedDocumentAnchors } from "@docs-sdk-dev/web/content-anchors"
import { outlineLayout, type OutlineLayout } from "@docs-sdk-dev/web/document"
import { anchorHref } from "@docs-sdk-dev/web/anchor-navigation"
import { firstDirectoryRoute as firstRoute } from "@docs-sdk-dev/web/navigation"
import { DocumentSectionFrame } from "@docs-sdk-dev/solid/render"
import { Document as DocumentParts } from "@docs-sdk-dev/solid/document"
import {
  Breadcrumb,
  NavigationTree,
  Pagination as PageNavigation,
  createNavigationBehavior,
} from "@docs-sdk-dev/solid/navigation"
import { DimensionOption as EditionPart } from "@docs-sdk-dev/solid/context"
import { OutlineLink } from "@docs-sdk-dev/solid/outline"
import { semanticOutline } from "@docs-sdk-dev/reader"
import { dynamic, NoHydration, renderToString, ssr, type JSX } from "@solidjs/web"
import { DocsError, type Document } from "@docs-sdk-dev/core"
import { editionParts, scopeBreadcrumbs } from "@docs-sdk-dev/core"
import { type NavigationItem } from "@docs-sdk-dev/reader"
import baseTheme, { localLayout, localPage, scopedThemes } from "virtual:docs-theme"
import { createScopedThemes, scopedStylesheets, scopedTokenStyles } from "./scoped-themes.ts"
import DefaultPageLayout from "./registry/layout.tsx"
import { uiSdkTheme, themeRenderers, type ThemeRegionProps } from "@docs-sdk-dev/solid/theme"
import type { SitePageRenderInput } from "@docs-sdk-dev/node/internal/site-build"
import { editionTextFor as editionText, fill } from "@docs-sdk-dev/web/labels"
import { AccessLink, DocsAccess } from "@docs-sdk-dev/solid/access"
import { AccessSearch } from "./auth.tsx"
import { type ContextSnapshot } from "@docs-sdk-dev/web/context-bridge"
export { loadPersistenceModules } from "virtual:docs-persistence"
import { nativePage, renderNativeView } from "virtual:docs-native-renderer"

export const nativeThemeTokens = baseTheme.tokens
export const nativeThemeAnnotator = baseTheme.annotateCode
const themeFor = createScopedThemes(baseTheme, scopedThemes, composeThemes)

const homePages = new WeakMap<readonly Document[], Document | null>()

/**
 * Render one page under the site's title. With `site.root` (the validated site URL without a trailing slash), the head
 * names the page's canonical URL and its locale editions as hreflang alternates; both must be absolute, so they are
 * omitted without it.
 */
export function htmlPage(...args: Parameters<typeof defaultHtmlPage>): string {
  if (!localPage) return defaultHtmlPage(...args)
  const [document, documents, revision, assets, site] = args
  return localPage({
    document,
    documents,
    revision,
    assets: {
      ...assets,
      styles: assets.styles.filter((href) => assets.featureStyles?.[href] !== "theme"),
    },
    site,
    renderDefault: () => defaultHtmlPage(...args),
  })
}

function defaultHtmlPage(
  inputDocument: Document,
  documents: Document[],
  revision: string,
  assets: SitePageRenderInput["assets"],
  site: SitePageRenderInput["site"],
  snapshot?: ContextSnapshot,
) {
  const auth = site.auth
  const {
    canonicalDocument,
    document,
    editionModel,
    dimensionState,
    dimensionRequest,
    reading,
    applicable,
    contextPage,
    localeKey,
    pageLocale,
    lang,
    direction,
    labels,
    clientLabels,
    navigation,
    outline,
  } = resolvePageState(inputDocument, documents, site, snapshot)
  const group = navigationPresentation(navigation.views, canonicalDocument.key)
  const toc = document.presentation?.toc ?? group.toc ?? true
  const showOutlineActions = document.presentation?.outlineActions ?? group.outlineActions ?? true
  const sidebarSetting = document.presentation?.sidebar ?? group.sidebar
  const scopedTheme = themeFor(canonicalDocument, group.theme)
  const theme = scopedTheme ? { ...baseTheme, ...scopedTheme.theme } : baseTheme
  const scopedStyles = scopedTokenStyles(scopedTheme, assets.themeConfig)
  const agentIndexHref = auth?.dynamic ? "/api/docs/llms.txt" : "/llms.txt"
  const manifestHref = auth?.dynamic ? "/api/docs/manifest" : "/manifest.json"
  const viewState = (name: string) => {
    const model = navigation.views?.[name]
    return model && createNavigationBehavior(model, document.key)
  }
  const sidebarView = sidebarSetting === false ? undefined : viewState(sidebarSetting ?? "sidebar")
  const headerView = viewState("header")
  const productsView = navigation.views?.products
  const products = productsView && productNavigation(productsView, document.key)
  const editionState = editionModel.state(document, reading)
  const editionLabels = editionText(labels)
  const editions = editionParts(editionState, editionLabels, site.dimensions)
  const manifest = site.dimensionManifest
  const runtime = manifest && editionModel.runtime
  const identity = document.identity
  const localeAxis = site.editions?.axes?.[localeKey]
  const headerLanguages =
    localeAxis?.kind !== "preference"
      ? manifest
        ? (dimensionState.available[localeKey] ?? [])
        : dimensionValueIds(localeAxis?.values ?? site.editions?.locales ?? [])
      : []
  const languageControl = (placement: string) => {
    const mobile = placement === "drawer"
    const entry = documents[0]
    const current = pageLocale ?? localeAxis?.default ?? lang
    const routeIn = (page: Document, value: string) => {
      const choice = editionModel.switch(page, localeKey, value, reading)
      return choice.via === "fallback" ? undefined : choice.route
    }
    const choices = headerLanguages.flatMap((value) => {
      const route =
        value === current
          ? document.route
          : (routeIn(document, value) ??
            (entry && routeIn(entry, value)) ??
            documents.find((page) => page.identity.dimensions[localeKey] === value)?.route)
      return route ? [{ value, route, label: editionLabels.value("locale", value) }] : []
    })
    return (
      choices.length > 1 && (
        <div
          class="docs-header-menu docs-language-picker"
          data-docs-nav={placement === "header" ? "language" : undefined}
          data-docs-language-menu
        >
          {mobile && <p class="docs-mobile-menu-label">{labels.editionLocale}</p>}
          <details
            data-docs-header-menu={mobile ? "drawer" : ""}
            data-docs-reading-choice={localeKey}
          >
            <summary class="docs-header-menu-trigger" aria-label={labels.editionLocale}>
              {editionLabels.value("locale", current)}
            </summary>
            <nav class="docs-header-menu-panel" aria-label={labels.editionLocale}>
              {choices.map(({ value, route, label }) => (
                <a
                  class="docs-header-menu-link"
                  href={route}
                  lang={value}
                  hreflang={value}
                  data-docs-choice={value}
                  aria-current={value === current ? "true" : undefined}
                >
                  {label}
                </a>
              ))}
            </nav>
          </details>
        </div>
      )
    )
  }
  const editionControl = (name: string) => {
    const index = editionState.dimensions.findIndex((dimension) => dimension.dimension === name)
    const parts = editions.dimensions[index]
    if (!parts) return null
    return (
      <nav
        {...parts.attrs}
        data-docs-switcher={name}
        data-docs-kind="edition"
        class={fumadocs ? "edition-dimension" : undefined}
      >
        <span>{parts.label}</span>
        <ul>
          {parts.choices.map((choice, i) => (
            <li>
              <EditionPart
                part={{
                  ...choice,
                  attrs: {
                    ...choice.attrs,
                    "data-docs-choice": editionState.dimensions[index]!.choices[i]!.value,
                  },
                }}
              />
            </li>
          ))}
        </ul>
      </nav>
    )
  }
  const dimensionControls = (placement: string, name?: string) => {
    if (!name && placement !== "navigation.filters") return null
    const requested = name
      ? [name]
      : [
          ...new Set([
            ...dimensionState.definitions.map((axis) => axis.name),
            ...editionState.dimensions.map((dimension) => dimension.dimension),
          ]),
        ]
    return requested.map((dimension) => {
      const axis = dimensionState.definitions.find((axis) => axis.name === dimension)
      if (!axis) return editionControl(dimension)
      if (axis.kind === "edition") {
        if (
          axis.name === localeKey &&
          (placement === "header" || placement === "drawer") &&
          headerLanguages.length
        )
          return languageControl(placement)
        return editionControl(dimension)
      }
      if (!runtime) return null
      const mobile = placement === "drawer"
      const active = !!dimensionState.available[axis.name]?.length
      const label = axis.label ?? editionLabels.dimension(axis.name)
      const choices = runtime.choices(identity, axis.name, dimensionRequest)
      const valueLabel = (value: string) => axis.presentation?.valueLabels?.[value] ?? value
      return (
        <nav
          hidden={!active}
          data-slot="edition-dimension"
          class={
            placement === "header" || mobile
              ? "docs-reading-preference docs-header-select"
              : "docs-reading-preference"
          }
          data-docs-kind="preference"
          data-docs-switcher={axis.name}
          data-docs-preference-placement={mobile ? "drawer" : placement}
          data-dimension={axis.name}
          aria-label={label}
        >
          {(placement !== "header" || mobile) && (
            <span class={mobile ? "docs-mobile-menu-label" : undefined}>{label}</span>
          )}
          <ul class="docs-preference-fallback">
            {choices
              .filter((choice) => choice.current)
              .map((choice) => (
                <li>
                  <span
                    data-slot="edition-choice"
                    data-unavailable={choice.available ? undefined : ""}
                  >
                    {valueLabel(choice.value)}
                  </span>
                </li>
              ))}
          </ul>
        </nav>
      )
    })
  }
  // Every page carries its navigation, so listing every page on every page makes a site grow with its page count
  // squared. With sidebar "section", as in Lenso Docs, a page lists only its own section and path in full.
  const windowed =
    site.sidebar === "window" ||
    (site.sidebar === "auto" &&
      navigation.groups.reduce((total, group) => total + group.items.length, 0) > 100)
  const compact = site.sidebar === "section" || windowed
  // A page with layout: home in its frontmatter opens the site: the site's name, the page's description as the lead,
  // its actions, then its content. Everything it shows is also in the page's Markdown, except the actions' links.
  const profile = documentRendererProfile(document)
  const renderers = themeRenderers(theme, profile)
  const native = auth?.dynamic ? undefined : nativePage(document)
  const full = (native?.view.layout ?? document.presentation?.layout) === "full"
  const bare = native?.view.layout === false
  const themeLayout = full ? theme.FullLayout : theme.Layout
  const customLayout =
    native?.view.layout === "custom"
      ? native.page.Layout
      : isStaticRegion(themeLayout)
        ? undefined
        : themeLayout
  const home = document.presentation?.layout === "home"
  const actions = home ? (document.presentation?.actions ?? []) : []
  const { edit, repository } = siteDocumentLinks(document, site)
  // The navigation label of the page's scope; pages outside the navigation, such as the 404 page, show none.
  const scope = navigation.groups.find((group) => group.scope === document.identity.scope)?.label
  const fumadocs = assets.theme?.skin === "fumadocs"
  const pageResources = planPageResources(document, assets, {
    native: native?.view,
    customRenderers: !!(
      localPage ||
      customLayout ||
      renderers ||
      theme.islandPreviews ||
      theme.Header ||
      theme.Sidebar ||
      theme.Outline ||
      theme.OutlineActions ||
      theme.Footer ||
      theme.ArticleHeader ||
      theme.Pagination ||
      theme.ExampleStatus
    ),
    restricted: !!auth?.dynamic,
    inlineExamples: fumadocs,
  })
  const resourcePlan = pageResources.islands
  const uiSdk = !fumadocs
  const mobileSwitchers = () =>
    uiSdk && (
      <div class="docs-mobile-switchers">
        {productBrand(true)}
        <Slot name="navigation.drawer" />
      </div>
    )
  const {
    groups,
    railNavigation,
    navigationTree,
    productSections,
    scopedRail,
    siblings,
    activeNode,
    activeSection,
  } = createNavigationRenderer({
    navigation,
    outline,
    labels,
    sidebar: site.sidebar,
    sidebarView,
    products,
    compact,
    windowed,
    fumadocs,
    uiSdk,
    home,
    mobileSwitchers,
  })
  const fallback = (props: ThemeRegionProps) => <>{props.children}</>
  const empty = () => null
  const regionComponent = (component: typeof theme.Header) =>
    component === null ? empty : (component ?? fallback)
  const Slot = (props: { name: ThemeSlot; children?: JSX.Element }) => {
    const Region = dynamic(() => regionComponent(theme.slots?.[props.name]))
    return <Region {...region}>{props.children ?? null}</Region>
  }
  const Header = regionComponent(theme.Header)
  const Sidebar = regionComponent(theme.Sidebar)
  const Outline = regionComponent(theme.Outline)
  const OutlineActions = regionComponent(theme.OutlineActions)
  const Footer = regionComponent(theme.Footer)
  const ArticleHeader = regionComponent(theme.ArticleHeader)
  const Pagination = regionComponent(theme.Pagination)
  const appearance = assets.theme?.appearance ?? "system"
  const region = {
    dimensionControls,
    document,
    navigation,
    siteTitle: site.title,
    locale: lang,
    labels,
  }
  const builtIn = fumadocs || uiSdk
  const sidebarIcon = () => (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
    >
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M9 3v18" />
    </svg>
  )
  const sectionPicker = (desktop: boolean) =>
    !sidebarView &&
    scopedRail && (
      <div
        class={
          desktop
            ? "scope-switchers scope-header-switchers"
            : "scope-switchers scope-sidebar-switchers"
        }
        data-viewport={desktop ? "desktop" : "mobile"}
      >
        <details class="section-picker scope-dropdown scope-choice">
          <summary>
            <span
              class="fumadocs-scope-value"
              data-docs-nav={desktop ? "section-value" : "mobile-section-value"}
            >
              <span class="visually-hidden">{labels.documentationSections} </span>
              {activeSection?.label ?? labels.documentationNavigation}
            </span>
            <svg
              class="fumadocs-scope-chevron"
              aria-hidden="true"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            >
              <path d="m8 9 4-4 4 4m-8 6 4 4 4-4" />
            </svg>
          </summary>
          <nav
            aria-label={labels.documentationSections}
            data-docs-nav={desktop ? "sections" : "mobile-sections"}
          >
            {navigation.sections.map((section) => (
              <a href={firstRoute(section)} aria-current={section.active ? "true" : undefined}>
                {section.label}
              </a>
            ))}
          </nav>
        </details>
      </div>
    )
  const breadcrumbs = uiSdk
    ? []
    : sidebarView
      ? sidebarView.breadcrumbs
          .slice(0, -1)
          .map((node) => ({ scope: node.id, label: node.title, route: node.route }))
      : fumadocs
        ? scopeBreadcrumbs(navigation.sections).slice(scopedRail ? 1 : 0)
        : []
  if (document.identity.id === "index" && breadcrumbs.at(-1)?.scope === document.identity.scope)
    breadcrumbs.pop()
  const withinSection = (neighbor: NavigationItem | undefined) =>
    neighbor &&
    (!builtIn ||
      !activeSection ||
      navigation.groups.some(
        (group) =>
          (group.scope === activeSection.scope ||
            group.scope.startsWith(activeSection.scope + "/")) &&
          group.items.includes(neighbor),
      ))
      ? neighbor
      : undefined
  const previous = products
    ? products.state.previous
    : sidebarView
      ? sidebarView.previous
      : withinSection(navigation.previous)
  const next = products
    ? products.state.next
    : sidebarView
      ? sidebarView.next
      : withinSection(navigation.next)
  const useBuiltInStyles = assets.theme?.cssMode !== "replace"
  const searchLocales = Object.keys(site.search ?? {}).filter((locale) => locale !== "all")
  const searchControl = () =>
    auth?.dynamic ? (
      !auth.status && <AccessLink href="/api/docs/search-page" text={labels.search} />
    ) : (
      <div
        class={fumadocs ? "search topbar-controls" : "search"}
        data-docs-search
        data-docs-locale-dimension={localeKey === "locale" ? undefined : localeKey}
        data-docs-context={JSON.stringify(document.identity.dimensions)}
        data-docs-search-scope={fumadocs ? document.identity.scope : undefined}
        data-docs-search-product={products?.product.id}
        data-docs-search-product-title={products?.product.title}
        data-docs-search-locales={
          searchLocales.length > 1 ? JSON.stringify(searchLocales) : undefined
        }
        data-docs-search-index={
          site.search?.[lang] ??
          site.search?.all ??
          site.search?.[searchLocales[0]!] ??
          "/search/all/"
        }
        hidden={!assets.script || !useBuiltInStyles}
      >
        {assets.script && useBuiltInStyles && (
          <button
            type="button"
            class={fumadocs ? "search-trigger" : undefined}
            data-slot="dialog-trigger"
            aria-label={labels.search}
            disabled
          >
            <SearchTriggerContent
              search={labels.search}
              searchDocs={labels.searchDocs}
              skin={assets.theme?.skin}
            >
              {fumadocs && (
                <span
                  class="shortcut search-shortcut-placeholder"
                  data-slot="dialog-shortcut"
                  aria-hidden="true"
                >
                  <kbd>⌘</kbd>
                  <kbd>K</kbd>
                </span>
              )}
            </SearchTriggerContent>
          </button>
        )}
      </div>
    )
  if (!homePages.has(documents))
    homePages.set(documents, documents.find((page) => page.presentation?.layout === "home") ?? null)
  const homePage = homePages.get(documents)
  const quickstartActions: unknown =
    uiSdk && homePage?.presentation?.layout === "home" ? homePage.presentation.actions : undefined
  const quickstartHref =
    Array.isArray(quickstartActions) && typeof quickstartActions[0]?.href === "string"
      ? quickstartActions[0].href
      : undefined
  const productBrand = (mobile = false) =>
    products && (
      <div
        class="docs-header-menu docs-product-brand"
        data-docs-nav={mobile ? undefined : "product"}
      >
        {mobile && (
          <p class="docs-mobile-menu-label">
            {fill(labels.productNavigation, { name: "" }).trim()}
          </p>
        )}
        {!mobile && products.prefix && (
          <a
            class={docsChrome.brand.className}
            href={docsChrome.brand.href}
            data-docs-resume-product
          >
            {products.prefix}
          </a>
        )}
        <details
          data-docs-header-menu={mobile ? "drawer" : ""}
          data-docs-products-fallback
          data-docs-reading-choice="product"
        >
          <summary
            class="docs-header-menu-trigger"
            aria-label={fill(labels.productNavigation, { name: products.product.title })}
          >
            {!mobile && products.prefix
              ? products.product.title.slice(products.prefix.length + 1)
              : products.product.title}
          </summary>
          <div class="docs-header-menu-panel">
            {products.products.map((option) => (
              <a
                class="docs-header-menu-link"
                href={option.route}
                data-docs-product={option.id}
                data-docs-choice={option.id}
                aria-current={option.id === products.product.id ? "true" : undefined}
              >
                <strong>{option.title}</strong>
                {option.description && <small>{option.description}</small>}
              </a>
            ))}
          </div>
        </details>
      </div>
    )
  const headerContents = () => (
    <>
      <Slot name="header.start" />
      <Slot name="brand.before" />
      {products ? (
        <>
          {productBrand()}
          <a
            class={docsChrome.brand.className + " docs-mobile-brand"}
            href={docsChrome.brand.href}
            data-docs-mobile-resume-product
          >
            {site.title}
          </a>
        </>
      ) : (
        <a class={docsChrome.brand.className} href={docsChrome.brand.href}>
          {site.title}
        </a>
      )}
      <Slot name="brand.after" />
      {fumadocs && (
        <button
          type="button"
          class="rail-toggle fumadocs-sidebar-toggle"
          data-docs-rail-toggle
          hidden
          aria-label={labels.toggleSidebar}
          aria-controls="docs-sidebar"
          aria-expanded="true"
        >
          {sidebarIcon()}
        </button>
      )}
      {fumadocs && (
        <button
          type="button"
          class="drawer-toggle fumadocs-drawer-toggle"
          hidden
          aria-label={labels.menu}
          aria-haspopup="dialog"
          aria-controls="docs-fumadocs-drawer"
        >
          {sidebarIcon()}
        </button>
      )}
      {products ? (
        productSections(false)
      ) : headerView ? (
        <nav aria-label={labels.primaryNavigation} {...docsChrome.primaryNavigation}>
          <NavigationTree state={headerView} />
        </nav>
      ) : (
        !fumadocs && (
          <nav aria-label={labels.primaryNavigation} {...docsChrome.primaryNavigation}>
            {siblings(navigation.sections, activeNode, (section) => (
              <a aria-current={section.active ? "true" : undefined} href={firstRoute(section)}>
                {section.label}
              </a>
            ))}
          </nav>
        )
      )}
      {uiSdk ? (
        <div class={docsChrome.headerActions.className}>
          {quickstartHref && (
            <a class="ui-quickstart" href={quickstartHref}>
              {labels.quickstart}
            </a>
          )}
          <Slot name="header.end">
            {!customLayout && searchControl()}
            {repository && (
              <a
                class="ui-repository"
                href={repository}
                target="_blank"
                rel="noreferrer"
                aria-label="GitHub"
              >
                <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16">
                  <path fill="currentColor" fill-rule="evenodd" d={githubMark} />
                </svg>
              </a>
            )}
          </Slot>
        </div>
      ) : (
        <Slot name="header.end">{!customLayout && searchControl()}</Slot>
      )}
      {auth && !auth.status && <DocsAccess {...auth} theme={theme} labels={labels} />}

      {fumadocs && sectionPicker(true)}
    </>
  )
  const header = () => (
    <Header {...region}>
      <header
        class={fumadocs ? "topbar" : docsChrome.header.className}
        data-slot={docsChrome.header["data-slot"]}
      >
        {fumadocs ? <div class="topbar-inner">{headerContents()}</div> : headerContents()}
      </header>
    </Header>
  )
  const sidebar = () => (
    <Sidebar {...region}>
      <Slot name="navigation.before" />
      {filters()}
      {fumadocs ? (
        <div id="docs-fumadocs-sidebar" class="sidebar" data-slot="docs-sidebar">
          <div id="docs-sidebar">
            {railNavigation("sidebar-desktop nav-desktop")}
            <details class="sidebar-mobile nav-mobile" data-fumadocs-fallback>
              <summary>{labels.menu}</summary>
              <div class="sidebar-mobile-content drawer-content">
                {sectionPicker(false)}
                {railNavigation()}
              </div>
            </details>
          </div>
        </div>
      ) : (
        <nav data-slot="docs-sidebar" class="sidebar" aria-label={labels.documentationNavigation}>
          <div class="nav-desktop">{groups(true)}</div>
          <details class="nav-mobile">
            <summary>
              {uiSdk ? <span class="visually-hidden">{labels.menu}</span> : labels.menu}
            </summary>
            {groups(false)}
          </details>
          {uiSdk && assets.script && <script innerHTML={sidebarScrollScript}></script>}
        </nav>
      )}
      <Slot name="navigation.after" />
    </Sidebar>
  )
  const outlineLink = (item: (typeof outline)[number]) => <OutlineLink entry={item} />
  const grouped = (entries: readonly (typeof outline)[number][]) =>
    entries.some((entry) => "group" in entry && entry.group)
  function renderOutline(
    nodes: OutlineLayout[],
    link: typeof outlineLink = outlineLink,
  ): JSX.Element {
    return (
      <ul class="docs-outline-list">
        {nodes.map((node) =>
          "entry" in node ? (
            <li>
              {link(node.entry)}
              {node.children.length > 0 && renderOutline(node.children, link)}
            </li>
          ) : (
            <li>
              <span>{node.group}</span>
              {renderOutline(node.children, link)}
            </li>
          ),
        )}
      </ul>
    )
  }
  const conditionalOutline = document.sections.some((section) =>
    section.artifacts.some((artifact) => artifact.html.includes("data-docs-when=")),
  )
  const outlineLinks = () =>
    grouped(outline) ? renderOutline(outlineLayout(outline)) : outline.map(outlineLink)
  const publishedPage = site.dimensionManifest?.documents.find(({ key }) => key === document.key)
  const markdownHref =
    auth?.status || auth?.search || !applicable
      ? undefined
      : "/" +
        (selectContextProjection(
          publishedPage?.contextVariants ?? [],
          reading,
          publishedPage?.contextDefaults,
        )?.markdown ?? `content${document.route}index.md`)
  const agentLinks = () => (
    <>
      <a href={agentIndexHref}>llms.txt</a>
      <a href={manifestHref}>manifest.json</a>
      {markdownHref && <a href={markdownHref}>{labels.pageAsMarkdown}</a>}
    </>
  )
  const fumaHeadings =
    fumadocs && !home && toc
      ? semanticOutline(
          document,
          (document.outlineView === undefined ? site.outlineView : document.outlineView) ?? {
            depth: [2, 6],
          },
        )
      : []
  const fumaLinks = () => (
    <div class="fumadocs-toc-scroll">
      <div class="fumadocs-toc-list">
        {grouped(fumaHeadings) ? (
          renderOutline(outlineLayout(fumaHeadings), (heading) => (
            <a data-depth={heading.level} href={anchorHref(heading.anchor)}>
              {heading.text}
            </a>
          ))
        ) : (
          <ul>
            {fumaHeadings.map((heading) => (
              <li>
                <a data-depth={heading.level} href={anchorHref(heading.anchor)}>
                  {heading.text}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
  const editionList = editions.list
  const editionNavigation = () =>
    editionList ? (
      <div {...editions.root} class={fumadocs ? "edition-switchers" : undefined}>
        {editionList && (
          <details {...editionList.attrs} class={fumadocs ? "edition-list" : undefined}>
            <summary>{editionList.summary}</summary>
            <nav aria-label={editionList.summary}>
              <ul>
                {editionList.items.map((item) => (
                  <li>
                    <EditionPart part={item} />
                  </li>
                ))}
              </ul>
            </nav>
          </details>
        )}
      </div>
    ) : null
  const filters = () => (
    <div data-docs-nav="reading-filters">
      <Slot name="navigation.filters">
        {dimensionControls("navigation.filters")}
        {editionNavigation()}
      </Slot>
    </div>
  )
  const Heading = (props: { children: JSX.Element }) =>
    fumadocs ? (
      <header class="article-head" data-slot="docs-title">
        {props.children}
      </header>
    ) : (
      <>{props.children}</>
    )
  const navigationRegion = () =>
    full || sidebarSetting === false ? (
      <div class="docs-navigation-filters">
        {fumadocs && header()}
        {filters()}
      </div>
    ) : fumadocs ? (
      <div class="fumadocs-rail docs-rail">
        {header()}
        {sidebar()}
        <div
          class="appearance rail-appearance fumadocs-theme-controls"
          data-docs-appearance
          hidden
        />
        <dialog
          id="docs-fumadocs-drawer"
          class="fumadocs-drawer"
          aria-label={labels.documentationNavigation}
        >
          <div class="fumadocs-drawer-panel sidebar">
            <div class="fumadocs-drawer-header">
              <div class="drawer-toolbar fumadocs-drawer-toolbar">
                <form method="dialog">
                  <button type="submit" aria-label={labels.closeSidebar}>
                    {sidebarIcon()}
                  </button>
                </form>
              </div>
            </div>
          </div>
        </dialog>
      </div>
    ) : uiSdk ? (
      <div class="ui-sidebar-rail">{sidebar()}</div>
    ) : (
      sidebar()
    )
  const mobileOutline = () =>
    toc &&
    fumaHeadings.length > 0 && (
      <div class="fumadocs-toc-popover" data-docs-page-region="popover">
        <details>
          <summary aria-label={labels.onThisPage}>
            <svg
              class="fumadocs-toc-progress"
              aria-hidden="true"
              viewBox="0 0 18 18"
              width="18"
              height="18"
            >
              <circle cx="9" cy="9" r="7.5" />
              <circle cx="9" cy="9" r="7.5" pathLength="100" />
            </svg>
            <span class="fumadocs-toc-labels">
              <span class="fumadocs-toc-label">{labels.onThisPage}</span>
              <span class="fumadocs-toc-current" aria-hidden="true" />
            </span>
            <svg
              class="fumadocs-toc-chevron"
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </summary>
          <nav id="docs-toc-panel" aria-label={labels.onThisPage} data-fumadocs-toc>
            {fumaLinks()}
          </nav>
        </details>
      </div>
    )
  const articleHeader = () => (
    <>
      <ArticleHeader {...region}>
        {home ? (
          <header class={fumadocs ? "article-head" : "hero"}>
            <h1>{site.title}</h1>
            {document.description && (
              <p class={fumadocs ? "intro" : "lead"}>{document.description}</p>
            )}
            <DocumentParts.Metadata document={document} />
            {actions.length > 0 && (
              <div class="actions">
                {actions.map((action, index) => (
                  <a class="action" data-primary={index === 0 ? "" : undefined} href={action.href}>
                    {action.text}
                  </a>
                ))}
              </div>
            )}
          </header>
        ) : (
          <Heading>
            {breadcrumbs.length > 0 && (
              <Breadcrumb.Root class="scope-path" aria-label={labels.breadcrumb}>
                <Breadcrumb.List>
                  {breadcrumbs.map((node, index) => (
                    <Breadcrumb.Item>
                      {index > 0 && (
                        <svg
                          aria-hidden="true"
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="2"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        >
                          <path d="m9 18 6-6-6-6" />
                        </svg>
                      )}
                      {node.route !== undefined ? (
                        <a href={node.route}>{node.label}</a>
                      ) : (
                        <span>{node.label}</span>
                      )}
                    </Breadcrumb.Item>
                  ))}
                </Breadcrumb.List>
              </Breadcrumb.Root>
            )}
            {!uiSdk && !fumadocs && scope && <p class="scope">{scope}</p>}
            {uiSdk ? (
              <div class={docsChrome.articleTitle.className}>
                <h1>{document.title}</h1>
                {(previous || next) && (
                  <div class="article-neighbors">
                    {(
                      [
                        ["prev", previous, labels.previousPage],
                        ["next", next, labels.nextPage],
                      ] as const
                    ).map(
                      ([direction, neighbor, label]) =>
                        neighbor && (
                          <a
                            href={neighbor.route}
                            rel={direction}
                            aria-label={`${label} · ${neighbor.title}`}
                          >
                            <svg
                              aria-hidden="true"
                              width="16"
                              height="16"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              stroke-width="2"
                              stroke-linecap="round"
                              stroke-linejoin="round"
                            >
                              <path
                                d={
                                  direction === "prev"
                                    ? "M19 12H5m7 7-7-7 7-7"
                                    : "M5 12h14m-7-7 7 7-7 7"
                                }
                              />
                            </svg>
                          </a>
                        ),
                    )}
                  </div>
                )}
              </div>
            ) : (
              <h1>{document.title}</h1>
            )}
            {builtIn && document.description && (
              <p class={fumadocs ? "intro" : docsChrome.articleDescription.className}>
                {document.description}
              </p>
            )}
            <DocumentParts.Metadata document={document} />
          </Heading>
        )}
      </ArticleHeader>
    </>
  )
  const { formatArtifact, renderExample, exampleStyles } = createArtifactRenderer({
    document,
    assets,
    site,
    snapshot,
    reading,
    labels,
    lang,
    profile,
    renderers,
    useBuiltInStyles,
    fumadocs,
    uiSdk,
  })
  const semanticBody = () => (
    <>
      {document.sections.map((section) => (
        <DocumentSectionFrame
          id={section.id}
          title={section.title}
          contextSection={site.context && section.id}
          class={
            fumadocs && section.artifacts.some((artifact) => artifact.example)
              ? "doc-preview"
              : undefined
          }
        >
          {section.artifacts.map((artifact, index) => (
            <>
              <div
                class="prose"
                data-docs-example-fallback={artifact.example?.variants ? "" : undefined}
                innerHTML={formatArtifact(artifact, section, index)}
              ></div>
              {assets.script && artifact.example && renderExample(artifact.example)}
              {artifact.example &&
                theme.ExampleStatus &&
                site.exampleVerifications?.[artifact.example.id] &&
                theme.ExampleStatus({
                  example: artifact.example.id,
                  verifications: site.exampleVerifications[artifact.example.id]!,
                  locale: lang,
                  labels,
                })}
            </>
          ))}
        </DocumentSectionFrame>
      ))}
    </>
  )
  const nativeView =
    native &&
    renderNativeView(
      document,
      native,
      renderToString(() => <NoHydration>{semanticBody()}</NoHydration>, { noScripts: true }),
      site.context,
      dimensionState.resolved,
      snapshot,
      (artifact) =>
        `<div class="prose">${formatArtifact(artifact, { id: "native-fragment" }, 0)}</div>`,
    )
  const content = () => (
    <>
      {auth?.status && <DocsAccess {...auth} theme={theme} labels={labels} />}
      {auth?.search && <AccessSearch search={auth.search} labels={labels} />}
      {applicable ? (
        nativeView ? (
          nativeView.content()
        ) : (
          semanticBody()
        )
      ) : (
        <p role="status" data-docs-context-unavailable>
          {lang === "zh-CN" ? "此文档适用于 " : "This document is available for "}
          {Object.entries(canonicalDocument.availability ?? {})
            .map(
              ([key, value]) =>
                dimensionState.definitions.find((axis) => axis.name === key)?.presentation
                  ?.valueLabels?.[value] ?? value,
            )
            .join(", ")}
          {lang === "zh-CN"
            ? "。可在全站菜单中切换阅读偏好。"
            : ". Use the site navigation to switch the reading choice."}
        </p>
      )}
      {fumadocs && (
        <div class="source-links fumadocs-source-links">
          {markdownHref && (
            <a href={markdownHref}>
              {labels.viewAsMarkdown} <span aria-hidden="true">↗</span>
            </a>
          )}
          <a href={agentIndexHref}>
            {labels.agentIndex} <span aria-hidden="true">↗</span>
          </a>
          {edit && <a href={edit}>{labels.editPage}</a>}
        </div>
      )}
    </>
  )
  const nextDocument =
    !auth?.dynamic && !site.saveData && assets.script && assets.islandResources && next?.route
      ? documents.find((page) => page.route === next.route)
      : undefined
  const nextHints =
    nextDocument && assets.islandResources
      ? planIslands(nextDocument, assets.islandResources, fumadocs).hints
      : undefined
  const pagination = () =>
    (previous || next) && (
      <Pagination {...region}>
        <PageNavigation.Root
          class={fumadocs ? "adjacent fumadocs-adjacent" : docsChrome.pagination.className}
          aria-label={labels.pagination}
        >
          {(["prev", "next"] as const).map((direction) => {
            const neighbor = direction === "prev" ? previous : next
            const label = direction === "prev" ? labels.previousPage : labels.nextPage
            const Link = direction === "prev" ? PageNavigation.Previous : PageNavigation.Next
            return (
              neighbor?.route && (
                <Link
                  class={fumadocs && direction === "next" ? "next" : undefined}
                  href={neighbor.route}
                  data-docs-prefetch={
                    direction === "next" && nextHints?.length
                      ? JSON.stringify({
                          revision: assets.islandResources!.revision,
                          files: nextHints,
                        })
                      : undefined
                  }
                >
                  {fumadocs ? (
                    <>
                      <span class="fumadocs-adjacent-title">
                        <svg
                          aria-hidden="true"
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="2"
                          stroke-linecap="round"
                        >
                          <path d={direction === "prev" ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} />
                        </svg>
                        {neighbor.title}
                      </span>
                      <span>{label}</span>
                    </>
                  ) : (
                    <>
                      <span>{label}</span>
                      {uiSdk ? <span class="pager-title">{neighbor.title}</span> : neighbor.title}
                    </>
                  )}
                </Link>
              )
            )
          })}
        </PageNavigation.Root>
      </Pagination>
    )
  const articleMetadata = pageContextAttributes(document, site, contextPage, markdownHref, snapshot)
  const article = () => (
    <main id="main" {...docsChrome.article} {...(!customLayout && articleMetadata)}>
      <Slot name="article.before" />
      {(!native || native.view.bodyOnly) && articleHeader()}
      <Slot name="article.actions" />
      {content()}
      {pagination()}
      <Slot name="article.after" />
    </main>
  )
  const desktopOutline = () =>
    !home &&
    applicable && (
      <Outline {...region}>
        {uiSdk ? (
          <div
            class={docsChrome.outlineRail.className}
            data-docs-page-region={docsChrome.outlineRail["data-docs-page-region"]}
          >
            <aside class="outline" data-slot="docs-outline">
              <Slot name="outline.before" />
              {toc && (outline.length > 1 || conditionalOutline) && (
                <nav
                  aria-label={labels.onThisPage}
                  data-docs-toc
                  data-docs-conditional-outline={conditionalOutline ? "" : undefined}
                  hidden={conditionalOutline && outline.length === 0}
                >
                  <p>{labels.onThisPage}</p>
                  {outlineLinks()}
                </nav>
              )}
              {showOutlineActions && (
                <div class="outline-actions">
                  <Slot name="outline.actions">
                    <OutlineActions {...region}>
                      {markdownHref && (
                        <a href={markdownHref} target="_blank" rel="noreferrer">
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                            aria-hidden="true"
                          >
                            <path d="M7 17 17 7M7 7h10v10" />
                          </svg>
                          {labels.openAsMarkdown}
                        </a>
                      )}
                      {edit && (
                        <a class="edit" href={edit}>
                          {labels.editPage}
                        </a>
                      )}
                      {toc && outline.length > 1 && (
                        <a class="back-to-top" href="#">
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                            aria-hidden="true"
                          >
                            <circle cx="12" cy="12" r="9" />
                            <path d="m8 12 4-4 4 4m-4-4v8" />
                          </svg>
                          {labels.backToTop}
                        </a>
                      )}
                    </OutlineActions>
                  </Slot>
                </div>
              )}
              <Slot name="outline.after" />
            </aside>
          </div>
        ) : (
          <aside
            class={fumadocs ? "outline fumadocs-outline" : "outline"}
            data-slot="docs-outline"
            data-docs-page-region="outline"
          >
            {fumadocs ? (
              toc &&
              fumaHeadings.length > 0 && (
                <nav aria-label={labels.onThisPage} data-fumadocs-toc>
                  <p class="outline-title">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      width="16"
                      height="16"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                    >
                      <path d="M21 5H3 M15 12H3 M17 19H3" />
                    </svg>
                    {labels.onThisPage}
                  </p>
                  {fumaLinks()}
                </nav>
              )
            ) : (
              <nav
                aria-label={labels.onThisPage}
                data-docs-toc={conditionalOutline ? "" : undefined}
              >
                {toc && (outline.length > 0 || conditionalOutline) && <p>{labels.onThisPage}</p>}
                {outlineLinks()}
              </nav>
            )}
            {showOutlineActions && (
              <Slot name="outline.actions">
                {!fumadocs && markdownHref && (
                  <a class="download" href={markdownHref}>
                    {labels.readAsMarkdown}
                  </a>
                )}
                {!fumadocs && edit && (
                  <a class="edit" href={edit}>
                    {labels.editPage}
                  </a>
                )}
              </Slot>
            )}
            <Slot name="outline.after" />
          </aside>
        )}
      </Outline>
    )
  const footer = () =>
    (!fumadocs || theme.Footer || customLayout) && (
      <Footer {...region}>
        <footer class={docsChrome.footer.className} data-slot={docsChrome.footer["data-slot"]}>
          {uiSdk ? (
            <>
              <nav class="footer-agent-links" data-docs-nav="footer" aria-label={labels.forAgents}>
                {agentLinks()}
                {edit && (
                  <a class="footer-edit" href={edit}>
                    {labels.editPage}
                  </a>
                )}
              </nav>
              <details class="footer-agent-menu">
                <summary>{labels.forAgents}</summary>
                <nav aria-label={labels.forAgents} data-docs-nav="mobile-footer">
                  {agentLinks()}
                  {edit && <a href={edit}>{labels.editPage}</a>}
                </nav>
              </details>
            </>
          ) : (
            <>
              <span>{labels.forAgents}</span>
              {agentLinks()}
            </>
          )}
          <div
            class={uiSdk ? "appearance footer-appearance" : "appearance"}
            data-docs-appearance
            data-docs-appearance-eager={!useBuiltInStyles ? "" : undefined}
            hidden
          />
        </footer>
      </Footer>
    )
  const Layout = customLayout ?? themeLayout ?? (!full && uiSdk ? uiSdkTheme.Layout : undefined)
  // An ArticleHeader renders inside the article region, which soft navigation replaces with the next page's, and a
  // static region adds the same markup on every page.
  const softNavigation =
    !auth?.dynamic &&
    builtIn &&
    !bare &&
    !customLayout &&
    !hasChangingShellSlots(theme.slots) &&
    ![theme.Header, theme.Sidebar, theme.Outline, theme.Footer, theme.Pagination].some(
      (region) => region && !isStaticRegion(region),
    )
  const PageLayout = localLayout ?? DefaultPageLayout
  const page = renderToString(() => (
    <NoHydration>
      <html
        lang={lang}
        dir={direction}
        data-docs-root="/"
        data-lenso-docs={fumadocs ? "" : undefined}
        data-docs-appearance-default={appearance}
        data-docs-theme={appearance === "system" ? undefined : appearance}
        data-docs-preset={assets.theme?.preset}
        data-docs-skin={fumadocs ? "fumadocs" : undefined}
        data-docs-density={assets.theme?.density}
        data-docs-syntax-light={assets.theme?.code.light}
        data-docs-syntax-dark={assets.theme?.code.dark}
        data-docs-contrast={assets.theme?.contrast}
        data-docs-scoped-shell={scopedTheme?.shell || undefined}
        data-docs-soft-navigation={softNavigation ? "" : undefined}
        data-docs-request-authorized={auth?.dynamic ? "" : undefined}
      >
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <meta name="docs-build" content={revision} />
          {auth && (
            <style
              innerHTML={
                ".docs-access-link{width:max-content;white-space:nowrap}.docs-access-menu{position:relative}.docs-access-menu summary{cursor:pointer;max-inline-size:12rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.docs-access-menu form{position:absolute;z-index:4;inset-inline-end:0;min-inline-size:max-content;padding:.5rem;background:Canvas;color:CanvasText;border:1px solid currentColor}.docs-access-search{display:flex;gap:.5rem;flex-wrap:wrap}.docs-access-search input{flex:1;min-inline-size:12rem}.docs-access-results{display:grid;gap:.75rem}.docs-access-results p{margin-block:.25rem 0}"
              }
            />
          )}
          {auth?.dynamic && <script innerHTML={privatePageHistoryScript} />}
          <script innerHTML={appearanceScript}></script>
          {pageResources.styles.map(({ href, feature }) => (
            <link rel="stylesheet" href={href} data-docs-style="" data-docs-page-style={feature} />
          ))}
          {scopedStylesheets(scopedTheme?.paths, assets.scopedStyles).map((href) => (
            <link rel="stylesheet" href={href} data-docs-scoped-style="" />
          ))}
          {scopedStyles && <style data-docs-scoped-tokens innerHTML={scopedStyles} />}
          {markdownHref && (
            <link
              rel="alternate"
              type="text/markdown"
              href={markdownHref}
              title={labels.pageAsMarkdown}
            />
          )}
          <link rel="help" type="text/plain" href={agentIndexHref} title={labels.agentIndex} />
          <link
            rel="describedby"
            type="application/json"
            href={manifestHref}
            title={labels.manifest}
          />
          {fumadocs && (
            <link
              rel="alternate"
              type="application/json"
              href={manifestHref}
              title={labels.manifest}
            />
          )}
          {ssr(
            metadataHtml(
              site.metadata ??
                (auth?.dynamic
                  ? nonPublicMetadata(document.title)
                  : resolveMetadata({
                      site: { name: site.title, root: site.root, image: site.image },
                      documents: documents.some((item) => item.key === document.key)
                        ? documents
                        : [document],
                    }).byDocument.get(document.key)!.metadata),
            ),
          )}
          {!site.saveData &&
            resourcePlan?.hints.map((file) => (
              <link
                data-docs-island-hint=""
                data-docs-bytes={file.bytes}
                rel={file.kind === "module" ? "modulepreload" : "preload"}
                href={"/" + file.href}
                as={file.kind === "style" ? "style" : undefined}
                fetchpriority="low"
                crossorigin={file.credentials ?? (file.kind === "module" ? "anonymous" : undefined)}
              />
            ))}
          {resourcePlan?.resources && (
            <script
              type="application/json"
              data-docs-island-resources=""
              innerHTML={JSON.stringify(resourcePlan.resources).replaceAll("<", "\\u003c")}
            />
          )}
          {pageResources.nativeStyles?.map((style) => (
            <link rel="stylesheet" data-docs-native-style href={style} />
          ))}
          {nativeView?.head && ssr(nativeHeadAdditions(nativeView.head))}
          {pageResources.nativeScript && (
            <link rel="modulepreload" data-docs-native-client href={pageResources.nativeScript} />
          )}
          {pageResources.diagramScript && (
            <meta data-docs-mermaid="" content={pageResources.diagramScript} />
          )}
          {pageResources.script && (
            <script
              type="module"
              data-docs-client
              src={pageResources.script}
              fetchpriority={!nativeView && !resourcePlan?.hints.length ? "low" : undefined}
            ></script>
          )}
        </head>
        <body data-docs-labels={clientLabels} {...(customLayout && articleMetadata)}>
          <a class={fumadocs ? "skip-link" : "skip"} href="#main">
            {labels.skipToContent}
          </a>
          {bare ? (
            <main id="main" {...articleMetadata}>
              {nativeView?.content()}
            </main>
          ) : (
            <PageLayout
              fumadocs={fumadocs}
              home={home}
              full={full}
              header={header}
              navigation={navigationRegion}
              mobileOutline={mobileOutline}
              article={article}
              desktopOutline={full ? () => null : desktopOutline}
              footer={footer}
              themeLayout={
                Layout
                  ? () => (
                      <Layout
                        document={{
                          identity: document.identity,
                          title: document.title,
                          description: document.description,
                          route: document.route,
                          meta: document.meta,
                          showMetadata: document.showMetadata,
                          presentation: document.presentation,
                          template: document.template,
                        }}
                        siteTitle={site.title}
                        locale={lang}
                        labels={labels}
                        navigation={navigation}
                        dimensionControls={dimensionControls}
                        regions={{
                          header,
                          article,
                          articleHeader,
                          content,
                          pagination,
                          footer,
                          search: customLayout ? searchControl : () => null,
                          navigation: customLayout
                            ? () => (
                                <Sidebar {...region}>
                                  <Slot name="navigation.before" />
                                  {filters()}
                                  {sidebarSetting !== false && (
                                    <nav
                                      data-slot="docs-sidebar"
                                      aria-label={labels.documentationNavigation}
                                    >
                                      {navigationTree(false)}
                                    </nav>
                                  )}
                                  <Slot name="navigation.after" />
                                </Sidebar>
                              )
                            : navigationRegion,
                          outline: customLayout
                            ? () => (
                                <Outline {...region}>
                                  <Slot name="outline.before" />
                                  {toc && outline.length > 0 && (
                                    <nav
                                      data-slot="docs-outline"
                                      aria-label={labels.onThisPage}
                                      data-docs-toc
                                    >
                                      {grouped(outline) ? (
                                        renderOutline(outlineLayout(outline))
                                      ) : (
                                        <ul>
                                          {outline.map((item) => (
                                            <li>{outlineLink(item)}</li>
                                          ))}
                                        </ul>
                                      )}
                                    </nav>
                                  )}
                                  {(theme.OutlineActions || theme.slots?.["outline.actions"]) && (
                                    <div class="outline-actions">
                                      <Slot name="outline.actions">
                                        <OutlineActions {...region}>{null}</OutlineActions>
                                      </Slot>
                                    </div>
                                  )}
                                  <Slot name="outline.after" />
                                </Outline>
                              )
                            : desktopOutline,
                        }}
                      />
                    )
                  : undefined
              }
            />
          )}
        </body>
      </html>
    </NoHydration>
  ))
  if (native) {
    if (native.view.semantic && !page.includes(nativeViewAnchorContractAttribute + "="))
      throw new DocsError(
        "DOCS_NATIVE_VIEW_CONTENT",
        "Render the native view through the layout's article or content region.",
        { source: native.view.module },
      )
    checkRenderedDocumentAnchors(page)
  }
  const styles = [...exampleStyles]
    .filter((style) => !assets.styles.includes(style))
    .map(
      (style) => `<link rel="stylesheet" href="${escapeAttribute(style)}" data-docs-example-style>`,
    )
    .join("")
  return "<!doctype html>\n" + (styles ? page.replace("</head>", styles + "</head>") : page)
}
