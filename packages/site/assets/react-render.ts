import { controlMotionOffStyles } from "./motion-policy.ts"
import { createReadingDimensionControls } from "@docs-sdk-dev/web/dimension"
import { DimensionSwitcher } from "@docs-sdk-dev/react/dimension-picker"
import { createElement as element, Fragment } from "react"
import { renderToStaticMarkup, renderToString } from "react-dom/server"
import { DocsError, type Document } from "@docs-sdk-dev/core"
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
import { githubMark, siteDocumentLinks } from "./document-links.ts"
import { planPageResources } from "./page-resources.ts"
import {
  privatePageHistoryScript,
  pageContextAttributes,
  resolvePageState,
} from "./render-page-state.ts"
import {
  createScopedThemes,
  resolveCustomDocsLayout,
  scopedStylesheets,
  scopedTokenStyles,
} from "@docs-sdk-dev/web/theme"
export { loadPersistenceModules } from "virtual:docs-persistence"

import { reconcileLayoutSearch } from "./render-html.ts"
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
    navigation,
    outline,
    lang,
    direction,
    labels,
    clientLabels,
    contextPage,
    dimensionState,
    dimensionRequest,
    editionModel,
    reading,
    localeKey,
    applicable,
    markdownHref,
  } = resolvePageState(input, documents, site, snapshot)
  const presentation = resolveDocumentPresentation(document, navigation)
  const scoped = themeFor(canonicalDocument, presentation.theme)
  const theme = scoped?.theme ?? baseTheme
  const scopeStyle = scopedTokenStyles(scoped, assets.themeConfig)
  const { auth } = site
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
    assets.theme?.preset === "default" &&
    assets.theme.skin === "default" &&
    assets.theme.cssMode === "extend" &&
    view?.layout !== "custom" &&
    !resolveCustomDocsLayout(theme, (view?.layout ?? document.presentation?.layout) === "full")
  const resources = planPageResources(document, assets, {
    native: view,
    customRenderers: themeChangesMarkup(theme),
    restricted: !!auth?.dynamic,
    inlineExamples: false,
    repository: !!repositoryLink,
    sidebarHeaderControls:
      islands &&
      !!(navigation.views?.header || navigation.views?.products || navigation.sections.length > 1),
    chrome: assets.theme?.chrome,
    dimensions: !!(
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
    editions: navigation.switchers ?? [],
    text: editionLabels,
    choices: (name) => editionModel.runtime.choices(document.identity, name, dimensionRequest),
  })
  // Existing React sites use the navigation filter slot without a selector list.
  const selectors = islands ? assets.theme?.chrome?.selectors : undefined
  const dimensionControls = (placement: string, name?: string) =>
    readingControls(placement, name)
      .filter(
        (control) =>
          !selectors ||
          !!name ||
          control.kind !== "preference" ||
          selectors.includes(control.props.name),
      )
      .map((control) =>
        control.kind === "preference"
          ? element(DimensionSwitcher.Preference, { key: control.key, ...control.props })
          : element(EditionNavigation, {
              key: control.name,
              editions: [],
              switchers: [control.switcher],
              text: editionLabels,
            }),
      )
  const softNavigation =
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
  const markup = renderToStaticMarkup(
    element(
      "html",
      {
        lang,
        dir: direction,
        "data-docs-root": "/",
        "data-docs-theme-scope": "",
        "data-docs-renderer": "react",
        "data-docs-islands-site": islands ? "" : undefined,
        "data-docs-islands-theme": islands ? "" : undefined,
        "data-docs-brand": islands && assets.theme?.brand ? "" : undefined,
        "data-docs-preset": assets.theme?.preset,
        "data-docs-ui-motion-off": site.motion === false ? "" : undefined,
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
          href: auth?.dynamic ? "/api/docs/llms.txt" : "/llms.txt",
        }),
        element("link", {
          rel: "describedby",
          type: "application/json",
          href: auth?.dynamic ? "/api/docs/manifest" : "/manifest.json",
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
                document,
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
              theme,
              siteTitle: site.title,
              access: auth,
              search,
              searchInLayout: !!(
                (native && view?.layout === "custom") ||
                resolveCustomDocsLayout(
                  theme,
                  (view?.layout ?? document.presentation?.layout) === "full",
                )
              ),
              headerActions: repositoryLink,
              outlineActions:
                edit && element("a", { className: "edit", href: edit }, labels.editPage),
              dimensionControls,
              articleAttributes: islands ? region : { ...region, "data-docs-site-shell": "" },
              footer: element(
                Fragment,
                null,
                assets.script &&
                  element(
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
                  ),
              ),
            })
          : element("main", { id: "main" }, labels.documentUnavailable),
      ),
    ),
  )
  const html =
    "<!doctype html>\n" +
    reconcileLayoutSearch(markup).replace("</head>", metadataHtml(metadata) + "</head>")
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
