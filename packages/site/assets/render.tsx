import { defaultExamplePreview } from "./example-preview.tsx"
import { availableForContext, localeDimension, resolveContext } from "@docs-sdk-dev/reader"
import { SearchTriggerContent } from "./search-trigger.tsx"
import { parseFragment, serialize, type DefaultTreeAdapterTypes } from "parse5"
import { metadataHtml } from "@docs-sdk-dev/web/metadata"
import { nonPublicMetadata, resolveMetadata } from "@docs-sdk-dev/core/metadata"
import { renderIslandPreview } from "@docs-sdk-dev/web/island-preview"
import { planIslands } from "./island-plan.ts"
import { planPageResources } from "./page-resources.ts"
import { ExampleResetIcon } from "./example-reset-icon.tsx"
import { sidebarScrollScript } from "./sidebar-scroll.ts"
import { productNavigation } from "@docs-sdk-dev/web/navigation"
import { docsChrome, isStaticRegion } from "@docs-sdk-dev/web/theme"
import { appearanceScript } from "@docs-sdk-dev/web/appearance"
import { webExampleVariants } from "@docs-sdk-dev/core"
import {
  documentRendererProfile,
  nativeViewAnchorContractAttribute,
} from "@docs-sdk-dev/web/renderers"
import {
  checkRenderedContent,
  checkRenderedDocumentAnchors,
} from "@docs-sdk-dev/web/content-anchors"
import { outlineLayout, type OutlineLayout } from "@docs-sdk-dev/web/document"
import { anchorHref } from "@docs-sdk-dev/web/anchor-navigation"
import { firstDirectoryRoute as firstRoute } from "@docs-sdk-dev/web/navigation"
import { DocumentSectionFrame, renderArtifact } from "@docs-sdk-dev/solid/render"
import { Document as DocumentParts } from "@docs-sdk-dev/solid/document"
import { createDocumentPresenter } from "@docs-sdk-dev/web/runtime"
import {
  Breadcrumb,
  Pagination as PageNavigation,
  NavigationTree,
  createNavigationBehavior,
  navigationWindow,
} from "@docs-sdk-dev/solid/navigation"
import { DimensionOption as EditionPart } from "@docs-sdk-dev/solid/context"
import { OutlineLink } from "@docs-sdk-dev/solid/outline"
import { semanticOutline } from "@docs-sdk-dev/reader"
import { NoHydration, renderToString, ssr, type JSX } from "@solidjs/web"
import {
  DocsError,
  exampleModuleKey,
  type Artifact,
  type ContentScope,
  type Document,
  type ExampleVariant,
  type ExampleModule,
  type Section,
} from "@docs-sdk-dev/core"
import {
  createEditions,
  editionParts,
  editSource,
  scopeBreadcrumbs,
  type Editions,
} from "@docs-sdk-dev/core"
import { localizedTitles, type NavigationItem, type NavigationNode } from "@docs-sdk-dev/reader"
import theme, { localLayout, localPage } from "virtual:docs-theme"
import DefaultPageLayout from "./registry/layout.tsx"
import { uiSdkTheme, themeRenderers, type ThemeRegionProps } from "@docs-sdk-dev/solid/theme"
import type { SitePageRenderInput } from "@docs-sdk-dev/node/internal/web-adapter"
import renderMath from "virtual:docs-math"
import { frameCodeHtml, highlightHtml } from "./highlight.ts"
import {
  clientLabelKeys,
  editionTextFor as editionText,
  fill,
  createThemeLabelReader,
} from "@docs-sdk-dev/web/labels"
import type { ThemeLabelOverrides } from "@docs-sdk-dev/web/internal/theme-labels"
import { AccessActions, AccessLink, AccessSearch, AccessStatus } from "./auth.tsx"
import { createContextBridge, type ContextSnapshot } from "@docs-sdk-dev/web/context-bridge"
export { loadPersistenceModules } from "virtual:docs-persistence"
import { nativePage, renderNativeView } from "virtual:docs-native-renderer"

export const nativeThemeTokens = theme.tokens
export const nativeThemeAnnotator = theme.annotateCode

const builtInThemeLabels = createThemeLabelReader()
const siteThemeLabels = new WeakMap<
  ThemeLabelOverrides,
  ReturnType<typeof createThemeLabelReader>
>()
function readThemeLabels(locale: string, labels?: ThemeLabelOverrides) {
  if (!labels) return builtInThemeLabels(locale)
  let read = siteThemeLabels.get(labels)
  if (!read) siteThemeLabels.set(labels, (read = createThemeLabelReader(labels)))
  return read(locale)
}

// One grouping per document list, reused for every page of the build.
// One navigation per page locale, since section titles may differ by language.
const navigations = new WeakMap<
  readonly Document[],
  Map<string, ReturnType<typeof createDocumentPresenter>>
>()

/**
 * Render one page under the site's title. With `site.root` (the validated site URL without a trailing slash), the head
 * names the page's canonical URL and its locale editions as hreflang alternates; both must be absolute, so they are
 * omitted without it.
 */
/**
 * Wrap each table so a wide one scrolls inside its own box instead of widening the page on narrow screens. The box is
 * focusable, so keyboard users can scroll it, and named, as focusable regions must be.
 */
