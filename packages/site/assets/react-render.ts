import { usesReference, referenceSections, referenceNavigation } from "./reference-model.ts"
import { referenceLayout } from "./react-reference-layout.ts"
import { themeChromeAttributes } from "@docs-sdk-dev/core/theme"
import { resolvePresentationLayout } from "@docs-sdk-dev/web/document"
import type { ThemeDimensionOptions } from "@docs-sdk-dev/web/theme"
import { controlMotionOffStyles } from "./motion-policy.ts"
import { createReadingDimensionControls } from "@docs-sdk-dev/web/dimension"
import { DimensionSwitcher } from "@docs-sdk-dev/react/dimension-picker"
import { createElement as element, Fragment } from "react"
import { renderToStaticMarkup, renderToString } from "react-dom/server"
import { DocsError, editionChoiceText, type Document } from "@docs-sdk-dev/core"
import { contextDimensionBindings } from "@docs-sdk-dev/web/context-bridge"
import { editionTextFor } from "@docs-sdk-dev/web/labels"
import { nonPublicMetadata, resolveMetadata } from "@docs-sdk-dev/core/metadata"
import {
  PreparedDocsPage,
  type NativePageModule,
  type NativePageProps,
} from "@docs-sdk-dev/react/server"
import { SearchDialog, ThemeSwitcher } from "@docs-sdk-dev/react/client"
import { EditionNavigation } from "@docs-sdk-dev/react/navigation"
import { composeThemes } from "@docs-sdk-dev/react/theme"
import { appearanceScript } from "@docs-sdk-dev/web/appearance"
import { themeSupportsSoftNavigation, resolveDocumentPresentation } from "@docs-sdk-dev/web/theme"
import { metadataHtml } from "@docs-sdk-dev/web/metadata"
import { checkRenderedDocumentAnchors } from "@docs-sdk-dev/web/content-anchors"
import type { SitePageRenderInput } from "@docs-sdk-dev/node/internal/site-build"
import type { ContextSnapshot } from "@docs-sdk-dev/web/context-bridge"
import base, { localLayout, localPage, scopedThemes } from "virtual:docs-react-theme"
import nativePages from "virtual:docs-react-native-pages"
import { githubMark, siteDocumentLinks, siteQuickstart } from "./document-links.ts"
import { footerLinks, outlineLinks } from "./react-outline.ts"
import { planPageResources } from "./page-resources.ts"
import {
  privatePageHistoryScript,
  pageContextAttributes,
  resolvePageState,
  siteDimensionSelectors,
} from "./render-page-state.ts"
import {
  createScopedThemes,
  resolveCustomDocsLayout,
  scopedStylesheets,
  scopedTokenStyles,
} from "@docs-sdk-dev/web/theme"
export { loadPersistenceModules } from "virtual:docs-persistence"

import { prepareReactCode } from "./react-code.ts"
import { prepareReactExamples } from "./react-example-preview.ts"
import { linkArticleHeadings, reconcileLayoutSearch } from "./render-html.ts"
import { themeChangesMarkup } from "./theme-markup.ts"

export const nativeThemeMarkup =
  themeChangesMarkup(base) || Object.values(scopedThemes).some(themeChangesMarkup)
export const nativeThemeTokens = base.tokens
export const nativeThemeAnnotator = base.annotateCode
const baseTheme = localLayout ? { ...base, Layout: localLayout } : base
const themeFor = createScopedThemes(baseTheme, scopedThemes, composeThemes)

export function htmlPage(...args: Parameters<typeof renderPage>) {
  if (!localPage) return renderPage(...args)
  const [document, documents, revision, assets, site] = args
  return localPage({
    document,
    documents,
    revision,
    assets,
    site,
    renderDefault: () => renderPage(...args),
  })
}

