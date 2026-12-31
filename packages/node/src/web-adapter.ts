import type { ResolvedMetadata } from "@docs-sdk-dev/core/metadata"
import type { OgImagesManifest } from "./og-images.js"
import type { Document, IslandResource, SearchRecord } from "@docs-sdk-dev/core"
import type { ResolvedTheme, SyntaxPalette, ThemeConfig } from "@docs-sdk-dev/core/theme"
import type { ProjectedCodeBlock } from "./html-code-blocks.js"
import type { Snapshot } from "./project.js"

export interface CodePresentation {
  light: SyntaxPalette
  dark: SyntaxPalette
  lineNumbers: boolean
}

export type SiteRenderTheme = Pick<
  ResolvedTheme,
  | "appearance"
  | "density"
  | "contrast"
  | "preset"
  | "referenceScopes"
  | "referenceStyle"
  | "guideSidebar"
  | "skin"
  | "chrome"
  | "navigationPreset"
  | "presentation"
> & { code: CodePresentation; cssMode?: ResolvedTheme["cssMode"] }

export type SiteStyleFeature =
  | "reference"
  | "twoslash"
  | "image-zoom"
  | "page-actions"
  | "ask-ai"
  | "document-components"
  | "document-components-callout"
  | "sidebar-document-components-callout"
  | "document-panel"
  | "callout"
  | "code-lines"
  | "theme"
  | "islands"
  | "examples"
  | "media"
  | "article"
  | "article-controls"
  | "article-rich"
  | "article-rich-media"
  | "article-tasks"
  | "content-lists"
  | "article-tables"
  | "article-tables-media"
  | "search-overlay"
  | "dimensions"
  | "dimension-motion"
  | "dimension-motion-outline"
  | "article-dimension-motion-outline"
  | "home"
  | "outline-range"
  | "docked-outline"
  | "chrome-controls"
  | "repository"
  | "presentation"
  | "sidebar-theme"
  | "sidebar-document-components"

export type SiteAssets = {
  islandResources?: {
    revision: string
    components: Record<string, IslandResource>
    examples: Record<string, IslandResource>
  }
  theme?: SiteRenderTheme
  themeConfig?: ThemeConfig
  script: string
  styles: string[]
  featureStyles?: Record<string, SiteStyleFeature>
  contentListModules?: string[]
  diagramScript?: string
  readingRestore?: string
  compileCode?: false
  codeBlocks?: ReadonlyMap<string, readonly ProjectedCodeBlock[]>
  nativeStyles?: Record<string, string[]>
  scopedStyles?: Record<string, string[]>
  nativeScript?: string
}
export interface SiteAuthPresentation {
  login?: string
  logout?: string
  denied?: string
  upgrade?: string
  account?: { name?: string }
  status?: "sign-in" | "denied" | "locked"
  dynamic?: boolean
  search?: {
    query: string
    results: readonly { title: string; heading?: string; route: string; snippet: string }[]
  }
}
/**
 * `site.title` names the site in page titles and the header. `site.root` is the validated site URL without a trailing
 * slash; with it, pages name absolute canonical and hreflang links.
 */
export type SiteRender = (
  document: Document,
  documents: Document[],
  revision: string,
  assets: SiteAssets,
  site: {
    auth?: SiteAuthPresentation
    saveData?: boolean
    persistenceId?: string
    motion?: NonNullable<Document["presentation"]>["motion"]
    /** Materialized reading context for this delivery, independent of the document edition. */
    renderContext?: Record<string, string>
    contextPage?: string
    contextPageDefault?: Record<string, string>
    contextPages?: readonly { context: Record<string, string>; file: string }[]
    dimensionManifest?: import("@docs-sdk-dev/reader").Manifest
    context?: import("@docs-sdk-dev/core/context").PublishedContext
    navigationViews?: import("@docs-sdk-dev/reader").PublishedNavigation[]
    outlineView?: import("@docs-sdk-dev/reader").OutlineView
    root?: string
    title: string
    labels?: Record<string, Record<string, unknown>>
    search?: Record<string, string>
    editUrl?: string
    githubUrl?: string
    /** Recorded example verification by example ID, for the examples on this page. */
    exampleVerifications?: Readonly<
      Record<string, readonly import("@docs-sdk-dev/core").ExampleVerificationSummary[]>
    >
    image?: string
    metadata?: ResolvedMetadata
    sidebar?: "all" | "section" | "window" | "auto"
    titles?: Record<string, import("@docs-sdk-dev/reader").LocalizedText>
    dimensions?: readonly string[]
    editions?: import("@docs-sdk-dev/core").EditionPolicy
  },
) => string

/** Inputs available to a project-owned complete Site HTML renderer. */
export interface SitePageRenderInput {
  document: Parameters<SiteRender>[0]
  documents: Parameters<SiteRender>[1]
  revision: string
  assets: Omit<SiteAssets, "script"> & { script?: string }
  site: Parameters<SiteRender>[4]
  renderDefault(): string
}
export interface SiteSsrInput {
  requestOnly?: boolean
  documents: Document[]
  revision: string
  protected?: boolean
  og?: OgImagesManifest
  pages: readonly { route: string; document: Document; site: SitePageRenderInput["site"] }[]
}

export interface WebBuild {
  render: SiteRender
  renderPage?(...args: Parameters<SiteRender>): Promise<string>
  staticNativeHeadings?(html: string): NonNullable<SearchRecord["subheadings"]>
  assets: SiteAssets
  prepareCode?(documents: Document[]): Document[]
  prepareSsrBundle(directory: string): Promise<string>
  prepareSsr(directory: string, input: SiteSsrInput): Promise<void>
  examples: ReadonlySet<string>
  compiledExamples: number
  cache: "hit" | "miss" | "off"
  identity: string
  cacheReason?: string
  devProxy?: Readonly<Record<string, string>>
  accessBundleRevision?: string
  projectionInputs: Record<string, string | null>
  search(
    records: readonly (SearchRecord & { tags?: readonly string[]; products?: readonly string[] })[],
    options?: { labels?: Readonly<Record<string, string>>; localeDimension?: string },
  ): Promise<Map<string, Uint8Array>>
}

export type WithWeb = (
  root: string,
  snapshot: Snapshot,
  documents: readonly Document[],
  callback: (web: WebBuild & { output: string }) => Promise<void>,
  theme?: ThemeConfig,
  stateRoot?: string,
  access?: import("./access-publication.js").PublicationAccessPlan,
  persistenceModules?: readonly string[],
  site?: import("./config.js").DocsConfig["site"],
  dev?: boolean,
  themeLayers?: readonly import("@docs-sdk-dev/core/extensions").SiteThemeLayer[],
  dimensionInputs?: Pick<
    import("./web.js").OutputOptions,
    "dimensionDeclarations" | "dimensions" | "editions"
  >,
) => Promise<void>
