import { usesReference, referenceSections, referenceNavigation } from "./reference-model.ts"
import { referenceLayout } from "./reference-layout.tsx"
import { controlMotionOffStyles } from "./motion-policy.ts"
import { ContentsIcon, IslandsOutline } from "./islands-outline.tsx"
import { themeChromeAttributes, type ChromeRegion, type ChromeItem } from "@docs-sdk-dev/core/theme"
import { placeReadingScript, prepareReadingScript } from "./reading-restore.ts"
import { contextParameter } from "@docs-sdk-dev/web/context-url"
import { createReadingDimensionControls } from "@docs-sdk-dev/web/dimension"
import { DimensionLabel } from "./dimension-label.tsx"
import { composeThemes } from "@docs-sdk-dev/solid/theme"
import { createNavigationRenderer } from "./render-navigation.tsx"
import {
  privatePageHistoryScript,
  pageContextAttributes,
  resolvePageState,
  siteDimensionSelectors,
} from "./render-page-state.ts"
import { createArtifactRenderer } from "./render-artifacts.tsx"
import { dimensionValueIds } from "@docs-sdk-dev/reader"
import { SearchTriggerContent } from "./search-trigger.tsx"
import { escapeAttribute, nativeHeadAdditions } from "./render-html.ts"

export { scrollableTables } from "./render-html.ts"
import { metadataHtml } from "@docs-sdk-dev/web/metadata"
import { nonPublicMetadata, resolveMetadata } from "@docs-sdk-dev/core/metadata"
import { planIslands } from "./island-plan.ts"
import { githubMark, siteDocumentLinks, siteQuickstart } from "./document-links.ts"
import { planPageResources } from "./page-resources.ts"
import { sidebarScrollScript } from "./sidebar-scroll.ts"
import { planNavigationChrome, productSectionNodes } from "@docs-sdk-dev/web/navigation"
import {
  docsChrome,
  resolveDocumentPresentation,
  themeSupportsSoftNavigation,
  type RegionName,
  type ThemeDimensionOptions,
  type ThemeNavigationOptions,
  type ThemeSlot,
} from "@docs-sdk-dev/web/theme"
import { appearanceScript } from "@docs-sdk-dev/web/appearance"
import {
  documentRendererProfile,
  nativeViewAnchorContractAttribute,
} from "@docs-sdk-dev/web/renderers"
import { checkRenderedDocumentAnchors } from "@docs-sdk-dev/web/content-anchors"
import {
  outlineLayout,
  resolvePresentationLayout,
  type OutlineLayout,
} from "@docs-sdk-dev/web/document"
import { anchorHref } from "@docs-sdk-dev/web/anchor-navigation"
import { firstDirectoryRoute as firstRoute } from "@docs-sdk-dev/web/navigation"
import { DocumentSectionFrame } from "@docs-sdk-dev/solid/render"
import { PresentationRegion, type PresentationRenderOptions } from "@docs-sdk-dev/solid/document"
import {
  Breadcrumb,
  NavigationTree,
  Pagination as PageNavigation,
  navigationIcon as renderIcon,
} from "@docs-sdk-dev/solid/navigation"
import { DimensionSwitcher } from "@docs-sdk-dev/solid/context"
import { PageActions } from "@docs-sdk-dev/solid/page-actions"
import { Outline as OutlineParts, OutlineLink } from "@docs-sdk-dev/solid/outline"
import { semanticOutline } from "@docs-sdk-dev/reader"
import { NoHydration, renderToString, ssr, type JSX } from "@solidjs/web"
import { createComponent } from "solid-js"
import { DocsError, pageOutline, type Artifact, type Document } from "@docs-sdk-dev/core"
import {
  editionChoiceText,
  editionParts,
  scopeBreadcrumbs,
  type EditionSwitcher,
} from "@docs-sdk-dev/core"
import type { NavigationItem, NavigationPlacement } from "@docs-sdk-dev/reader"
import baseTheme, { localLayout, localPage, scopedThemes } from "virtual:docs-theme"
import {
  createScopedThemes,
  resolveCustomDocsLayout,
  resolveDocsLayout,
  scopedStylesheets,
  scopedTokenStyles,
} from "@docs-sdk-dev/web/theme"
import DefaultPageLayout from "./registry/layout.tsx"
import {
  DocsArticle,
  DocsLayout,
  DocsRegion,
  uiSdkTheme,
  themeRenderers,
  type ThemeRegionProps,
} from "@docs-sdk-dev/solid/theme"
import type { SitePageRenderInput } from "@docs-sdk-dev/node/internal/site-build"
import { editionTextFor as editionText, fill } from "@docs-sdk-dev/web/labels"
import { AccessLink, DocsAccess } from "@docs-sdk-dev/solid/access"
import { AccessSearch } from "./auth.tsx"
import { type ContextSnapshot } from "@docs-sdk-dev/web/context-bridge"
export { loadPersistenceModules } from "virtual:docs-persistence"
import { nativePage, renderNativeView } from "virtual:docs-native-renderer"

import { prepareTabPreviews } from "./tab-preview.ts"
import { themeChangesMarkup } from "./theme-markup.ts"

export const nativeThemeMarkup =
  themeChangesMarkup(baseTheme) || Object.values(scopedThemes).some(themeChangesMarkup)
export const nativeThemeTokens = baseTheme.tokens
export const nativeThemeAnnotator = baseTheme.annotateCode
const themeFor = createScopedThemes(baseTheme, scopedThemes, composeThemes)

export { placeReadingScript } from "./reading-restore.ts"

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
      styles: assets.styles.filter((href) => {
        const feature = assets.featureStyles?.[href]
        return (
          feature !== "theme" &&
          feature !== "sidebar-theme" &&
          feature !== "sidebar-document-components"
        )
      }),
    },
    site,
    renderDefault: () => defaultHtmlPage(...args),
  })
}

