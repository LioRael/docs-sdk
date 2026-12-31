import type { Document } from "@docs-sdk-dev/core"
import type { SiteThemeChrome } from "@docs-sdk-dev/core/theme"
import type { SitePageRenderInput, SiteStyleFeature } from "@docs-sdk-dev/node/internal/site-build"
import { planIslands } from "./island-plan.ts"

export function planPageResources(
  document: Pick<Document, "sections" | "identity" | "presentation">,
  assets: SitePageRenderInput["assets"],
  options: {
    native?: { module: string; interactive?: boolean }
    reference?: boolean
    customRenderers: boolean
    restricted: boolean
    inlineExamples: boolean
    dimensions?: boolean
    integratedDimensions?: boolean
    sidebarHeaderControls?: boolean
    outlineRange?: boolean
    repository?: boolean
    /** The page renders document presentation items. */
    presentation?: boolean
    sidebarDisclosure?: boolean
    wideArticleActions?: boolean
    /** Custom layouts can expose the footer independently of shell settings. */
    standaloneFooter?: boolean
    chrome?: SiteThemeChrome
  },
) {
  const islands =
    assets.script && !options.restricted && assets.islandResources
      ? planIslands(document, assets.islandResources, options.inlineExamples)
      : undefined
  const features = new Set<SiteStyleFeature>()
  const availableFeatures = Object.values(assets.featureStyles ?? {})
  const customFeatures = availableFeatures.filter(
    (feature) =>
      feature !== "reference" &&
      feature !== "code-lines" &&
      feature !== "dimension-motion" &&
      feature !== "dimension-motion-outline" &&
      feature !== "article-dimension-motion-outline" &&
      feature !== "article-controls" &&
      feature !== "article-rich" &&
      feature !== "article-rich-media" &&
      feature !== "article-tasks" &&
      feature !== "content-lists" &&
      feature !== "article-tables" &&
      feature !== "article-tables-media" &&
      feature !== "docked-outline" &&
      feature !== "outline-range" &&
      feature !== "chrome-controls" &&
      feature !== "home" &&
      feature !== "repository" &&
      feature !== "presentation" &&
      feature !== "sidebar-theme" &&
      feature !== "sidebar-document-components" &&
      feature !== "document-panel" &&
      feature !== "document-components-callout" &&
      feature !== "sidebar-document-components-callout" &&
      feature !== "search-overlay",
  )
  if (options.reference) features.add("reference")
  let diagram = false
  if (options.dimensions) features.add("dimensions")
  if (options.repository) features.add("repository")
  if (options.presentation) features.add("presentation")
  if (options.outlineRange) features.add("outline-range")
  const chrome = options.chrome
  if (chrome?.mobileOutline === "header") features.add("docked-outline")
  if (
    options.standaloneFooter ||
    options.wideArticleActions ||
    chrome?.regions ||
    chrome?.header === "top" ||
    chrome?.header === "hidden" ||
    chrome?.sections === "vertical" ||
    chrome?.footer ||
    chrome?.mobileFooter ||
    chrome?.footerAgentResources === "on" ||
    chrome?.titleNavigation === "off" ||
    chrome?.bottomNavigation === "off" ||
    chrome?.openAsMarkdown === "off" ||
    chrome?.selectorStyle === "group" ||
    chrome?.search === "off" ||
    (chrome?.appearance && chrome.appearance !== "auto" && chrome.appearance !== "footer")
  )
    features.add("chrome-controls")
  if (document.presentation?.layout === "home") features.add("home")
  function addNativeArticleStyles() {
    features.add("article-controls")
    features.add("article-tables")
  }
  // Client-only previews may have no cards or file lists in the server markup.
  if (islands?.resources?.files.some(({ href }) => assets.contentListModules?.includes(href)))
    features.add("content-lists")
  if (options.native || options.customRenderers) {
    features.add("content-lists")
    features.add("document-panel")
    for (const feature of customFeatures) features.add(feature)
    addNativeArticleStyles()
  }
  if (availableFeatures.length || assets.diagramScript)
    for (const { artifacts } of document.sections) {
      for (const artifact of artifacts) {
        const example = artifact.example || artifact.embeddedExamples?.length
        if (artifact.islands?.length || example) {
          for (const feature of customFeatures) features.add(feature)
          if (!islands?.resources) features.add("content-lists")
        }
        if (example) addNativeArticleStyles()
        if (/\sdata-docs-(?:file-list|cards)(?:[\s=>])/.test(artifact.html))
          features.add("content-lists")
        if (/data-docs-api-(?:endpoint|request)/.test(artifact.html))
          features.add("article-controls")
        if (/data-docs-surface=["']panel["']/.test(artifact.html)) features.add("document-panel")
        // Render kinds are compiler facts. HTML may also contain opaque or combined output
        // (for example inactive contextual tabs), so missing kinds still use the legacy fallback.
        const kinds = artifact.renderKinds
        if (!features.has("article-tasks") && artifact.html.includes("task-list-item"))
          features.add("article-tasks")
        const hasTable = kinds?.includes("table")
        if (!features.has("article-tables") && (hasTable || /<table[\s>]/i.test(artifact.html)))
          features.add("article-tables")
        if (artifact.html.includes("data-docs-decorated-code")) features.add("code-lines")
        if (
          !features.has("article") &&
          (hasTable ||
            kinds?.some(
              (kind) =>
                kind === "codeBlock" ||
                kind === "inlineCode" ||
                kind === "blockquote" ||
                kind === "media",
            ) ||
            /<(?:pre|code|table|figure|video|audio|details|blockquote|hr)(?:[\s>])|data-docs-(?:code-tabs|copy-page|package-install|api-endpoint|callout|cards|tabs|accordions|steps|file-list|section-search|appearance-options|feedback|reading-progress|breadcrumb|pagination|navigation-list)/i.test(
              artifact.html,
            ))
        )
          features.add("article")
        if (
          artifact.codeAnnotations ||
          (assets.compileCode !== false && artifact.html.includes("<pre data-docs-twoslash"))
        )
          features.add("twoslash")
        if (
          !features.has("media") &&
          (kinds?.some((kind) => kind === "image" || kind === "media") ||
            /<(?:img|picture|audio|video)[\s>]/i.test(artifact.html))
        )
          features.add("media")
        if (artifact.html.includes('data-slot="docs-copy"')) features.add("examples")
        if (artifact.html.includes(" data-docs-image-zoom")) features.add("image-zoom")
        if (artifact.html.includes(" data-docs-page-actions")) features.add("page-actions")
        if (artifact.html.includes(" data-docs-ask-ai")) features.add("ask-ai")
        if (artifact.html.includes(" data-docs-callout"))
          features.add(availableFeatures.includes("callout") ? "callout" : "document-components")
        if (
          /\sdata-docs-(?:api-endpoint|cards|steps|table|type-table)(?:[\s=>])/.test(artifact.html)
        )
          features.add("document-components")
        if (assets.diagramScript && artifact.html.includes('<pre><code class="language-mermaid">'))
          diagram = true
      }
    }

  const animatedDimensions =
    (options.integratedDimensions || options.sidebarHeaderControls) &&
    availableFeatures.includes("dimension-motion")
  if (animatedDimensions) {
    features.delete("dimensions")
    if (options.outlineRange && availableFeatures.includes("dimension-motion-outline")) {
      features.delete("outline-range")
      features.add("dimension-motion-outline")
    } else {
      features.add("dimension-motion")
    }
  }

  if (
    availableFeatures.includes("article-rich") &&
    features.has("article") &&
    features.has("article-controls") &&
    features.has("article-tables")
  ) {
    features.delete("article")
    features.delete("article-controls")
    features.delete("article-tables")
    if (features.has("media") && availableFeatures.includes("article-rich-media")) {
      features.delete("media")
      features.add("article-rich-media")
    } else {
      features.add("article-rich")
    }
  }

  if (
    features.has("article-tables") &&
    features.has("media") &&
    availableFeatures.includes("article-tables-media")
  ) {
    features.delete("article-tables")
    features.delete("media")
    features.add("article-tables-media")
  }

  if (
    features.has("article") &&
    features.has("dimension-motion-outline") &&
    availableFeatures.includes("article-dimension-motion-outline")
  ) {
    features.delete("article")
    features.delete("dimension-motion-outline")
    features.add("article-dimension-motion-outline")
  }

  const components = features.has("document-components")
  const sidebarTheme = components ? "sidebar-document-components" : "sidebar-theme"
  const sidebar = options.sidebarDisclosure && availableFeatures.includes(sidebarTheme)
  const bundledCallout = sidebar
    ? "sidebar-document-components-callout"
    : "document-components-callout"
  const combineCallout =
    components && features.has("callout") && availableFeatures.includes(bundledCallout)
  if (combineCallout) features.delete("callout")
  const themeStyle = combineCallout
    ? bundledCallout
    : sidebar
      ? sidebarTheme
      : components
        ? "document-components"
        : "theme"

  return {
    styles: assets.styles.flatMap((href) => {
      const feature = assets.featureStyles?.[href]
      const enabled =
        feature === "theme" ||
        feature === "document-components" ||
        feature === "sidebar-theme" ||
        feature === "sidebar-document-components" ||
        feature === "document-components-callout" ||
        feature === "sidebar-document-components-callout"
          ? feature === themeStyle
          : !feature || feature === "islands" || features.has(feature)
      const canDefer =
        feature === "search-overlay" ||
        (feature === "dimensions" && !animatedDimensions) ||
        (feature === "chrome-controls" && chrome?.selectorStyle === "separate")
      return enabled || canDefer ? [{ href, feature, deferred: !enabled && canDefer }] : []
    }),
    nativeStyles: options.native ? assets.nativeStyles?.[options.native.module] : undefined,
    nativeScript: options.native?.interactive ? assets.nativeScript : undefined,
    script: assets.script,
    diagramScript: assets.script && diagram ? assets.diagramScript : undefined,
    islands,
  }
}