function renderPage(
  input: Document,
  documents: Document[],
  revision: string,
  assets: SitePageRenderInput["assets"],
  site: SitePageRenderInput["site"],
  snapshot?: ContextSnapshot,
) {
  const {
    canonicalDocument,
    document,
    navigation: siteNavigation,
    outline,
    lang,
    direction,
    labels,
    clientLabels,
    contextPage,
    dimensionState,
    dimensionRequest,
    entryEdition,
    editionModel,
    reading,
    localeKey,
    applicable,
    markdownHref,
  } = resolvePageState(input, documents, site, snapshot)
  const presentation = resolveDocumentPresentation(document, siteNavigation)
  const scoped = themeFor(canonicalDocument, presentation.theme)
  const theme = scoped?.theme ?? baseTheme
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
    presentation.sidebar,
    theme.navigationPreset,
    reference,
    !!sections,
  )
  const switcher =
    sections &&
    element(
      "div",
      {
        role: "navigation",
        "aria-label": labels.primaryNavigation,
        "data-reference-switch": "",
        "data-docs-nav": "reference-switch",
      },
      sections.map((tab) =>
        element(
          "a",
          { key: tab.href, href: tab.href, "aria-current": tab.current ? "true" : undefined },
          tab.label,
        ),
      ),
    )
  const scopeStyle = scopedTokenStyles(scoped, assets.themeConfig)
  const { auth } = site
  const chrome = configuredChrome
  const agentIndexHref = auth?.dynamic ? "/api/docs/llms.txt" : "/llms.txt"
  const manifestHref = auth?.dynamic ? "/api/docs/manifest" : "/manifest.json"
  const quickstart = siteQuickstart(documents)
  const { edit, repository } = siteDocumentLinks(document, site)
  const repositoryLink =
    repository &&
    element(
      "a",
      {
        className: "ui-repository",
        href: repository,
        target: "_blank",
        rel: "noreferrer",
        "aria-label": "GitHub",
      },
      element(
        "svg",
        { viewBox: "0 0 16 16", width: 16, height: 16, "aria-hidden": true },
        element("path", { fill: "currentColor", fillRule: "evenodd", d: githubMark }),
      ),
    )
  const view = document.nativeView
  const entry = view && !auth?.dynamic ? nativePages[view.module] : undefined
  const native = view?.interactive && entry ? interactiveView(entry.page, entry.key) : entry?.page
  if (view && !auth?.dynamic && (!native?.default || (view.layout === "custom" && !native.Layout)))
    throw new DocsError(
      "DOCS_NATIVE_PAGE_INVALID",
      "The React native page must export its view and any declared Layout component.",
      {
        source: view.module,
      },
    )
  const islands =
    !reference &&
    assets.theme?.preset === "default" &&
    assets.theme.skin === "default" &&
    assets.theme.cssMode === "extend" &&
    view?.layout !== "custom" &&
    !resolveCustomDocsLayout(theme, (view?.layout ?? document.presentation?.layout) === "full")
  const outlineTop = presentation.toc && outline.length > 1
  const outlineActions =
    presentation.outlineActions &&
    outlineLinks(
      labels,
      islands && document.key === "404" ? undefined : markdownHref,
      edit,
      outlineTop,
      chrome?.scrollToTop,
    )
  const resources = planPageResources(document, assets, {
    reference,
    outlineRange: islands && outlineTop,
    presentation:
      resolvePresentationLayout(document, {
        layers: [theme.presentation?.items, assets.theme?.presentation?.items],
      }).items.length > 0,
    sidebarDisclosure:
      islands &&
      !!(
        theme.Sidebar ||
        Object.keys(navigation.views ?? {}).length ||
        navigation.sections.some((section) => section.children.length)
      ),
    standaloneFooter: !islands || !!theme.Footer,
    wideArticleActions: !!(
      islands &&
      outlineActions &&
      (view?.layout === "full" ||
        document.presentation?.layout === "home" ||
        document.presentation?.layout === "full")
    ),
    native: view,
    customRenderers: themeChangesMarkup(theme),
    restricted: !!auth?.dynamic,
    inlineExamples: false,
    repository: !!repositoryLink,
    integratedDimensions: !!(
      chrome?.selectors?.length ||
      theme.slots?.["header.dimensions"] ||
      theme.slots?.["navigation.drawer"]
    ),
    sidebarHeaderControls:
      islands &&
      !!(
        chrome?.regions ||
        navigation.views?.header ||
        navigation.views?.products ||
        navigation.sections.length > 1
      ),
    chrome: assets.theme?.chrome,
    dimensions: !!(
      chrome?.regions ||
      site.dimensionManifest ||
      navigation.views?.products ||
      navigation.switchers?.length
    ),
  })
  const region = pageContextAttributes(document, site, contextPage, markdownHref, snapshot)
  const bindings =
    site.context && contextDimensionBindings(site.context, dimensionState.definitions)
  const urlKeys = Object.entries(site.context?.dimensionBindings ?? {}).flatMap(([key, id]) =>
    dimensionState.definitions.some((axis) => axis.id === id && axis.url !== false) ? [key] : [],
  )
  const editionLabels = editionTextFor(labels)
  const readingControls = createReadingDimensionControls({
    ...dimensionState,
    editions: editionModel.state(document, reading).dimensions,
    text: editionLabels,
    choices: (name) => editionModel.runtime.choices(document.identity, name, dimensionRequest),
  })
  const selectors = siteDimensionSelectors(
    document,
    dimensionState.definitions,
    chrome?.selectors,
    navigation.views?.products ? [localeKey] : [],
  )
  const dimensionControls = (placement: string, name?: string, options?: ThemeDimensionOptions) => {
    const automatic = !name && ["header", "drawer", "navigation.filters"].includes(placement)
    const controls = automatic
      ? selectors.names.flatMap((key) => readingControls(placement, key))
      : readingControls(placement, name).filter(
          (control) =>
            name ||
            !selectors.inline.has(control.kind === "edition" ? control.name : control.props.name),
        )
    const hideSingle = automatic || options?.showSingle === false
    const renderControl = (control: (typeof controls)[number], currentLabel?: string) => {
      if (control.kind === "preference")
        return element(DimensionSwitcher.Preference, {
          key: control.key,
          ...control.props,
          label: options?.label ?? control.props.label,
          hideSingle,
        })
      const { switcher } = control
      const picker = automatic || options?.presentation === "picker"
      const semantic = control.name === localeKey ? "locale" : control.name
      const label = options?.label ?? switcher.label ?? editionLabels.dimension(semantic)
      const choices = switcher.choices.filter(
        (choice) =>
          choice.route ||
          (picker ? options?.unavailable === "disable" : options?.unavailable !== "hide"),
      )
      if (picker) {
        if (choices.length + Number(currentLabel !== undefined) < (options?.showSingle ? 1 : 2))
          return null
        const active = choices.find((c) => c.current)
        return element(
          "div",
          {
            className: "docs-header-menu",
            "data-docs-switcher": control.name,
            "data-docs-kind": "edition",
            key: control.name,
          },
          element(
            "details",
            {
              "data-docs-header-menu": placement === "drawer" ? "drawer" : "",
              "data-docs-edition-picker": "",
              "data-docs-reading-choice": control.name,
            },
            element(
              "summary",
              { className: "docs-header-menu-trigger", "aria-label": label },
              active ? editionLabels.value(semantic, active.value) : (currentLabel ?? label),
            ),
            element(
              "nav",
              {
                className: "docs-header-menu-panel docs-control-menu docs-control-menu--dimension",
                "aria-label": label,
              },
              choices.map((choice) =>
                element(
                  choice.route ? "a" : "span",
                  {
                    key: choice.value,
                    className: "docs-header-menu-link",
                    href: choice.route,
                    "aria-current": choice.current ? "true" : undefined,
                    "data-docs-choice": choice.route ? choice.value : undefined,
                    "data-via": choice.via,
                    "data-docs-disabled-choice": choice.route ? undefined : choice.value,
                    "aria-disabled": !choice.route || undefined,
                    hrefLang: semantic === "locale" ? (choice.fallback ?? choice.value) : undefined,
                  },
                  editionChoiceText(semantic, choice, editionLabels),
                ),
              ),
            ),
          ),
        )
      }
      if (hideSingle && choices.filter((c) => c.route).length < 2) return null
      return element(EditionNavigation, {
        key: control.name,
        editions: [],
        switchers: [{ ...switcher, label, choices }],
        text: editionLabels,
      })
    }
    const rendered = controls.map((control) => renderControl(control))
    if (!name || !options?.entry || options.presentation !== "picker" || rendered.some(Boolean))
      return rendered
    const switcher = entryEdition(name, options.entry)
    return switcher
      ? renderControl({ kind: "edition", name, switcher }, options.entry.currentLabel)
      : rendered
  }
  const softNavigation =
    !reference &&
    applicable &&
    !auth?.dynamic &&
    !view &&
    !resolveCustomDocsLayout(theme) &&
    !resolveCustomDocsLayout(theme, true) &&
    themeSupportsSoftNavigation(theme)
  const index = site.search?.[lang] ?? site.search?.all ?? Object.values(site.search ?? {})[0]
  const search = auth?.dynamic
    ? element("a", { href: "/api/docs/search-page" }, labels.search)
    : assets.script &&
      index &&
      element(
        "div",
        {
          "data-docs-react-search": "",
          "data-docs-search-label": labels.searchDocs,
          "data-docs-search": "",
          "data-docs-locale-dimension": localeKey,
          "data-docs-search-index": index,
          "data-docs-context": JSON.stringify(reading),
        },
        element(SearchDialog, { label: labels.searchDocs, search: async () => [] }),
      )
  const metadata =
    site.metadata ??
    (auth?.dynamic
      ? nonPublicMetadata(document.title)
      : resolveMetadata({
          site: { name: site.title, root: site.root, image: site.image },
          documents: documents.some(({ key }) => key === document.key) ? documents : [document],
        }).byDocument.get(document.key)!.metadata)
  const content = prepareReactCode(document, assets, theme, baseTheme)
  const afterBrand = content.theme.slots?.["brand.after"]
  const pageTheme = switcher
    ? {
        ...content.theme,
        slots: {
          ...content.theme.slots,
          "brand.after": (props: import("@docs-sdk-dev/react/theme").ThemeRegionProps) =>
            element(Fragment, null, afterBrand && element(afterBrand, props), switcher),
        },
      }
    : content.theme
  const markup = renderToStaticMarkup(
    element(
      "html",
      {
        lang,
        dir: direction,
        "data-docs-root": "/",
        ...themeChromeAttributes(chrome),
        "data-docs-theme-scope": "",
        "data-docs-site-root": "",
        "data-docs-renderer": "react",
        "data-docs-islands-site": islands || reference ? "" : undefined,
        "data-docs-islands-theme": islands || reference ? "" : undefined,
        "data-docs-preset": assets.theme?.preset,
        "data-docs-ui-motion-off":
          site.motion === false || assets.theme?.cssMode === "none" ? "" : undefined,
        "data-docs-skin": assets.theme?.skin === "fumadocs" ? "fumadocs" : undefined,
        "data-docs-appearance-default": assets.theme?.appearance,
        "data-docs-theme":
          assets.theme?.appearance === "system" ? undefined : assets.theme?.appearance,
        "data-docs-density": assets.theme?.density,
        "data-docs-contrast": assets.theme?.contrast,
        "data-docs-request-authorized": auth?.dynamic ? "" : undefined,
        "data-docs-scoped-shell": scoped?.shell || undefined,
        "data-docs-soft-navigation": softNavigation ? "" : undefined,
      },
      element(
        "head",
        null,
        element("meta", { charSet: "utf-8" }),
        site.motion === false && element("style", null, controlMotionOffStyles),
        assets.script &&
          clientLabels &&
          element("script", {
            type: "application/json",
            "data-docs-labels": "",
            dangerouslySetInnerHTML: { __html: clientLabels },
          }),
        assets.script &&
          site.context &&
          element("script", {
            type: "application/json",
            "data-docs-context-contract": "",
            dangerouslySetInnerHTML: {
              __html: JSON.stringify(site.context).replaceAll("<", "\\u003c"),
            },
          }),
        element("meta", { name: "viewport", content: "width=device-width, initial-scale=1" }),
        element("meta", { name: "docs-build", content: revision }),
        resources.diagramScript &&
          element("meta", { "data-docs-mermaid": "", content: resources.diagramScript }),
        auth?.dynamic &&
          element("script", { dangerouslySetInnerHTML: { __html: privatePageHistoryScript } }),
        element("script", { dangerouslySetInnerHTML: { __html: appearanceScript } }),
        ...(!site.saveData
          ? (resources.islands?.hints ?? []).map((file) =>
              element("link", {
                key: file.href,
                "data-docs-island-hint": "",
                "data-docs-bytes": file.bytes,
                rel: file.kind === "module" ? "modulepreload" : "preload",
                href: "/" + file.href,
                as: file.kind === "style" ? "style" : undefined,
                fetchPriority: "low",
                crossOrigin: file.credentials ?? (file.kind === "module" ? "anonymous" : undefined),
              }),
            )
          : []),
        resources.islands?.resources &&
          element("script", {
            type: "application/json",
            "data-docs-island-resources": "",
            dangerouslySetInnerHTML: {
              __html: JSON.stringify(resources.islands.resources).replaceAll("<", "\\u003c"),
            },
          }),
        ...resources.styles.map(({ href, feature, deferred }) =>
          deferred
            ? feature === "search-overlay"
              ? element("link", { key: href, href, "data-docs-search-style": "" })
              : null
            : element("link", {
                key: href,
                rel: "stylesheet",
                href,
                "data-docs-style": "",
                "data-docs-page-style": feature,
              }),
        ),
        ...(resources.nativeStyles ?? []).map((href) =>
          element("link", { key: href, rel: "stylesheet", href, "data-docs-native-style": "" }),
        ),
        ...scopedStylesheets(scoped?.paths, assets.scopedStyles).map((href) =>
          element("link", { key: href, rel: "stylesheet", href, "data-docs-scoped-style": "" }),
        ),
        scopeStyle &&
          element("style", {
            "data-docs-scoped-tokens": "",
            dangerouslySetInnerHTML: { __html: scopeStyle },
          }),
        element("link", {
          rel: "help",
          type: "text/plain",
          href: agentIndexHref,
        }),
        element("link", {
          rel: "describedby",
          type: "application/json",
          href: manifestHref,
        }),
        markdownHref &&
          element("link", {
            rel: "alternate",
            type: "text/markdown",
            href: markdownHref,
            title: labels.pageAsMarkdown,
          }),
        resources.nativeScript &&
          element("link", {
            rel: "modulepreload",
            href: resources.nativeScript,
            "data-docs-native-client": "",
          }),
        assets.script && element("meta", { property: "csp-nonce" }),
        assets.script &&
          element("script", { src: assets.script, type: "module", "data-docs-client": "" }),
      ),
      element(
        "body",
        !softNavigation ? region : null,
        element("a", { className: "skip", href: "#main" }, labels.skipToContent),
        applicable
          ? element(PreparedDocsPage, {
              page: {
                document: content.document,
                navigation,
                outline,
                locale: lang,
                themeLabels: labels,
                native,
                context: site.context,
                contextSnapshot: snapshot,
                contextBindings: bindings,
                contextUrlKeys: urlKeys,
                persistence: site.persistenceId ? { projectId: site.persistenceId } : undefined,
                ...(auth?.dynamic && { private: true as const }),
              },
              theme: reference
                ? {
                    ...pageTheme,
                    Layout: referenceLayout(
                      presentation.sidebar !== false && theme.Sidebar !== null,
                      theme.referenceEntry,
                      theme.reference,
                      switcher,
                      assets.theme?.referenceStyle === "islands",
                    ),
                  }
                : pageTheme,
              siteTitle: site.title,
              access: auth,
              search,
              searchInLayout: !!(
                (reference && theme.reference) ||
                (native && view?.layout === "custom") ||
                resolveCustomDocsLayout(
                  theme,
                  (view?.layout ?? document.presentation?.layout) === "full",
                )
              ),
              chrome,
              reading,
              presentation: assets.theme?.presentation,
              sidebarMode: site.sidebar ?? "all",
              navigationPreset,
              quickstart:
                quickstart &&
                element("a", { href: quickstart, className: "ui-quickstart" }, labels.quickstart),
              headerActions: repositoryLink,
              outlineActions,
              dimensionControls,
              articleAttributes: islands ? region : { ...region, "data-docs-site-shell": "" },
              footer: footerLinks(labels, agentIndexHref, manifestHref, markdownHref, edit),
              footerAppearance: element(
                Fragment,
                null,
                assets.script &&
                  (islands
                    ? element(
                        "div",
                        {
                          "data-docs-appearance-location": "footer",
                          style: { display: "var(--docs-appearance-slot-display,contents)" },
                        },
                        element(
                          "div",
                          {
                            className: "appearance footer-appearance",
                            "data-docs-appearance": "",
                            "data-docs-appearance-select": "",
                            "data-docs-appearance-preset": "default",
                            "data-docs-appearance-eager": "",
                            hidden: true,
                          },
                          element("div", { "data-docs-appearance-control": "" }),
                        ),
                      )
                    : element(
                        "span",
                        { "data-docs-react-appearance": "" },
                        element(ThemeSwitcher, {
                          defaultAppearance: assets.theme?.appearance,
                          label: labels.appearance,
                          labels: {
                            system: labels.systemTheme,
                            light: labels.lightTheme,
                            dark: labels.darkTheme,
                          },
                        }),
                      )),
              ),
            })
          : element("main", { id: "main" }, labels.documentUnavailable),
      ),
    ),
  )
  const article =
    islands && !native
      ? linkArticleHeadings(markup, chrome?.headingAnchors !== "off", "sections")
      : markup
  const html =
    "<!doctype html>\n" +
    reconcileLayoutSearch(
      prepareReactExamples(article, assets, site, reading, labels, snapshot),
    ).replace("</head>", metadataHtml(metadata) + "</head>")
  if (native) checkRenderedDocumentAnchors(html)
  return html
}

function interactiveView(page: NativePageModule, key: string): NativePageModule {
  return {
    ...page,
    default({ document, context, children }: NativePageProps) {
      const inherited =
        children === undefined
          ? undefined
          : element("div", { "data-docs-react-native-body": "" }, children)
      const html = renderToString(
        element(page.default, { document, context, children: inherited }),
        { identifierPrefix: key },
      )
      return element("div", {
        "data-docs-react-native": key,
        "data-docs-native-properties": JSON.stringify({ document, context }),
        dangerouslySetInnerHTML: { __html: html },
      })
    },
  }
}