function ArticleArrow(props: { direction: "prev" | "next"; pager?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      class={props.pager ? "pager-arrow" : undefined}
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d={props.direction === "prev" ? "M19 12H5m7 7-7-7 7-7" : "M5 12h14m-7-7 7 7-7 7"} />
    </svg>
  )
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
    entryEdition,
    editionModel,
    dimensionState,
    dimensionRequest,
    reading,
    applicable,
    markdownHref,
    contextPage,
    localeKey,
    pageLocale,
    lang,
    direction,
    labels,
    clientLabels,
    navigation: siteNavigation,
    outline: baseOutline,
  } = resolvePageState(inputDocument, documents, site, snapshot)
  const {
    toc,
    outlineActions: showOutlineActions,
    sidebar: sidebarSetting,
    theme: groupTheme,
  } = resolveDocumentPresentation(
    { key: canonicalDocument.key, presentation: document.presentation },
    siteNavigation,
  )
  const scopedTheme = themeFor(canonicalDocument, groupTheme)
  const theme = scopedTheme ? { ...baseTheme, ...scopedTheme.theme } : baseTheme
  const reference = usesReference(document, assets.theme) && !resolveCustomDocsLayout(theme)
  const sections = resolveCustomDocsLayout(theme)
    ? undefined
    : referenceSections(siteNavigation, documents, assets.theme, lang, reference, document.route)
  const {
    navigation,
    navigationPreset,
    chrome: configuredChrome,
  } = referenceNavigation(
    siteNavigation,
    assets.theme,
    sidebarSetting,
    theme.navigationPreset,
    reference,
    !!sections,
  )
  const switcher = () =>
    sections && (
      <div
        role="navigation"
        aria-label={labels.primaryNavigation}
        data-reference-switch=""
        data-docs-nav="reference-switch"
      >
        {sections.map((tab) => (
          <a href={tab.href} aria-current={tab.current ? "true" : undefined}>
            {tab.label}
          </a>
        ))}
      </div>
    )
  const Icon = theme.NavigationIcon
  const navigationIcon = Icon ? (name: string) => createComponent(Icon, { name }) : undefined
  const scopedStyles = scopedTokenStyles(scopedTheme, assets.themeConfig)
  const agentIndexHref = auth?.dynamic ? "/api/docs/llms.txt" : "/llms.txt"
  const manifestHref = auth?.dynamic ? "/api/docs/manifest" : "/manifest.json"
  const automaticSidebar = navigationPreset === "sidebar" || assets.theme?.skin === "fumadocs"
  const {
    viewState,
    sidebarView,
    headerView,
    products,
    productScope,
    brandLabel,
    composition,
    placed,
    links: viewLinks,
    attributes: chromeAttributes,
  } = planNavigationChrome(
    navigation,
    document.key,
    sidebarSetting,
    configuredChrome,
    navigationPreset,
  )
  const navigationView = (name: string, options: ThemeNavigationOptions = {}) => {
    const state = viewState(name, options.depth)
    if (!state?.nodes.length) return null
    const label = options.label ?? labels.primaryNavigation
    if (!options.presentation || options.presentation === "tree")
      return (
        <nav aria-label={label}>
          <NavigationTree state={state} icon={navigationIcon} />
        </nav>
      )
    const links = viewLinks(state)
    if (!links.length) return null
    const linksMarkup = () =>
      links.map(({ node, route, active }) => (
        <a
          class="docs-header-menu-link"
          href={route}
          aria-current={active ? "true" : undefined}
          data-docs-choice={node.id}
        >
          {renderIcon(node.icon, navigationIcon)}
          {node.title}
        </a>
      ))
    if (options.presentation === "links") return <nav aria-label={label}>{linksMarkup()}</nav>
    return (
      <details class="docs-header-menu" data-docs-header-menu>
        <summary class="docs-header-menu-trigger" aria-label={label}>
          {links.find(({ active }) => active)?.node.title ?? label}
        </summary>
        <nav class="docs-header-menu-panel docs-control-menu" aria-label={label}>
          {linksMarkup()}
        </nav>
      </details>
    )
  }
  const needsRegionStyles = Object.values(composition ?? {}).some((items) => items?.length)
  const showSidebar =
    sidebarSetting !== false &&
    theme.Sidebar !== null &&
    (!!assets.theme?.chrome?.selectors?.length ||
      !!composition?.primary?.length ||
      !!composition?.brand?.length ||
      !!composition?.actions?.length ||
      !!composition?.before ||
      !!composition?.after ||
      assets.theme?.chrome?.header === "hidden" ||
      automaticSidebar ||
      !!products ||
      !!sidebarView?.nodes.length ||
      !!theme.Sidebar ||
      !!theme.slots?.["navigation.drawer"] ||
      !!theme.slots?.["navigation.desktop"] ||
      !!theme.slots?.["navigation.mobile"] ||
      !!theme.slots?.["navigation.before"] ||
      !!theme.slots?.["navigation.after"])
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
  const currentLanguage = pageLocale ?? localeAxis?.default ?? lang
  const languageChoices = headerLanguages.flatMap((value) => {
    const entry = documents[0]
    const routeIn = (page: Document, value: string) => {
      const choice = editionModel.switch(page, localeKey, value, reading)
      return choice.via === "fallback" ? undefined : choice.route
    }
    const route =
      value === currentLanguage
        ? document.route
        : (routeIn(document, value) ??
          (products && identity.dimensions.version === undefined
            ? ((entry && routeIn(entry, value)) ??
              documents.find((page) => page.identity.dimensions[localeKey] === value)?.route)
            : undefined))
    return route ? [{ value, route, label: editionLabels.value("locale", value) }] : []
  })
  const languageControl = (placement: string) => {
    const mobile = placement === "drawer"
    if (languageChoices.length < 2) return null
    const menu = (
      <details data-docs-header-menu={mobile ? "drawer" : ""} data-docs-reading-choice={localeKey}>
        <summary class="docs-header-menu-trigger" aria-label={labels.editionLocale}>
          {islandsSite && <DimensionLabel label={labels.editionLocale} locale />}
          {editionLabels.value("locale", currentLanguage)}
        </summary>
        <nav class="docs-header-menu-panel docs-control-menu" aria-label={labels.editionLocale}>
          {languageChoices.map(({ value, route, label }) => (
            <a
              class="docs-header-menu-link"
              href={route}
              lang={value}
              hreflang={value}
              data-docs-choice={value}
              aria-current={value === currentLanguage ? "true" : undefined}
            >
              {label}
            </a>
          ))}
        </nav>
      </details>
    )
    return mobile ? (
      <div class="docs-header-menu docs-language-picker" data-docs-language-menu>
        <p class="docs-mobile-menu-label">{labels.editionLocale}</p>
        {menu}
      </div>
    ) : (
      menu
    )
  }
  const editionControl = (name: string, options?: ThemeDimensionOptions) => {
    const index = editionState.dimensions.findIndex((dimension) => dimension.dimension === name)
    const parts = editions.dimensions[index]
    if (
      !parts ||
      (options?.showSingle === false &&
        parts.choices.filter((choice) => choice.attrs.href).length < 2)
    )
      return null
    return (
      <DimensionSwitcher.Root
        {...parts.attrs}
        data-docs-switcher={name}
        data-docs-kind="edition"
        class={fumadocs ? "edition-dimension" : undefined}
      >
        <span>{options?.label ?? parts.label}</span>
        <DimensionSwitcher.Options>
          {parts.choices.map((choice, i) =>
            options?.unavailable === "hide" && !choice.attrs.href ? null : (
              <li>
                <DimensionSwitcher.Option
                  part={{
                    ...choice,
                    attrs: {
                      ...choice.attrs,
                      "data-docs-choice": editionState.dimensions[index]!.choices[i]!.value,
                    },
                  }}
                />
              </li>
            ),
          )}
        </DimensionSwitcher.Options>
      </DimensionSwitcher.Root>
    )
  }
  const editionPicker = (
    placement: string,
    switcher: EditionSwitcher,
    options?: ThemeDimensionOptions,
    currentLabel?: string,
  ) => {
    const choices = switcher.choices.filter(
      (choice) => choice.route || options?.unavailable === "disable",
    )
    if (choices.length + Number(currentLabel !== undefined) < (options?.showSingle ? 1 : 2))
      return null
    const { dimension } = switcher
    const semantic = dimension === localeKey ? "locale" : dimension
    const label = options?.label ?? switcher.label ?? editionLabels.dimension(semantic)
    const current = choices.find((choice) => choice.current)
    const currentValue =
      currentLabel ?? (current ? editionLabels.value(semantic, current.value) : label)
    const mobile = placement === "drawer"
    return (
      <div class="docs-header-menu" data-docs-switcher={dimension} data-docs-kind="edition">
        <details
          data-docs-header-menu={mobile ? "drawer" : ""}
          data-docs-reading-choice={dimension}
          data-docs-edition-picker
        >
          <summary class="docs-header-menu-trigger" aria-label={label}>
            <DimensionLabel label={label} locale={semantic === "locale"} />
            {currentValue}
          </summary>
          <nav
            class="docs-header-menu-panel docs-control-menu docs-control-menu--dimension"
            aria-label={label}
          >
            {currentLabel !== undefined && (
              <span
                class="docs-header-menu-link"
                data-docs-disabled-choice="@current"
                aria-disabled="true"
                aria-current="true"
              >
                {currentLabel}
              </span>
            )}
            {choices.map((choice) =>
              choice.route ? (
                <a
                  class="docs-header-menu-link"
                  href={choice.route}
                  data-docs-choice={choice.value}
                  data-via={choice.via}
                  aria-current={choice.current ? "true" : undefined}
                  hreflang={semantic === "locale" ? (choice.fallback ?? choice.value) : undefined}
                >
                  {editionChoiceText(semantic, choice, editionLabels)}
                </a>
              ) : (
                <span
                  class="docs-header-menu-link"
                  data-docs-disabled-choice={choice.value}
                  aria-disabled="true"
                >
                  {editionChoiceText(semantic, choice, editionLabels)}
                </span>
              ),
            )}
          </nav>
        </details>
      </div>
    )
  }
  const selectorPlan = siteDimensionSelectors(
    document,
    dimensionState.definitions,
    assets.theme?.chrome?.selectors,
    products ? [localeKey] : [],
  )
  const readingControls = createReadingDimensionControls({
    ...dimensionState,
    editions: editionState.dimensions,
    text: editionLabels,
    choices: (name) => runtime?.choices(identity, name, dimensionRequest) ?? [],
  })
  const controlsFor = (
    placement: string,
    name?: string,
    options?: ThemeDimensionOptions,
    exclude: readonly string[] = [],
  ) =>
    readingControls(placement, name).flatMap((control) => {
      const key = control.kind === "edition" ? control.name : control.props.name
      if (exclude.includes(key) || (!name && selectorPlan.inline.has(key))) return []
      if (control.kind === "edition") {
        if (options?.presentation === "picker")
          return [editionPicker(placement, control.switcher, options)]
        if (options?.presentation === "links") return [editionControl(control.name, options)]
        if (
          control.name === localeKey &&
          (placement === "header" || placement === "drawer") &&
          headerLanguages.length
        )
          return [languageControl(placement)]
        return [editionControl(control.name)]
      }
      return runtime
        ? [
            <DimensionSwitcher.Preference
              {...control.props}
              label={options?.label ?? control.props.label}
              hideSingle={options?.showSingle === false}
              leading={
                (placement === "header" || placement === "drawer") && (
                  <DimensionLabel label={options?.label ?? control.props.label} />
                )
              }
            />,
          ]
        : []
    })
  const dimensionControls = (placement: string, name?: string, options?: ThemeDimensionOptions) => {
    const controls = controlsFor(placement, name, options)
    const entry = options?.entry
    if (!name || !entry || options?.presentation !== "picker" || controls.some(Boolean))
      return controls

    const fallback = entryEdition(name, entry)
    return fallback ? editionPicker(placement, fallback, options, entry.currentLabel) : controls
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
  const themeLayout = resolveCustomDocsLayout(theme, full)
  const customLayout =
    native?.view.layout === "custom"
      ? (native.page.Layout ?? themeLayout)
      : reference
        ? referenceLayout(
            showSidebar,
            theme.referenceEntry,
            theme.reference,
            switcher,
            assets.theme?.referenceStyle === "islands",
          )
        : themeLayout
  const home = document.presentation?.layout === "home"
  const actions = home ? (document.presentation?.actions ?? []) : []
  const { edit, repository } = siteDocumentLinks(document, site)
  // The navigation label of the page's scope; pages outside the navigation, such as the 404 page, show none.
  const scope = navigation.groups.find((group) => group.scope === document.identity.scope)?.label
  const fumadocs = assets.theme?.skin === "fumadocs"
  const useBuiltInStyles = (assets.theme?.cssMode ?? "extend") === "extend"
  const uiSdk = !fumadocs
  const islandsSite = uiSdk && useBuiltInStyles && !customLayout
  const islands = islandsSite && assets.theme?.preset === "default"
  const chrome =
    islands && configuredChrome
      ? {
          ...configuredChrome,
          footer: configuredChrome.footer === "hidden" ? undefined : configuredChrome.footer,
          mobileFooter:
            configuredChrome.mobileFooter === "hidden" ? undefined : configuredChrome.mobileFooter,
        }
      : configuredChrome
  const selectors = chrome?.selectors
  const integratedDimensions = islandsSite && (!!products || !!selectors?.length)
  // Keep the leading language control in the language treatment only when it
  // is first in the authored stack. Other authored ordering is preserved.
  const sidebarLocale = integratedDimensions && selectorPlan.names[0] === localeKey
  const sidebarControls = integratedDimensions
    ? selectorPlan.names.slice(Number(sidebarLocale))
    : []
  const integratedControl = (placement: string, name: string) =>
    dimensionControls(placement, name, { showSingle: false, presentation: "picker" })
  const headerLanguage = sidebarLocale && languageChoices.length > 1
  const sidebarDimensions = headerLanguage || sidebarControls.length > 0
  const showHeaderDimensions =
    islandsSite && (sidebarDimensions || theme.slots?.["header.dimensions"] !== undefined)
  // A direct link can enable another selector. Resolve its initial rows with
  // the same scoped model as the server, before the sidebar measures its height.
  const preferencePreview = () => {
    if (!runtime || !assets.script) return
    const axes = dimensionState.definitions.filter((axis) => sidebarControls.includes(axis.name))
    const changes = axes.flatMap((axis) => {
      if (axis.url === false || !axes.some((other) => other.dependencies?.includes(axis.id)))
        return []
      return (dimensionState.available[axis.name] ?? []).flatMap((value) => {
        if (value === reading[axis.name]) return []
        const next = runtime.inspect(identity, {
          ...dimensionRequest,
          requested: { ...dimensionRequest.requested, [axis.name]: value },
        })
        const rows = axes.flatMap(({ name, presentation }) => {
          const selected = next.effective[name]
          if (reading[name] === selected) return []
          const label = selected && (presentation?.valueLabels?.[selected] ?? selected)
          return [[name, label]]
        })
        return rows.length ? [[contextParameter(axis.name), value, rows]] : []
      })
    })
    if (!changes.length) return
    const data = JSON.stringify(changes).replaceAll("<", "\\u003c")
    return (
      <script
        innerHTML={`{
      const params = new URLSearchParams(location.search)
      for (const [key, value, rows] of ${data}) {
        if (params.get(key) !== value) continue
        for (const host of document.currentScript.previousElementSibling.children) {
          const row = rows.find(([name]) => name === host.dataset.docsSwitcher)
          if (!row) continue
          host.hidden = !row[1]
          const choice = host.querySelector('[data-slot="edition-choice"]')
          if (choice && row[1]) choice.textContent = row[1]
        }
      }
    }`}
      />
    )
  }
  const appearanceControls = () => (
    <>
      {islandsSite && (
        <div
          class="appearance footer-appearance"
          data-docs-appearance
          data-docs-appearance-select
          data-docs-appearance-preset="default"
          data-docs-appearance-eager
          hidden
        >
          <div data-docs-appearance-control />
        </div>
      )}
      <div
        class={uiSdk ? "appearance footer-appearance" : "appearance"}
        data-docs-appearance
        data-docs-appearance-preset={islandsSite ? "other" : undefined}
        data-docs-appearance-eager={!useBuiltInStyles ? "" : undefined}
        hidden
      />
    </>
  )
  const appearanceSlot = (
    position: "footer" | "header" | "sidebar" | "drawer" | "outline" | "article-end",
  ) => (
    <div
      data-docs-appearance-location={position}
      style="display:var(--docs-appearance-slot-display,contents)"
    >
      {position === "footer" && appearanceControls()}
    </div>
  )
  const headingAnchors = islandsSite ? islands && chrome?.headingAnchors !== "off" : undefined
  const { formatArtifact, renderExample, exampleStyles } = createArtifactRenderer({
    document,
    assets,
    site,
    snapshot,
    reading,
    labels,
    lang,
    profile,
    theme,
    renderers,
    useBuiltInStyles,
    headingAnchors,
    fumadocs,
    uiSdk,
  })
  const preparedExamples = new Map<Artifact, ReturnType<typeof formatArtifact>>()
  let hasInstallation = false
  const outlineSections =
    !native &&
    document.sections.map((section) => ({
      ...section,
      artifacts: section.artifacts.map((artifact, index) => {
        if (!artifact.example && !artifact.embeddedExamples?.length) return artifact
        const prepared = formatArtifact(artifact, section, index)
        preparedExamples.set(artifact, prepared)
        if (!prepared.outline.length) return artifact
        hasInstallation = true
        return { ...artifact, outline: [...(artifact.outline ?? []), ...prepared.outline] }
      }),
    }))
  const outlineView = document.outlineView === undefined ? site.outlineView : document.outlineView
  // Sections shown through a presentation item leave the article body and its outline on the Web only.
  const presentation = resolvePresentationLayout(document, {
    layers: [theme.presentation?.items, assets.theme?.presentation?.items],
    renderers: Object.keys(theme.presentation?.renderers ?? {}),
  })
  const bodySections = (sections: typeof document.sections) =>
    presentation.replaced.size
      ? sections.filter((section) => !presentation.replaced.has(section.id))
      : sections
  const outline =
    (hasInstallation && outlineSections) || presentation.replaced.size
      ? pageOutline(
          { ...document, sections: bodySections(outlineSections || document.sections) },
          outlineView ?? undefined,
        )
      : baseOutline
  const outlineRange = islandsSite && toc && outline.length > 1
  function hasDisclosure(nodes: readonly NavigationPlacement[]): boolean {
    return nodes.some(
      (node) => node.children && (node.collapsible !== false || hasDisclosure(node.children)),
    )
  }
  const sidebarDisclosure =
    islands &&
    showSidebar &&
    (!!theme.Sidebar ||
      (products
        ? products.state.nodes.some((group) => hasDisclosure(group.children ?? [group]))
        : sidebarView
          ? hasDisclosure(sidebarView.nodes)
          : navigation.sections.some((section) => section.children.length > 0)))
  const outlineMarkdown = islandsSite && document.key === "404" ? undefined : markdownHref
  const outlineTop = toc && outline.length > 1
  const authoredOutlineActions = composition.outlineActions
  const hasOutlineActions =
    showOutlineActions &&
    ((authoredOutlineActions
      ? authoredOutlineActions.length > 0
      : outlineMarkdown || outlineTop || edit) ||
      theme.OutlineActions ||
      theme.slots?.["outline.actions"])
  const hasOutlineRail = !full && !home && applicable && (!islandsSite || document.key !== "404")
  const hasCompactOutline = hasOutlineRail && toc && outline.length > 0
  // Supplemental items (links, metadata, source) sit between the outline and its actions.
  const hasOutlineAfter =
    presentation.region("outline.after").length > 0 || !!theme.slots?.["outline.after"]
  const hasOutlineSupplement = hasOutlineAfter || presentation.region("outline.before").length > 0
  const hasCompactActions =
    islandsSite &&
    applicable &&
    document.key !== "404" &&
    !hasCompactOutline &&
    (hasOutlineActions || hasOutlineSupplement)
  const quickstartHref = uiSdk ? siteQuickstart(documents) : undefined
  const pageResources = planPageResources(document, assets, {
    reference,
    native: native?.view,
    customRenderers: !!(
      localPage ||
      (customLayout && !reference) ||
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
    outlineRange,
    repository: islandsSite && !!repository,
    presentation: presentation.items.length > 0,
    sidebarDisclosure,
    standaloneFooter: uiSdk && (!islands || !!theme.Footer),
    wideArticleActions: hasCompactActions && !hasOutlineRail ? true : undefined,
    chrome: needsRegionStyles ? chrome : { ...chrome, regions: undefined },
    dimensions: !!(
      manifest ||
      products ||
      editionState.dimensions.length ||
      theme.slots?.["navigation.filters"]
    ),
    sidebarHeaderControls:
      islandsSite && !!(quickstartHref || headerView || theme.slots?.["header.navigation"]),
    integratedDimensions:
      sidebarDimensions ||
      !!theme.slots?.["header.dimensions"] ||
      !!theme.slots?.["navigation.drawer"],
  })
  const resourcePlan = pageResources.islands
  const scrollToTop = islands ? (chrome?.scrollToTop ?? "auto") : "on"
  const drawerDimensions = () =>
    sidebarDimensions && (
      <div
        class="docs-drawer-dimensions"
        style="display:var(--docs-dimension-stack-display,contents)"
      >
        {headerLanguage && dimensionControls("drawer", localeKey)}
        {sidebarControls.flatMap((name) => integratedControl("drawer", name))}
      </div>
    )
  const mobileSwitchers = () =>
    uiSdk && (
      <div class="docs-mobile-switchers">
        {productBrand(true)}
        {compose("brand", true)}
        {compose("primary", true)}
        {compose("actions", true)}
        {compose("before", true)}
        <Slot name="navigation.drawer">{integratedDimensions && drawerDimensions()}</Slot>
        {!integratedDimensions && drawerDimensions()}
      </div>
    )
  const { groups, railNavigation, navigationTree, productSections, scopedRail, activeSection } =
    createNavigationRenderer({
      navigation,
      outline,
      labels,
      sidebar: site.sidebar,
      sidebarView,
      products,
      compact,
      windowed,
      fumadocs,
      icon: navigationIcon,
      uiSdk,
      home,
      mobileSwitchers,
      automatic: automaticSidebar,
    })
  const regionComponent = (name: RegionName) => (props: ThemeRegionProps) => (
    <DocsRegion {...props} theme={theme} select={{ name }} />
  )
  const Slot = (props: { name: ThemeSlot; children?: JSX.Element }) => (
    <DocsRegion {...region} theme={theme} select={{ slot: props.name }}>
      {props.children ?? null}
    </DocsRegion>
  )
  const Header = regionComponent("Header")
  const Sidebar = regionComponent("Sidebar")
  const Outline = regionComponent("Outline")
  const OutlineActions = regionComponent("OutlineActions")
  const Footer = regionComponent("Footer")
  const ArticleHeader = regionComponent("ArticleHeader")
  const Pagination = regionComponent("Pagination")
  const appearance = assets.theme?.appearance ?? "system"
  const region = {
    dimensionControls,
    navigationView,
    editionList: () => editionNavigation(true),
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
  const searchLocales = Object.keys(site.search ?? {}).filter((locale) => locale !== "all")
  const searchControl = (proxy = false) =>
    auth?.dynamic ? (
      !auth.status && <AccessLink href="/api/docs/search-page" text={labels.search} />
    ) : (
      <div
        class={fumadocs ? "search topbar-controls" : "search"}
        data-docs-search={proxy ? undefined : ""}
        data-docs-search-proxy={proxy ? "" : undefined}
        data-docs-search-delegated={!proxy && placed.has("search") ? "" : undefined}
        data-docs-locale-dimension={localeKey === "locale" ? undefined : localeKey}
        data-docs-context={JSON.stringify(document.identity.dimensions)}
        data-docs-search-scope={fumadocs ? document.identity.scope : undefined}
        data-docs-search-filter-placement={
          chrome?.searchFilterPlacement && JSON.stringify(chrome.searchFilterPlacement)
        }
        data-docs-search-product={productScope?.product.id}
        data-docs-search-product-title={productScope?.product.title}
        data-docs-search-products={
          uiSdk && productScope
            ? JSON.stringify(
                productScope.products.map((product) => ({
                  value: product.id,
                  label: product.title,
                  description: product.description,
                  sections: productSectionNodes(product).map(({ id, title }) => ({
                    value: id,
                    label: title,
                  })),
                })),
              )
            : undefined
        }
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
            style={!proxy && placed.has("search") ? { display: "none" } : undefined}
            aria-label={labels.search}
            disabled={!proxy}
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
  const brandPage =
    products?.products.length === 1 && pageLocale !== site.editions?.defaultLocale
      ? documents.find(({ route }) => route === docsChrome.brand.href)
      : undefined
  const brandHref = brandPage && editionModel.switch(brandPage, localeKey, lang).route
  const productBrand = (mobile = false) =>
    products &&
    products.products.length > 1 && (
      <div
        class="docs-header-menu docs-product-brand"
        data-docs-nav={mobile ? undefined : "product"}
      >
        {mobile && (
          <p class="docs-mobile-menu-label">
            {brandLabel ??
              (productScope
                ? fill(labels.productNavigation, { name: "" }).trim()
                : labels.primaryNavigation)}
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
          data-docs-reading-choice={productScope ? "product" : undefined}
        >
          <summary
            class="docs-header-menu-trigger"
            aria-label={
              brandLabel ??
              (productScope
                ? fill(labels.productNavigation, { name: products.product.title })
                : products.product.title)
            }
            data-docs-product-prefix={!mobile ? products.prefix : undefined}
          >
            {!mobile && products.prefix
              ? products.product.title.slice(products.prefix.length + 1)
              : products.product.title}
          </summary>
          <div class="docs-header-menu-panel docs-control-menu docs-control-menu--product">
            {products.products.map((option) => (
              <a
                class="docs-header-menu-link"
                href={option.route}
                data-docs-product={productScope ? option.id : undefined}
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
  const quickstart = () =>
    quickstartHref && (
      <a class="ui-quickstart" href={quickstartHref}>
        {labels.quickstart}
      </a>
    )
  const repoLink = () =>
    repository && (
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
    )
  const renderItem = (item: ChromeItem, mobile: boolean): JSX.Element => {
    if ("action" in item)
      return item.action === "search"
        ? searchControl(true)
        : item.action === "repository"
          ? repoLink()
          : item.action === "quickstart"
            ? quickstart()
            : renderItem({ component: item.action }, mobile)
    if ("href" in item)
      return (
        <a href={item.href} aria-current={item.href === document.route ? "page" : undefined}>
          {renderIcon(item.icon, navigationIcon)}
          {item.label}
        </a>
      )
    if ("component" in item) {
      const component = theme.chromeComponents?.[item.component]
      if (!component || !Object.hasOwn(theme.chromeComponents!, item.component))
        throw new DocsError("DOCS_SITE_INVALID", "Unknown chrome component " + item.component)
      return createComponent(component, { ...region, children: null })
    }
    if ("view" in item)
      return navigationView(item.view, {
        depth: item.depth,
        label: item.label,
        presentation:
          item.presentation === "brand"
            ? "picker"
            : item.presentation === "picker" || item.presentation === "tree"
              ? item.presentation
              : "links",
      })
    return dimensionControls(mobile ? "drawer" : "header", item.dimension, {
      label: item.label,
      showSingle: item.showSingle ?? false,
      presentation: !item.presentation || item.presentation === "picker" ? "picker" : "links",
    })
  }
  const compose = (name: ChromeRegion, mobile = false) => {
    const items = composition?.[name]
    if (!items?.length) return null
    return (
      <div
        class="docs-composition"
        data-region={name}
        data-docs-nav={mobile || name === "article" ? undefined : "chrome-" + name}
      >
        {items.map((item) => (
          <div {...chromeAttributes(item, reading)}>{renderItem(item, mobile)}</div>
        ))}
      </div>
    )
  }
  const headerContents = () => (
    <>
      <Slot name="header.start" />
      <Slot name="brand.before" />
      {products && products.products.length > 1 ? (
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
        <a class={docsChrome.brand.className} href={brandHref ?? docsChrome.brand.href}>
          {site.title}
        </a>
      )}
      <Slot name="brand.after" />
      {switcher()}
      {compose("brand")}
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
      <Slot name="header.navigation">
        {composition?.primary ? (
          compose("primary")
        ) : products ? (
          productSections("header")
        ) : headerView?.nodes.length ? (
          <nav aria-label={labels.primaryNavigation} {...docsChrome.primaryNavigation}>
            <NavigationTree state={headerView} icon={navigationIcon} />
          </nav>
        ) : null}
      </Slot>
      {uiSdk ? (
        <div class={docsChrome.headerActions.className}>
          {!placed.has("quickstart") && quickstart()}
          <Slot name="header.end">
            {showHeaderDimensions && (
              <div
                class="docs-header-dimensions"
                style="display:var(--docs-dimension-stack-display,contents)"
              >
                {theme.slots?.["header.dimensions"] !== undefined ? (
                  <div class="docs-header-preferences" data-docs-nav="header-preferences">
                    <Slot name="header.dimensions" />
                  </div>
                ) : (
                  <>
                    {headerLanguage && (
                      <div
                        class="docs-header-menu docs-language-picker"
                        data-docs-nav="language"
                        data-docs-language-menu
                      >
                        {dimensionControls("header", localeKey)}
                      </div>
                    )}
                    {sidebarControls.length > 0 && (
                      <div class="docs-header-preferences" data-docs-nav="header-preferences">
                        {sidebarControls.flatMap((name) => integratedControl("header", name))}
                      </div>
                    )}
                    {preferencePreview()}
                  </>
                )}
              </div>
            )}
            {islandsSite && appearanceSlot("header")}
            {(!customLayout || reference) && searchControl()}
            {!placed.has("repository") && repoLink()}
            {compose("actions")}
          </Slot>
        </div>
      ) : (
        <Slot name="header.end">{!customLayout && searchControl()}</Slot>
      )}
      {auth && !auth.status && <DocsAccess {...auth} theme={theme} labels={labels} />}

      {fumadocs && sectionPicker(true)}
    </>
  )
  const docked =
    islands &&
    (chrome?.header === "hidden" ||
      (chrome?.header !== "top" &&
        !!(composition?.brand || composition?.primary || composition?.actions))) &&
    showSidebar &&
    !full &&
    !home
  const header = () =>
    docked ? (
      <div class="docs-mobile-bar-space" />
    ) : (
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
      {filters("sidebar")}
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
          <div class="nav-desktop">
            <Slot name="navigation.desktop">
              {islandsSite && productSections("sidebar")}
              {compose("before")}
              {groups(true)}
              {compose("after")}
            </Slot>
          </div>
          {islandsSite && appearanceSlot("sidebar")}
          <details class="nav-mobile">
            <summary>
              {uiSdk ? <span class="visually-hidden">{labels.menu}</span> : labels.menu}
            </summary>
            <div class="drawer-content">
              <Slot name="navigation.mobile">{groups(false, islandsSite)}</Slot>
              {composition?.after && (
                <div data-docs-nav="mobile-after">{compose("after", true)}</div>
              )}
              {integratedDimensions && filters("drawer")}
              {islandsSite && appearanceSlot("drawer")}
            </div>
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
  const agentLinks = () => (
    <>
      <a href={agentIndexHref}>llms.txt</a>
      <a href={manifestHref}>manifest.json</a>
      {markdownHref && (
        <a href={markdownHref} data-docs-footer-page-link>
          {labels.pageAsMarkdown}
        </a>
      )}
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
  const pickerRoutes = new Set([
    ...(sidebarLocale && languageChoices.length > 1
      ? languageChoices.map(({ route }) => route)
      : []),
  ])
  const hasAdditionalEditions = editionState.editions.some(
    ({ document, current }) => !current && !pickerRoutes.has(document.route),
  )
  const editionNavigation = (explicit = false) =>
    editionList && (explicit || hasAdditionalEditions) ? (
      <div {...editions.root} class={fumadocs ? "edition-switchers" : undefined}>
        <details {...editionList.attrs} class={fumadocs ? "edition-list" : undefined}>
          <summary>{editionList.summary}</summary>
          <nav aria-label={editionList.summary}>
            <ul>
              {editionList.items.map((item) => (
                <li>
                  <DimensionSwitcher.Option part={item} />
                </li>
              ))}
            </ul>
          </nav>
        </details>
      </div>
    ) : null
  const filters = (position?: "sidebar" | "drawer") => (
    <div
      data-docs-nav={position === "drawer" ? "drawer-filters" : "reading-filters"}
      data-docs-filters-in-drawer={integratedDimensions && position === "sidebar" ? "" : undefined}
    >
      <Slot name="navigation.filters">
        {integratedDimensions &&
          !selectors &&
          editionState.dimensions.some(({ dimension }) => dimension !== localeKey) &&
          editionNavigation()}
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
    full || !showSidebar ? (
      (fumadocs || integratedDimensions || theme.slots?.["navigation.filters"]) && (
        <div class="docs-navigation-filters">
          {fumadocs && header()}
          {filters()}
        </div>
      )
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
      <div class="ui-sidebar-rail">
        {docked && (
          <Header {...region}>
            <div class="bar docs-docked" data-slot={docsChrome.header["data-slot"]}>
              {headerContents()}
            </div>
          </Header>
        )}
        {sidebar()}
      </div>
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
        {compose("article")}
        {home ? (
          <header class={fumadocs ? "article-head" : "hero"}>
            <h1>{site.title}</h1>
            {document.description && (
              <p class={fumadocs ? "intro" : "lead"}>{document.description}</p>
            )}
            {presentationRegion("article.header")}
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
                  <div class="article-neighbors" data-docs-article-title-navigation>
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
                            <ArticleArrow direction={direction} />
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
            {presentationRegion("article.header")}
          </Heading>
        )}
      </ArticleHeader>
    </>
  )
  type BodySection = (typeof document.sections)[number]
  const sectionArtifacts = (section: BodySection) =>
    section.artifacts.map((artifact, index) => {
      const prepared = preparedExamples.get(artifact) ?? formatArtifact(artifact, section, index)
      // Standalone examples need the same article scope as inline MDX, including
      // their sibling setup section and the portable fallback before hydration.
      const standalone = islandsSite && assets.script && artifact.example
      const prose = () => (
        <div
          class={standalone ? undefined : "prose"}
          data-docs-motion-block={
            (document.presentation?.motion ?? site.motion) ? artifact.blockId : undefined
          }
          data-docs-example-fallback={artifact.example ? "" : undefined}
          innerHTML={prepared.html}
        ></div>
      )
      return (
        <>
          {standalone ? (
            <div class="prose">{renderExample(standalone, prose, prepared.standaloneAnchor)}</div>
          ) : assets.script && artifact.example ? (
            renderExample(artifact.example, prose, prepared.standaloneAnchor)
          ) : (
            prose()
          )}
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
      )
    })
  const presentationOptions: PresentationRenderOptions = {
    document,
    locale: lang,
    labels,
    renderers: theme.presentation?.renderers,
    icon: navigationIcon,
    section: (id) => {
      const section = document.sections.find((candidate) => candidate.id === id)
      return section && <div data-docs-presentation-section={id}>{sectionArtifacts(section)}</div>
    },
  }
  const presentationRegion = (
    name: Parameters<typeof presentation.region>[0] | "content" | "content.end",
    items = name === "content.end"
      ? presentation.trailing
      : name === "content"
        ? []
        : presentation.region(name),
  ) => <PresentationRegion region={name} items={items} options={presentationOptions} />
  const semanticBody = () => (
    <>
      {bodySections(document.sections).map((section) => (
        <>
          {presentationRegion("content", presentation.around(section.id, "before"))}
          <DocumentSectionFrame
            id={section.id}
            title={section.title}
            titleHref={islandsSite && section.title ? anchorHref(section.id) : undefined}
            titleLinkEnabled={headingAnchors}
            contextSection={site.context && section.id}
            class={
              fumadocs && section.artifacts.some((artifact) => artifact.example)
                ? "doc-preview"
                : undefined
            }
          >
            {sectionArtifacts(section)}
          </DocumentSectionFrame>
          {presentationRegion("content", presentation.around(section.id, "after"))}
        </>
      ))}
      {presentationRegion("content.end")}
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
        `<div class="prose">${formatArtifact(artifact, { id: "native-fragment" }, 0).html}</div>`,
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
          data-docs-article-bottom-navigation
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
                  ) : islandsSite ? (
                    <>
                      <ArticleArrow direction={direction} pager />
                      <div class="pager-caption">
                        <span>{label}</span>
                        <span class="pager-title">{neighbor.title}</span>
                      </div>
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
      <DocsArticle
        {...region}
        theme={theme}
        regions={{
          articleHeader: !native || native.view.bodyOnly ? articleHeader : undefined,
          content,
          pagination,
          before: () => presentationRegion("article.before"),
          after: () => presentationRegion("article.after"),
        }}
      />
      {islandsSite && (
        <>
          {!hasCompactOutline &&
            (hasOutlineActions || hasOutlineSupplement) &&
            (!hasCompactActions || !hasOutlineRail) && (
              <div data-docs-article-actions={hasCompactActions ? "wide" : ""}>
                {outlineSupplement(true)}
                {outlineActions()}
              </div>
            )}
          {appearanceSlot("article-end")}
        </>
      )}
    </main>
  )
  function outlineAction(item: ChromeItem, index?: number) {
    const attributes = {
      "data-docs-chrome-index": index,
      "data-docs-visible-when": item.when ? JSON.stringify(item.when) : undefined,
      hidden:
        item.when && Object.entries(item.when).some(([name, value]) => reading[name] !== value),
    }
    const external = () => (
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
    )
    if ("href" in item)
      return (
        <a {...attributes} href={item.href}>
          {renderIcon(item.icon, navigationIcon)}
          {item.label}
        </a>
      )
    if (!("action" in item)) return null
    if (item.action === "markdown" && outlineMarkdown)
      return (
        <a
          {...attributes}
          href={outlineMarkdown}
          target="_blank"
          rel="noreferrer"
          data-docs-open-markdown
        >
          {labels.openAsMarkdown}
          {external()}
        </a>
      )
    if (item.action === "edit" && edit)
      return (
        <a {...attributes} class="edit" href={edit}>
          {labels.editPage}
          {external()}
        </a>
      )
    if (item.action === "back-to-top" && outlineTop)
      return (
        <a
          {...attributes}
          class="back-to-top"
          href="#"
          data-docs-scroll-top-action
          data-docs-scroll-to-top={scrollToTop}
          inert={scrollToTop !== "on"}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 19V6m-5 5 5-5 5 5" />
          </svg>
          {labels.backToTop}
        </a>
      )
    if (
      (item.action === "copy" || item.action === "chatgpt" || item.action === "claude") &&
      outlineMarkdown &&
      !document.access
    )
      return (
        <div {...attributes}>
          <PageActions
            document={document}
            locale={pageLocale}
            labels={labels}
            options={{
              placement: "outline",
              markdown: () => outlineMarkdown,
              url: site.root,
              targets: [item.action],
            }}
          />
        </div>
      )
    return null
  }
  const outlineActions = () =>
    hasOutlineActions && (
      <div class="outline-actions">
        <Slot name="outline.actions">
          <OutlineActions {...region}>
            {authoredOutlineActions
              ? authoredOutlineActions.map(outlineAction)
              : (["markdown", "edit", "back-to-top"] as const).map((action) =>
                  outlineAction({ action }),
                )}
          </OutlineActions>
        </Slot>
      </div>
    )
  const outlineSupplement = (compact = false) =>
    (compact ? hasOutlineSupplement : hasOutlineAfter) && (
      <div class="outline-supplement" data-docs-outline-supplement="">
        {compact && presentationRegion("outline.before")}
        <Slot name="outline.after">{presentationRegion("outline.after")}</Slot>
      </div>
    )
  const compactOutline = () =>
    (hasCompactActions ||
      (hasCompactOutline && (islandsSite || theme.slots?.["outline.compact"]))) && (
      <Slot name="outline.compact">
        <IslandsOutline
          label={labels.onThisPage}
          supplement={outlineSupplement(true)}
          actions={outlineActions()}
          viewportRange={outlineRange}
        >
          {hasCompactOutline && outlineLinks()}
        </IslandsOutline>
      </Slot>
    )
  const desktopOutline = () =>
    !hasOutlineRail ? (
      hasCompactActions && (
        <div
          class={docsChrome.outlineRail.className}
          style="display:contents"
          data-docs-page-region="outline"
        >
          {compactOutline()}
        </div>
      )
    ) : (
      <Outline {...region}>
        {uiSdk ? (
          <div
            class={docsChrome.outlineRail.className}
            data-docs-page-region={docsChrome.outlineRail["data-docs-page-region"]}
          >
            {compactOutline()}
            <aside class="outline" data-slot="docs-outline">
              <Slot name="outline.before">{presentationRegion("outline.before")}</Slot>
              {compose("outline")}
              {toc && (outline.length > 1 || conditionalOutline) && (
                <OutlineParts.Root
                  aria-label={labels.onThisPage}
                  data-docs-outline-range={outlineRange ? "" : undefined}
                  data-docs-conditional-outline={conditionalOutline ? "" : undefined}
                  hidden={conditionalOutline && outline.every((entry) => entry.hidden)}
                >
                  <p>
                    {islands && <ContentsIcon />}
                    {labels.onThisPage}
                  </p>
                  {outlineLinks()}
                </OutlineParts.Root>
              )}
              {outlineSupplement()}
              {outlineActions()}
            </aside>
            {islandsSite && appearanceSlot("outline")}
          </div>
        ) : (
          <aside
            class={fumadocs ? "outline fumadocs-outline" : "outline"}
            data-slot="docs-outline"
            data-docs-page-region="outline"
          >
            <Slot name="outline.before">{presentationRegion("outline.before")}</Slot>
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
            {outlineSupplement()}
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
                  {edit && (
                    <a href={edit} data-docs-footer-page-link>
                      {labels.editPage}
                    </a>
                  )}
                </nav>
              </details>
            </>
          ) : (
            <>
              <span>{labels.forAgents}</span>
              {agentLinks()}
            </>
          )}
          <Slot name="footer.appearance">
            {islandsSite ? appearanceSlot("footer") : appearanceControls()}
          </Slot>
        </footer>
      </Footer>
    )
  const Layout =
    customLayout ??
    (uiSdk && (!localLayout || !full) ? resolveDocsLayout(uiSdkTheme, "page", full) : undefined)
  // An ArticleHeader renders inside the article region, which soft navigation replaces with the next page's, and a
  // static region adds the same markup on every page.
  const softNavigation =
    !auth?.dynamic &&
    builtIn &&
    !bare &&
    !customLayout &&
    themeSupportsSoftNavigation({
      ...theme,
      slots: {
        ...theme.slots,
        // The Islands header patches header-preferences on each document.
        ...(islandsSite && { "header.dimensions": null }),
        // These drawer branches render the slot inside the patched mobile-sidebar.
        ...(islandsSite &&
          (products || sidebarView || automaticSidebar) && {
            "navigation.drawer": null,
          }),
      },
    })
  const restoreReading = softNavigation && islands
  const PageLayout = localLayout ?? (fumadocs ? DefaultPageLayout : undefined)
  const themeLayoutContent = Layout
    ? () => (
        <DocsLayout
          outline={toc ? outline : []}
          surface="page"
          theme={full ? { FullLayout: Layout } : { Layout }}
          full={full}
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
          navigationView={navigationView}
          editionList={region.editionList}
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
                    {showSidebar && (automaticSidebar || sidebarView) && (
                      <nav data-slot="docs-sidebar" aria-label={labels.documentationNavigation}>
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
                    <Slot name="outline.before">{presentationRegion("outline.before")}</Slot>
                    {toc && outline.length > 0 && (
                      <OutlineParts.Root data-slot="docs-outline" aria-label={labels.onThisPage}>
                        {grouped(outline) ? (
                          renderOutline(outlineLayout(outline))
                        ) : (
                          <ul>
                            {outline.map((item) => (
                              <li>{outlineLink(item)}</li>
                            ))}
                          </ul>
                        )}
                      </OutlineParts.Root>
                    )}
                    {outlineSupplement()}
                    {outlineActions()}
                  </Outline>
                )
              : desktopOutline,
          }}
        />
      )
    : undefined
  const page = renderToString(() => (
    <NoHydration>
      <html
        lang={lang}
        dir={direction}
        data-docs-root="/"
        data-docs-site-root=""
        data-docs-islands-site={islandsSite || reference ? "" : undefined}
        data-docs-chrome-layout={islandsSite ? "" : undefined}
        data-docs-islands-theme={islands || reference ? "" : undefined}
        data-docs-ui-motion-off={
          site.motion === false || assets.theme?.cssMode === "none" ? "" : undefined
        }
        {...themeChromeAttributes(chrome)}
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
          {site.motion === false && <style>{controlMotionOffStyles}</style>}
          {theme.blockPaintUntilDocumentReady && (
            <link
              rel="expect"
              href="#docs-document-ready"
              blocking="render"
              media="(prefers-reduced-motion: no-preference)"
            />
          )}
          {assets.script && clientLabels && (
            <script type="application/json" data-docs-labels innerHTML={clientLabels} />
          )}
          {assets.script && site.context && (
            <script
              type="application/json"
              data-docs-context-contract
              innerHTML={JSON.stringify(site.context).replaceAll("<", "\\u003c")}
            />
          )}
          {restoreReading && <script innerHTML={prepareReadingScript} />}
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
          {pageResources.styles.map(({ href, feature, deferred }) => (
            <>
              {!deferred && (
                <link
                  rel="stylesheet"
                  href={href}
                  data-docs-style=""
                  data-docs-page-style={feature}
                />
              )}
              {feature === "search-overlay" && <link data-docs-search-style href={href} />}
              {feature === "dimensions" && deferred && <link data-docs-control-style href={href} />}
              {feature === "chrome-controls" && chrome?.selectorStyle === "separate" && (
                <link data-docs-chrome-style href={href} />
              )}
            </>
          ))}
          <Slot name="document.head" />
          {/* UI SDK uses adopted sheets here. Prepending styles can restart optional font selection. */}
          {assets.script && useBuiltInStyles && <meta property="csp-nonce" />}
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
        <body {...(customLayout && articleMetadata)}>
          <a class={fumadocs ? "skip-link" : "skip"} href="#main">
            {labels.skipToContent}
          </a>
          {bare ? (
            <main id="main" {...articleMetadata}>
              {nativeView?.content()}
            </main>
          ) : PageLayout ? (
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
              themeLayout={themeLayoutContent}
            />
          ) : (
            themeLayoutContent?.()
          )}
          {islands &&
            pageResources.script &&
            document.sections.some((section) =>
              section.artifacts.some((artifact) => artifact.html.includes("data-docs-tabs")),
            ) && (
              <script
                innerHTML={`(${prepareTabPreviews.toString()})(document,new URLSearchParams(location.search))`}
              />
            )}
          {restoreReading && <script innerHTML={assets.readingRestore ?? placeReadingScript} />}
          {theme.blockPaintUntilDocumentReady && <span hidden id="docs-document-ready" />}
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