const escapeAttribute = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;")
export function scrollableTables(html: string, label: string, typeRows = false) {
  const wrapped: boolean[] = []
  return html.replace(/<table(?:\s[^>]*)?>|<\/table>/g, (tag) => {
    if (tag === "</table>") return wrapped.pop() ? tag + "</div>" : tag
    const wrap = !(typeRows && /\sdata-docs-type-table(?:=|[\s>])/.test(tag))
    wrapped.push(wrap)
    return wrap
      ? `<div class="table-scroll" role="region" tabindex="0" aria-label="${escapeAttribute(label)}">${tag}`
      : tag
  })
}

/**
 * Place each example's status markup right after the example a page embeds in its prose, found by the example name
 * the projection writes. Only a theme with ExampleStatus and recorded verification reach this.
 */
function insertExampleStatus(html: string, statuses: ReadonlyMap<string, string>) {
  const fragment = parseFragment(html)
  let changed = false
  const visit = (parent: DefaultTreeAdapterTypes.ParentNode) => {
    for (let index = 0; index < parent.childNodes.length; index++) {
      const node = parent.childNodes[index]!
      if (!("tagName" in node)) continue
      const name = node.attrs.find(
        (attribute) => attribute.name === "data-docs-example-name",
      )?.value
      const status = name !== undefined ? statuses.get(name) : undefined
      if (status !== undefined) {
        const inserted = parseFragment(status).childNodes
        for (const child of inserted) child.parentNode = parent
        parent.childNodes.splice(index + 1, 0, ...inserted)
        index += inserted.length
        changed = true
        continue
      }
      visit(node)
    }
  }
  visit(fragment)
  return changed ? serialize(fragment) : html
}

function prepareExampleFrames(
  html: string,
  loading: string,
  preview: (attributes: Record<string, string>) => string,
) {
  if (!html.includes("data-docs-example-frame")) return html
  const fragment = parseFragment(html)
  const visit = (parent: DefaultTreeAdapterTypes.ParentNode) => {
    for (const node of parent.childNodes) {
      if (!("tagName" in node)) continue
      const host = node.childNodes.find(
        (child) =>
          "tagName" in child && child.attrs.some(({ name }) => name === "data-docs-example"),
      )
      if (
        node.tagName === "div" &&
        host &&
        "tagName" in host &&
        node.attrs.some(({ name }) => name === "data-docs-example-frame")
      ) {
        node.attrs.push(
          { name: "data-docs-stable-example", value: "" },
          { name: "tabindex", value: "0" },
        )
        const [status] = parseFragment(
          `<p data-docs-example-loading role="status">${escapeAttribute(loading)}</p>`,
        ).childNodes
        const attributes = Object.fromEntries(host.attrs.map(({ name, value }) => [name, value]))
        const nodes = parseFragment(preview(attributes)).childNodes
        for (const child of [status!, ...nodes]) child.parentNode = node
        node.childNodes.unshift(status!, ...nodes)
      } else visit(node)
    }
  }
  visit(fragment)
  return serialize(fragment)
}

const homePages = new WeakMap<readonly Document[], Document | null>()
const editionModels = new WeakMap<readonly Document[], Editions<Document>>()

function nativeHeadAdditions(html: string) {
  const fragment = parseFragment(html)
  fragment.childNodes = fragment.childNodes.filter((node) => {
    if (!("tagName" in node)) return true
    if (node.tagName === "title") return false
    const attributes = Object.fromEntries(
      node.attrs.map(({ name, value }) => [name, value.toLowerCase()]),
    )
    if (node.tagName === "link") {
      if (
        attributes.rel === "stylesheet" &&
        !Object.hasOwn(attributes, "data-docs-native-head-style")
      )
        node.attrs.push({ name: "data-docs-native-head-style", value: "" })
      return attributes.rel !== "canonical" && !Object.hasOwn(attributes, "hreflang")
    }
    if (node.tagName !== "meta") return true
    const name = attributes.name ?? ""
    return (
      !["description", "robots"].includes(name) &&
      !name.startsWith("twitter:") &&
      !attributes.property?.startsWith("og:")
    )
  })
  return serialize(fragment)
}

export function htmlPage(...args: Parameters<typeof defaultHtmlPage>): string {
  if (!localPage) return defaultHtmlPage(...args)
  const [document, documents, revision, assets, site] = args
  return localPage({
    document,
    documents,
    revision,
    assets,
    site,
    renderDefault: () => defaultHtmlPage(...args),
  })
}

function defaultHtmlPage(
  document: Document,
  documents: Document[],
  revision: string,
  assets: SitePageRenderInput["assets"],
  site: SitePageRenderInput["site"],
  snapshot?: ContextSnapshot,
) {
  const auth = site.auth
  const canonicalDocument = document
  // Edition switching is Core's Editions primitive; this adapter only renders its parts.
  let editionModel = editionModels.get(documents)
  if (!editionModel) {
    editionModel = createEditions(documents, {
      dimensions: site.dimensions,
      declarations: site.dimensionManifest?.dimensionDeclarations,
      editions: site.editions,
    })
    editionModels.set(documents, editionModel)
  }
  const reading = {
    ...Object.fromEntries(
      Object.entries({
        ...site.editions?.axes,
        ...site.dimensionManifest?.preferences,
        ...site.preferences,
      }).flatMap(([name, preference]) =>
        preference.default === undefined ? [] : [[name, preference.default]],
      ),
    ),
    ...Object.fromEntries(
      editionModel.runtime.registry.definitions(document.identity).flatMap((axis) => {
        const fallback = axis.default ?? axis.values[0]
        return axis.kind === "preference" && fallback !== undefined ? [[axis.name, fallback]] : []
      }),
    ),
    ...Object.fromEntries(
      Object.entries(snapshot?.values ?? {}).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    ),
    ...site.renderContext,
    ...document.identity.dimensions,
  }
  const selected = document.contextVariants?.find(({ context }) =>
    availableForContext(context, reading),
  )
  if (selected) document = selected.document
  const applicable = availableForContext(canonicalDocument.availability, reading)
  const contextPage =
    site.contextPage ??
    site.contextPages?.find(({ context }) => availableForContext(context, reading))?.file
  const agentIndexHref = auth?.dynamic ? "/api/docs/llms.txt" : "/llms.txt"
  const manifestHref = auth?.dynamic ? "/api/docs/manifest" : "/manifest.json"
  const localeKey = localeDimension(site.editions)
  const pageLocale = document.identity.dimensions[localeKey]
  const lang = pageLocale ?? site.editions?.defaultLocale ?? "en"
  // An explicit script subtag takes precedence for languages written in several scripts.
  let direction: "ltr" | "rtl" = "ltr"
  try {
    const script = new Intl.Locale(lang).maximize().script
    if (script && /^(?:Adlm|Arab|Hebr|Mand|Nkoo|Rohg|Samr|Syrc|Thaa)$/.test(script))
      direction = "rtl"
  } catch {
    // Sites can use a custom locale identifier outside BCP 47.
  }
  const labels = readThemeLabels(lang, site.labels)
  const clientLabels = JSON.stringify(
    Object.fromEntries(clientLabelKeys.map((key) => [key, labels[key]])),
  )
  let byLocale = navigations.get(documents)
  if (!byLocale) navigations.set(documents, (byLocale = new Map()))
  const locale = pageLocale ?? ""
  let navigator = byLocale.get(locale)
  if (!navigator)
    byLocale.set(
      locale,
      (navigator = createDocumentPresenter(
        documents,
        {
          labels: localizedTitles(site.titles, pageLocale, site.editions?.defaultLocale),
          views: site.navigationViews,
          declarations: site.dimensionManifest?.dimensionDeclarations,
          dimensions: site.dimensions,
          editions: site.editions,
        },
        site.outlineView,
      )),
    )
  const { navigation, outline } = navigator(document, reading)
  const viewState = (name: string) => {
    const model = navigation.views?.[name]
    return model && createNavigationBehavior(model, document.key)
  }
  const sidebarView = viewState("sidebar")
  const headerView = viewState("header")
  const productsView = navigation.views?.products
  const sourceProducts = site.navigationViews?.find(
    (view) =>
      view.name === "products" &&
      Object.keys(view.context).length === Object.keys(document.identity.dimensions).length &&
      availableForContext(view.context, document.identity.dimensions),
  )
  const products =
    assets.theme?.preset === "default" && productsView
      ? productNavigation(productsView, document.key)
      : undefined
  const activeProduct = applicable
    ? products?.product.id
    : sourceProducts && productNavigation(sourceProducts, document.key)?.product.id
  const editionState = editionModel.state(document)
  const editionLabels = editionText(labels)
  const editions = editionParts(editionState, editionLabels, site.dimensions)
  const manifest = site.dimensionManifest
  const runtime = manifest && editionModel.runtime
  const identity = document.identity
  const contextOptions = {
    edition: identity.dimensions,
    requested: reading,
  }
  const state = runtime?.inspect(identity, contextOptions)
  const localeAxis = site.editions?.axes?.[localeKey]
  const headerLanguages =
    localeAxis?.kind !== "preference" && localeAxis?.presentation?.regions.includes("header")
      ? (localeAxis.values ?? site.editions?.locales ?? [])
      : []
  const languageControl = (mobile = false) => {
    const entry = documents[0]
    const current = pageLocale ?? localeAxis?.default ?? lang
    const routeIn = (page: Document, value: string) => {
      const choice = editionModel!.switch(page, localeKey, value)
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
          data-docs-nav={mobile ? undefined : "language"}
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
  const dimensionControls = (placement: string, mobile = false) =>
    state?.definitions.map((axis) => {
      if (axis.name === localeKey && placement === "header" && headerLanguages.length) return null
      const regions =
        axis.presentation?.regions ?? (axis.kind === "edition" ? ["document-header"] : [])
      if (
        !regions.includes(placement) ||
        (axis.presentation?.products &&
          (!activeProduct || !axis.presentation.products.includes(activeProduct)))
      )
        return null
      if (axis.kind === "edition") {
        const index = editionState.dimensions.findIndex(
          (dimension) => dimension.dimension === axis.name,
        )
        const parts = editions.dimensions[index]
        if (!parts) return null
        return (
          <nav
            {...parts.attrs}
            data-docs-switcher={axis.name}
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
      const label = axis.label ?? editionLabels.dimension(axis.name)
      const choices = runtime!.choices(identity, axis.name, contextOptions)
      const valueLabel = (value: string) => axis.presentation?.valueLabels?.[value] ?? value
      return (
        <nav
          data-slot="edition-dimension"
          class={
            placement === "header"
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
  const customLayout =
    native?.view.layout === "custom"
      ? native.page.Layout
      : full
        ? theme.FullLayout === uiSdkTheme.FullLayout
          ? undefined
          : theme.FullLayout
        : theme.Layout === uiSdkTheme.Layout && assets.theme?.preset === "default"
          ? undefined
          : theme.Layout
  const home = document.presentation?.layout === "home"
  const actions = home ? (document.presentation?.actions ?? []) : []
  const source = site.editUrl && editSource(document)
  const edit = source
    ? site.editUrl!.replaceAll("{path}", source.split("/").map(encodeURIComponent).join("/"))
    : undefined
  const repository =
    site.githubUrl ?? site.editUrl?.match(/^(https:\/\/github\.com\/[^/]+\/[^/]+)\/edit\//)?.[1]
  // The navigation label of the page's scope; pages outside the navigation, such as the 404 page, show none.
  const scope = navigation.groups.find((group) => group.scope === document.identity.scope)?.label
  const link = (item: NavigationItem) => (
    <a aria-current={item.current ? "page" : undefined} href={item.route}>
      {item.title}
    </a>
  )
  function siblings<T>(
    items: readonly T[],
    active: (item: T) => boolean,
    render: (item: T) => JSX.Element,
    gap = () => <span aria-hidden="true">…</span>,
  ) {
    return navigationWindow(items, active, windowed ? 20 : items.length).map((item) =>
      item === null ? gap() : render(item),
    )
  }
  const links = (items: readonly NavigationItem[], desktop = false) =>
    siblings(
      items,
      (item) => !!item.current,
      (item) => (
        <>
          {link(item)}
          {uiSdk && desktop && !home && item.current && sectionOutline.length > 1 && (
            <ul class="sidebar-contents" data-docs-toc>
              {sectionOutline.map((heading) => (
                <li>
                  <a href={anchorHref(heading.anchor)}>{heading.text}</a>
                </li>
              ))}
            </ul>
          )}
        </>
      ),
    )
  const sectionOutline = outline.filter((item) => item.level === 1)
  const activeNode = (node: NavigationNode) => node.active
  const fumadocs = assets.theme?.preset === "fumadocs"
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
  const uiSdk = assets.theme?.preset === "default"
  const indexPage = (node: NavigationNode) =>
    node.items.find((item) => item.entity === `document:${node.scope}/index`)
  const groupLabel = (node: NavigationNode, index: NavigationItem | undefined) => (
    <p>
      {index ? (
        <a
          data-docs-group-link
          href={index.route}
          aria-current={index.current ? "page" : undefined}
        >
          {node.label}
        </a>
      ) : (
        node.label
      )}
    </p>
  )
  const folder = (node: NavigationNode, desktop: boolean): JSX.Element => {
    const index = uiSdk ? indexPage(node) : undefined
    if (index && (!compact || node.active))
      return (
        <div class="nav-group nav-index-group" data-docs-nav-key={node.scope}>
          {groupLabel(node, index)}
          {links(
            node.items.filter((item) => item !== index),
            desktop,
          )}
          {siblings(node.children, activeNode, (child) => folder(child, desktop))}
        </div>
      )
    if (compact && !node.active)
      return (
        <div class="nav-folder" data-docs-nav-key={node.scope} data-collapsed>
          <a data-docs-group-link={index ? "" : undefined} href={index?.route ?? firstRoute(node)}>
            {node.label}
          </a>
        </div>
      )
    return (
      <details
        class="nav-folder"
        data-docs-nav-key={node.scope}
        data-docs-nav-active={node.active ? "" : undefined}
        open={node.active || undefined}
      >
        <summary>{node.label}</summary>
        {links(node.items, desktop)}
        {siblings(node.children, activeNode, (child) => folder(child, desktop))}
      </details>
    )
  }
  const activeSection = navigation.sections.find(activeNode)
  const scopedRail = fumadocs && site.sidebar !== "all" && navigation.sections.length > 1
  const railSections = scopedRail && activeSection ? [activeSection] : navigation.sections
  const scopedUiSidebar = uiSdk && site.sidebar === undefined
  const sidebarSections = scopedUiSidebar && activeSection ? [activeSection] : railSections
  const productSections = (mobile: boolean) =>
    products && (
      <nav
        aria-label={labels.documentationSections}
        class={mobile ? "docs-mobile-sections" : "docs-product-sections"}
        {...(mobile ? {} : docsChrome.primaryNavigation)}
      >
        {mobile && <p class="docs-mobile-menu-label">{labels.menu}</p>}
        {products.sections.map((section) => (
          <a
            href={section.route}
            aria-current={section.id === products.section?.id ? "true" : undefined}
          >
            {section.title}
          </a>
        ))}
      </nav>
    )
  const mobileSwitchers = () =>
    uiSdk && (
      <div class="docs-mobile-switchers">
        {productBrand(true)}
        {languageControl(true)}
        {dimensionControls("header", true)}
      </div>
    )
  const groups = (desktop: boolean) =>
    products ? (
      <div class="nav-groups" data-docs-nav={desktop ? "sidebar" : "mobile-sidebar"}>
        {!desktop && mobileSwitchers()}
        {!desktop && productSections(true)}
        {products.state.nodes.map((node) => (
          <div class="nav-group" data-docs-nav-key={node.id}>
            {node.children && <p>{node.title}</p>}
            <NavigationTree
              state={{ ...products.state, nodes: node.children ?? [node] }}
              windowSize={windowed ? 20 : undefined}
            />
          </div>
        ))}
      </div>
    ) : sidebarView ? (
      <div class="nav-groups" data-docs-nav={desktop ? "sidebar" : "mobile-sidebar"}>
        {!desktop && mobileSwitchers()}
        <NavigationTree state={sidebarView} windowSize={windowed ? 20 : undefined} />
      </div>
    ) : (
      <div class="nav-groups" data-docs-nav={desktop ? "sidebar" : "mobile-sidebar"}>
        {!desktop && mobileSwitchers()}
        {scopedUiSidebar && !desktop && navigation.sections.length > 1 && (
          <div class="nav-group">
            <p>{labels.primaryNavigation}</p>
            {navigation.sections.map((section) => (
              <a href={firstRoute(section)} aria-current={section.active ? "true" : undefined}>
                {section.label}
              </a>
            ))}
          </div>
        )}
        {siblings(sidebarSections, activeNode, (section) => {
          const index = uiSdk ? indexPage(section) : undefined
          if (compact && !section.active)
            return (
              <div class="nav-group" data-docs-nav-key={section.scope} data-collapsed>
                <p>
                  <a
                    data-docs-group-link={index ? "" : undefined}
                    href={index?.route ?? firstRoute(section)}
                  >
                    {section.label}
                  </a>
                </p>
              </div>
            )
          return (
            <div class="nav-group" data-docs-nav-key={section.scope}>
              {!(scopedRail && activeSection) && groupLabel(section, index)}
              {links(
                index ? section.items.filter((item) => item !== index) : section.items,
                desktop,
              )}
              {siblings(section.children, activeNode, (child) => folder(child, desktop))}
            </div>
          )
        })}
      </div>
    )
  const railGap = () => <li aria-hidden="true">…</li>
  function railItems(node: NavigationNode, depth: number): JSX.Element[] {
    const indent = { "--sidebar-item-indent": `${8 + 12 * depth}px` }
    return [
      ...siblings(
        node.items,
        (item) => !!item.current,
        (item) => (
          <li data-docs-nav-key={item.route} style={indent}>
            {link(item)}
          </li>
        ),
        railGap,
      ),
      ...siblings(
        node.children,
        activeNode,
        (child) => (
          <li data-docs-nav-key={child.scope} style={indent}>
            {compact && !child.active ? (
              <a href={firstRoute(child)}>{child.label}</a>
            ) : (
              <details
                class="sidebar-folder"
                data-docs-nav-active={child.active ? "" : undefined}
                open={child.active || undefined}
              >
                <summary>{child.label}</summary>
                <ul>{railItems(child, depth + 1)}</ul>
              </details>
            )}
          </li>
        ),
        railGap,
      ),
    ]
  }
  const navigationTree = (scoped: boolean) =>
    sidebarView ? (
      <NavigationTree state={sidebarView} windowSize={windowed ? 20 : undefined} />
    ) : (
      <ul>
        {scoped && activeSection
          ? railItems(activeSection, 0)
          : siblings(
              navigation.sections,
              activeNode,
              (section) => (
                <li data-docs-nav-key={section.scope}>
                  {compact && !section.active ? (
                    <a href={firstRoute(section)}>{section.label}</a>
                  ) : (
                    <>
                      <span class="sidebar-group">{section.label}</span>
                      <ul>{railItems(section, 1)}</ul>
                    </>
                  )}
                </li>
              ),
              railGap,
            )}
      </ul>
    )
  const railNavigation = (className?: string) => (
    <nav
      class={className}
      data-docs-nav={className ? "sidebar" : "mobile-sidebar"}
      aria-label={labels.documentationNavigation}
    >
      {navigationTree(scopedRail)}
    </nav>
  )
  const fallback = (props: ThemeRegionProps) => props.children
  const Header = theme.Header ?? fallback,
    Sidebar = theme.Sidebar ?? fallback
  const Outline = theme.Outline ?? fallback,
    OutlineActions = theme.OutlineActions ?? fallback,
    Footer = theme.Footer ?? fallback
  const ArticleHeader = theme.ArticleHeader ?? fallback,
    Pagination = theme.Pagination ?? fallback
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
              preset={assets.theme?.preset}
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
          {languageControl()}
          <div class="docs-header-preferences" data-docs-nav="header-preferences">
            {dimensionControls("header")}
          </div>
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
                <path
                  fill="currentColor"
                  fill-rule="evenodd"
                  d="M8 .13c-4.42 0-8 3.6-8 8.07 0 3.57 2.3 6.58 5.47 7.65.4.08.55-.17.55-.39L6 13.96c-2.23.49-2.7-.95-2.7-.95-.35-.94-.88-1.18-.88-1.18-.73-.5.05-.5.05-.5.8.06 1.23.84 1.23.84.72 1.22 1.87.88 2.33.66.07-.52.28-.88.5-1.08-1.77-.19-3.64-.88-3.64-3.98 0-.88.32-1.6.82-2.16-.07-.2-.35-1.03.08-2.14 0 0 .68-.21 2.2.83a7.7 7.7 0 0 1 4 0c1.53-1.04 2.2-.83 2.2-.83.45 1.11.17 1.94.09 2.14.52.56.82 1.28.82 2.16 0 3.1-1.87 3.78-3.66 3.98.3.26.54.74.54 1.5v2.21c0 .22.14.47.54.4A8.1 8.1 0 0 0 16 8.2 8 8 0 0 0 8 .13"
                />
              </svg>
            </a>
          )}
        </div>
      ) : (
        !customLayout && searchControl()
      )}
      {auth && !auth.status && <AccessActions auth={auth} theme={theme} labels={labels} />}
      {!uiSdk && languageControl()}
      {fumadocs && sectionPicker(true)}
      {!uiSdk && dimensionControls("header")}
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
      {dimensionControls("sidebar")}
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
  const outlineLinks = () =>
    grouped(outline) ? renderOutline(outlineLayout(outline)) : outline.map(outlineLink)
  const markdownHref =
    auth?.status || auth?.search || !applicable
      ? undefined
      : "/" +
        (site.dimensionManifest?.documents
          .find(({ key }) => key === document.key)
          ?.contextVariants?.find(({ context }) => availableForContext(context, reading))
          ?.markdown ?? `content${document.route}index.md`)
  const agentLinks = () => (
    <>
      <a href={agentIndexHref}>llms.txt</a>
      <a href={manifestHref}>manifest.json</a>
      {markdownHref && <a href={markdownHref}>{labels.pageAsMarkdown}</a>}
    </>
  )
  const fumaHeadings =
    fumadocs && !home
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
  const editionList =
    headerLanguages.length &&
    editionState.dimensions.every(({ dimension }) => dimension === localeKey)
      ? undefined
      : editions.list
  const inlineEditionDimensions = state
    ? []
    : editions.dimensions.filter(
        ({ attrs }) => !(headerLanguages.length && attrs["data-dimension"] === localeKey),
      )
  const editionNavigation = () =>
    (headerLanguages.length ? inlineEditionDimensions.length : editions.dimensions.length) ||
    editionList ? (
      <div {...editions.root} class={fumadocs ? "edition-switchers" : undefined}>
        {inlineEditionDimensions.map((dimension) => (
          <nav {...dimension.attrs} class={fumadocs ? "edition-dimension" : undefined}>
            <span>{dimension.label}</span>
            <ul>
              {dimension.choices.map((choice) => (
                <li>
                  <EditionPart part={choice} />
                </li>
              ))}
            </ul>
          </nav>
        ))}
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
  const Heading = (props: { children: JSX.Element }) =>
    fumadocs ? (
      <header class="article-head" data-slot="docs-title">
        {props.children}
        {editionNavigation()}
      </header>
    ) : (
      props.children
    )
  const navigationRegion = () =>
    fumadocs ? (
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
      {!fumadocs && editionNavigation()}
      {dimensionControls("document-header")}
    </>
  )
  const islandPreviews = assets.script && !auth?.dynamic ? theme.islandPreviews : undefined
  const stableExampleFrames = !!assets.script && useBuiltInStyles
  const exampleStyles = new Set<string>()
  function selectExample(
    example: ExampleModule,
    variants: readonly ExampleVariant[] | undefined,
    context: Record<string, string>,
  ) {
    if (!variants)
      return !example.context ||
        resolveContext([{ context: example.context }], context).status === "exact"
        ? example
        : undefined
    const selected = resolveContext(variants, context)
    return selected.status === "exact" ? selected.value : undefined
  }
  function renderInitialExample(
    example: ExampleModule,
    context: Record<string, string>,
    placement?: ContentScope,
  ) {
    const contract = site.context
    const grant =
      contract && Object.hasOwn(contract.grants, example.id) && contract.grants[example.id]
    if (!contract || !grant) return defaultExamplePreview(example)
    const lifetime = new AbortController()
    try {
      const { bridge } = createContextBridge(
        { ...contract, grants: { [example.id]: { ...grant, write: [] } } },
        { signal: lifetime.signal, values: snapshot?.values, requested: context },
      )
      return defaultExamplePreview(example, bridge(example.id, placement, lifetime.signal))
    } catch {
      return undefined
    } finally {
      lifetime.abort()
    }
  }
  function renderExamplePreview(
    id: string,
    example: ExampleModule,
    context: Record<string, string>,
    hasCode: boolean,
    placement?: ContentScope,
  ) {
    if (auth?.dynamic) return
    const definition = islandPreviews?.["example:" + id]
    const snapshot = definition && renderIslandPreview(definition, JSON.stringify(context))
    const html = definition
      ? snapshot && "html" in snapshot
        ? snapshot.html
        : undefined
      : renderInitialExample(example, context, placement)
    if (!html) return

    const resources = assets.islandResources
    const file = example.controls?.source ?? example.source
    const resource = example.framework
      ? resources?.components[exampleModuleKey(example)]
      : resources?.examples[file]
    for (const asset of resource?.files ?? [])
      if (asset.kind === "style") exampleStyles.add("/" + asset.href)
    const controls = !!example.controls?.props.length
    return (
      <div data-docs-example-prerender="" inert aria-hidden="true">
        {(hasCode || controls) && (
          <div class="playground-toolbar">
            {hasCode && (
              <div class="playground-views">
                <span class="playground-tool" data-selected="">
                  {labels.examplePreview}
                </span>
                <span class="playground-tool">{labels.exampleCode}</span>
              </div>
            )}
            {controls && (
              <>
                <span class="playground-tool">{labels.props}</span>
                <span class="playground-tool playground-reset">
                  <ExampleResetIcon />
                </span>
              </>
            )}
          </div>
        )}
        <div class="example-body" innerHTML={html}></div>
      </div>
    )
  }
  function renderEmbeddedExamplePreview(attributes: Record<string, string>) {
    const id = attributes["data-docs-example-name"]
    const source = attributes["data-docs-example"]
    if (!id || !source) return ""
    const declared = JSON.parse(attributes["data-docs-example-context"] ?? "{}")
    const variants: ExampleVariant[] | undefined = attributes["data-docs-example-variants"]
      ? JSON.parse(attributes["data-docs-example-variants"])
      : undefined
    const context = variants ? { ...reading, ...declared } : reading
    const framework = attributes["data-docs-example-framework"] as ExampleModule["framework"]
    const example = selectExample(
      {
        id,
        source,
        framework,
        export: attributes["data-docs-example-export"],
        serverPreview: attributes["data-docs-example-server-preview"] === "off" ? false : undefined,
        context: variants ? undefined : declared,
        controls: JSON.parse(attributes["data-docs-controls"] ?? "null") ?? undefined,
        files: JSON.parse(attributes["data-docs-example-files"] ?? "null") ?? undefined,
        setup: JSON.parse(attributes["data-docs-example-setup"] ?? "null") ?? undefined,
      },
      variants,
      context,
    )
    if (!example) return ""
    return renderToString(
      () =>
        renderExamplePreview(
          id,
          example,
          context,
          !!(variants || example.files?.length || example.setup),
          JSON.parse(attributes["data-docs-example-scope"] ?? "null") ?? undefined,
        ),
      {
        noScripts: true,
      },
    )
  }
  const formatArtifact = (
    artifact: Artifact,
    section: Pick<Section, "id" | "title">,
    index: number,
  ) => {
    const body =
      renderers || islandPreviews
        ? renderArtifact(
            artifact,
            {
              document,
              section,
              source: artifact.provenance[0],
              locale: lang,
              labels,
              surface: "page",
              profile,
            },
            renderers,
            islandPreviews,
          )
        : artifact.html
    if (body !== artifact.html) checkRenderedContent(artifact, body)
    const html = highlightHtml(body, renderMath, assets.theme?.code, uiSdk, {
      annotator: assets.compileCode === false ? undefined : theme.annotateCode,
      annotations: body === artifact.html ? artifact.codeAnnotations : undefined,
      source: artifact.provenance[0]?.source,
    }).replace(
      /<details name="user-content-docs-disclosure-(\d+)"/g,
      (_, group) => `<details name="docs-disclosure-${section.id}-${index}-${group}"`,
    )
    const statuses = new Map(
      theme.ExampleStatus
        ? (artifact.embeddedExamples ?? []).flatMap((example) => {
            const verifications = site.exampleVerifications?.[example.id]
            if (!verifications) return []
            const markup = renderToString(
              () =>
                theme.ExampleStatus!({ example: example.id, verifications, locale: lang, labels }),
              { noScripts: true },
            )
            return markup ? [[example.id, markup] as const] : []
          })
        : [],
    )
    const examples = stableExampleFrames
      ? prepareExampleFrames(html, labels.exampleLoading, renderEmbeddedExamplePreview)
      : html
    const placed = statuses.size ? insertExampleStatus(examples, statuses) : examples
    return scrollableTables(uiSdk ? frameCodeHtml(placed) : placed, labels.table, uiSdk)
  }
  const renderExample = (example: NonNullable<Artifact["example"]>) => {
    const frame = {
      class: fumadocs ? "doc-preview-surface" : "example",
      "data-docs-example-frame": "",
      "data-slot": fumadocs ? "docs-preview-surface" : undefined,
    }
    const host = {
      "data-docs-example-island": example.framework && exampleModuleKey(example),
      "data-docs-example-group-fallback": example.groupFallbackHtml,
      "data-docs-example-scope": example.contextScope && JSON.stringify(example.contextScope),
      "data-docs-example-variants":
        example.variants && JSON.stringify(webExampleVariants(example.variants)),
      "data-docs-example-context": JSON.stringify(example.projectionContext ?? example.context),
      "data-docs-preload": example.preload,
      "data-docs-example": example.source,
      "data-docs-example-name": example.id,
      "data-docs-example-export": example.export,
      "data-docs-example-setup": example.setup && JSON.stringify(example.setup),
      "data-docs-example-files":
        !example.variants && example.files ? JSON.stringify(example.files) : undefined,
      "data-docs-controls": example.controls ? JSON.stringify(example.controls) : undefined,
    }
    const fallback = () => fumadocs && <p>{labels.exampleNoScript}</p>
    const context = { ...reading, ...example.projectionContext, ...example.contextScope?.values }
    const selected = selectExample(example, example.variants, context)
    return stableExampleFrames ? (
      <div {...frame} data-docs-stable-example="" tabindex="0">
        <p data-docs-example-loading="" role="status">
          {labels.exampleLoading}
        </p>
        {selected &&
          renderExamplePreview(
            example.id,
            selected,
            context,
            !!(example.variants || selected.files?.length || selected.setup),
            example.contextScope,
          )}
        <div {...host}>{fallback()}</div>
      </div>
    ) : (
      <div {...frame} {...host}>
        {fallback()}
      </div>
    )
  }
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
      state?.resolved ?? document.identity.dimensions,
      snapshot,
      (artifact) =>
        `<div class="prose">${formatArtifact(artifact, { id: "native-fragment" }, 0)}</div>`,
    )
  const content = () => (
    <>
      {auth?.status && <AccessStatus auth={auth} theme={theme} labels={labels} />}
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
                state?.definitions.find((axis) => axis.name === key)?.presentation?.valueLabels?.[
                  value
                ] ?? value,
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
  const articleMetadata = {
    "data-docs-markdown": markdownHref,
    "data-docs-context-page": contextPage,
    "data-docs-dimensions": manifest ? "" : undefined,
    "data-docs-context-bridge": site.context ? JSON.stringify(site.context) : undefined,
    "data-docs-context-identity": site.context ? JSON.stringify(document.identity) : undefined,
    "data-docs-context-snapshot": snapshot ? JSON.stringify(snapshot) : undefined,
    "data-docs-persistence-id": site.persistenceId,
    "data-docs-migrate-legacy-context": site.migrateLegacyContext ? "" : undefined,
    "data-docs-preferences": site.preferences ? JSON.stringify(site.preferences) : undefined,
    "data-docs-edition": Object.keys(document.identity.dimensions).length
      ? JSON.stringify(document.identity.dimensions)
      : undefined,
    "data-docs-edition-manager": document.identity.dimensions.packageManager,
  }
  const article = () => (
    <main id="main" {...docsChrome.article} {...(!customLayout && articleMetadata)}>
      {native ? (
        <>
          {editionNavigation()}
          {dimensionControls("document-header")}
        </>
      ) : (
        articleHeader()
      )}
      {content()}
      {pagination()}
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
              {outline.length > 1 && (
                <nav aria-label={labels.onThisPage} data-docs-toc>
                  <p>{labels.onThisPage}</p>
                  {outlineLinks()}
                </nav>
              )}
              <div class="outline-actions">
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
                  {outline.length > 1 && (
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
              </div>
            </aside>
          </div>
        ) : (
          <aside
            class={fumadocs ? "outline fumadocs-outline" : "outline"}
            data-slot="docs-outline"
            data-docs-page-region="outline"
          >
            {fumadocs ? (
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
              <nav aria-label={labels.onThisPage}>
                {outline.length > 0 && <p>{labels.onThisPage}</p>}
                {outlineLinks()}
              </nav>
            )}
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
            hidden
          />
        </footer>
      </Footer>
    )
  const Layout = customLayout ?? (!full && uiSdk ? uiSdkTheme.Layout : undefined)
  // An ArticleHeader renders inside the article region, which soft navigation replaces with the next page's, and a
  // static region adds the same markup on every page.
  const softNavigation =
    !auth?.dynamic &&
    builtIn &&
    !bare &&
    !customLayout &&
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
        data-docs-density={assets.theme?.density}
        data-docs-syntax-light={assets.theme?.code.light}
        data-docs-syntax-dark={assets.theme?.code.dark}
        data-docs-contrast={assets.theme?.contrast}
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
          {auth?.dynamic && (
            <script
              innerHTML={
                'addEventListener("pagehide",()=>{document.documentElement.style.display="none"});addEventListener("pageshow",event=>{if(event.persisted)location.reload()});'
              }
            />
          )}
          <script innerHTML={appearanceScript}></script>
          {pageResources.styles.map(({ href, feature }) => (
            <link rel="stylesheet" href={href} data-docs-style="" data-docs-page-style={feature} />
          ))}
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
                                  <nav
                                    data-slot="docs-sidebar"
                                    aria-label={labels.documentationNavigation}
                                  >
                                    {navigationTree(false)}
                                  </nav>
                                </Sidebar>
                              )
                            : navigationRegion,
                          outline: customLayout
                            ? () => (
                                <Outline {...region}>
                                  {outline.length > 0 && (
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
