export { resolveDocumentPresentation } from "@docs-sdk-dev/reader"
import { mergePresentationItems, type PresentationItems } from "@docs-sdk-dev/reader"
import type { ResolvedPresentationItem } from "./presentation.js"
import type { Labels } from "./labels-runtime.js"
import type { Document } from "@docs-sdk-dev/core"
import type { PageModel, RuntimeVisibility } from "./runtime.js"
import type { Navigation, OutlineItem } from "@docs-sdk-dev/core"
import { composeTheme, type ThemeContent } from "./renderers.js"
import type { ThemeConfig, ThemeTokens } from "@docs-sdk-dev/core/theme"

export type RegionName =
  "Header" | "Sidebar" | "Outline" | "OutlineActions" | "Footer" | "ArticleHeader" | "Pagination"
export type ThemeSlot =
  | "document.head"
  | "brand.before"
  | "brand.after"
  | "header.start"
  | "header.navigation"
  | "header.dimensions"
  | "header.end"
  | "navigation.filters"
  | "navigation.drawer"
  | "navigation.desktop"
  | "navigation.mobile"
  | "navigation.before"
  | "navigation.after"
  | "article.before"
  | "article.actions"
  | "article.after"
  | "outline.compact"
  | "outline.before"
  | "outline.after"
  | "outline.actions"
  | "footer.appearance"

type AccessRegionName =
  "SignIn" | "UserMenu" | "AccessDenied" | "UpgradeRequired" | "ProtectedContent"

export interface ThemeAccessProps<Node> {
  labels?: Labels
  login?: string
  logout?: string
  denied?: string
  upgrade?: string
  account?: { name?: string }
  status?: "sign-in" | "denied" | "locked"
  children: Node
}

export interface ThemeRegionProps<Node> {
  dimensionControls?(region: string, name?: string, options?: ThemeDimensionOptions): Node
  /** Render a named navigation view in a slot or custom layout. */
  navigationView?(name: string, options?: ThemeNavigationOptions): Node
  /** Render direct links to every published combination for this page. */
  editionList?(): Node
  document: Document | (PageModel["document"] & { access?: Document["access"] })
  visibility?: RuntimeVisibility
  navigation: Navigation
  locale: string
  labels?: Labels
  siteTitle: string
  children: Node
}

export interface ThemeDimensionOptions {
  label?: string
  showSingle?: boolean
  /** The display of a published edition dimension. Reading preferences use their own control. */
  presentation?: "links" | "picker"
  /** Unavailable editions appear as disabled options when requested. */
  unavailable?: "hide" | "disable"
  /** Offer the published editions of this document when the current page has no edition switcher. */
  entry?: { document: { scope: string; id: string }; currentLabel: string }
}

export interface ThemeNavigationOptions {
  depth?: number
  presentation?: "tree" | "links" | "picker"
  label?: string
}

type ThemeRegionSelection = { name: RegionName } | { slot: ThemeSlot }

export type DocsRegionProps<Node> = ThemeRegionProps<Node> &
  (
    | { override?: ((props: ThemeRegionProps<Node>) => Node) | null; theme?: never; select?: never }
    | { theme?: NativeDocsTheme<Node>; select: ThemeRegionSelection; override?: never }
  )

/** Resolve a named region or slot before handing its props to the renderer. */
export function resolveThemeRegion<Node>({
  select,
  theme,
  override,
}: Pick<DocsRegionProps<Node>, "select" | "theme" | "override">) {
  if (!select) return override
  return "name" in select ? theme?.[select.name] : theme?.slots?.[select.slot]
}

export type DocsRegions<Node> = Record<
  | "header"
  | "navigation"
  | "article"
  | "outline"
  | "footer"
  | "search"
  | "articleHeader"
  | "content"
  | "pagination",
  () => Node
>

export type DocsArticleProps<Node> = Omit<ThemeRegionProps<Node>, "children"> & {
  theme?: NativeDocsTheme<Node>
  regions: Pick<DocsRegions<Node>, "content"> &
    Partial<Pick<DocsRegions<Node>, "articleHeader" | "pagination">> & {
      reading?: () => Node
      /** Default children of the article.before slot, such as presentation items. */
      before?: () => Node
      /** Default children of the article.after slot, such as presentation items. */
      after?: () => Node
    }
}

export const docsPageRegions = {
  before: ["header", "search"],
  grid: ["navigation", "article", "outline"],
  after: ["footer"],
} as const satisfies Record<string, readonly (keyof DocsRegions<unknown>)[]>

export const docsChrome = {
  header: { className: "bar", "data-slot": "docs-header" },
  headerActions: { className: "ui-header-actions" },
  primaryNavigation: { "data-docs-nav": "primary" },
  article: { "data-docs-page-region": "article" },
  articleHeading: { className: "article-head", "data-slot": "docs-title" },
  articleDescription: { className: "article-lead" },
  pagination: { className: "pager" },
  outlineRail: { className: "ui-outline-rail", "data-docs-page-region": "outline" },
  footer: { className: "site-footer", "data-slot": "docs-footer" },
  brand: { className: "brand", href: "/" },
  articleTitle: { className: "article-title" },
  grid: { className: "layout", "data-docs-layout": "" },
} as const

export function docsLayoutMode(home: boolean, full = false) {
  return full ? "full" : home ? "home" : undefined
}

export interface DocsLayoutProps<Node> {
  /** The visible document outline, after applying the presentation and TOC settings. */
  outline?: readonly OutlineItem[]
  document: Pick<
    Document,
    | "identity"
    | "title"
    | "description"
    | "route"
    | "meta"
    | "showMetadata"
    | "presentation"
    | "template"
  >
  navigation: Navigation
  locale: string
  labels?: Labels
  siteTitle: string
  dimensionControls?: ThemeRegionProps<Node>["dimensionControls"]
  navigationView?: ThemeRegionProps<Node>["navigationView"]
  editionList?: ThemeRegionProps<Node>["editionList"]
  regions: DocsRegions<Node>
}

/** What a theme receives to render one document presentation item. */
export interface PresentationItemProps<Node> {
  item: ResolvedPresentationItem
  document: ThemeRegionProps<Node>["document"]
  locale: string
  labels?: Labels
  /** The built-in rendering of the item, or the section it stands for. */
  children: Node
}

/** Default item placements and renderers contributed by a theme or an extension theme layer. */
export interface ThemePresentation<Node> {
  items?: PresentationItems
  /** Renderers by variant name or item ID. A variant name wins over an item ID. */
  renderers?: Readonly<Record<string, (props: PresentationItemProps<Node>) => Node>>
}

/** The recorded verification of one example on a page, for a theme's ExampleStatus. */
export interface ExampleStatusProps {
  /** The example's ID, as `defineExample` declared it. */
  readonly example: string
  /** One entry per context variant the page shows, such as one per framework. */
  readonly verifications: readonly import("@docs-sdk-dev/core").ExampleVerificationSummary[]
  readonly locale: string
  readonly labels?: Labels
}

export interface ReferenceOptions {
  brand?: string
  logo?: string
  home?: string
  caption?: string
  version?: string
  links?: readonly { label: string; href: string }[]
  repository?: { label: string; href: string }
  modules?: readonly { group: string; label: string; href: string; count?: number }[]
  title?: string
  description?: string
  kind?: "module" | "guide" | "changes"
  entries?: readonly {
    anchor: string
    label: string
    detail?: string
    tone?: "added" | "removed"
  }[]
  filterLabel?: string
  indexLabel?: string
  navigationLabel?: string
  searchLabel?: string
  searchIndex?: { url: string; suggestions?: readonly string[]; placeholder?: string }
  keywords?: readonly string[]
}

export type NativeDocsTheme<Node> = Partial<
  Record<RegionName, ((props: ThemeRegionProps<Node>) => Node) | null>
> &
  ThemeContent<Node> & {
    /** Replace, wrap or remove individual parts of the default layout. */
    slots?: Partial<Record<ThemeSlot, ((props: ThemeRegionProps<Node>) => Node) | null>>
    /** Default navigation preset for this Site theme. The project configuration can override it. */
    navigationPreset?: ThemeConfig["navigationPreset"]
    reference?: (document: DocsLayoutProps<Node>["document"]) => ReferenceOptions
    /** Customize the label and optional detail in a Site reference index without changing its link. */
    referenceEntry?(
      entry: OutlineItem & { route: string },
    ): { label?: string; detail?: string } | undefined
    tokens?: ThemeTokens
    /** In Site, wait for the document markup before capturing an incoming view transition. */
    blockPaintUntilDocumentReady?: boolean
    Layout?(props: DocsLayoutProps<Node>): Node
    FullLayout?(props: DocsLayoutProps<Node>): Node
    EmbeddedLayout?(props: DocsLayoutProps<Node>): Node
    chromeComponents?: Record<string, (props: ThemeRegionProps<Node>) => Node>
    /** Place and render document presentation items such as related links, metadata and source details. */
    presentation?: ThemePresentation<Node>
    /** Render a named icon from the current navigation placement. */
    NavigationIcon?: ((props: { name: string }) => Node) | null
    /** Rendered after each example whose verification a verifier recorded. The default theme shows nothing. */
    ExampleStatus?(props: ExampleStatusProps): Node
    /** Annotates code blocks at build time, such as with types from Twoslash. The default theme annotates nothing. */
    annotateCode?: import("./code-block.js").CodeAnnotator
  } & Partial<Record<AccessRegionName, (props: ThemeAccessProps<Node>) => Node>>

const emptyRegion = () => null

export function completeDocsRegions<Node>(
  regions: Pick<DocsRegions<Node>, "article"> & Partial<DocsRegions<Node | null>>,
): DocsRegions<Node | null> {
  return {
    header: emptyRegion,
    navigation: emptyRegion,
    outline: emptyRegion,
    footer: emptyRegion,
    search: emptyRegion,
    articleHeader: emptyRegion,
    content: regions.article,
    pagination: emptyRegion,
    ...regions,
  }
}

export function resolveDocsLayout<Node>(
  theme: NativeDocsTheme<Node> | undefined,
  surface: "page" | "embedded",
  full = false,
) {
  return (
    (surface === "embedded" && theme?.EmbeddedLayout) ||
    (full ? theme?.FullLayout : theme?.Layout) ||
    undefined
  )
}

const defaultLayoutKey = Symbol.for("docs-sdk.default-layout")

/** Frameworks brand their stock layouts so inheritance preserves the host's default regions. */
export function defaultDocsLayout<Component extends (...args: never[]) => unknown>(
  layout: Component,
): Component {
  return Object.assign(staticRegion(layout), { [defaultLayoutKey]: true })
}

export function isDefaultDocsLayout(layout: unknown): boolean {
  return (
    typeof layout === "function" &&
    (layout as { [defaultLayoutKey]?: boolean })[defaultLayoutKey] === true
  )
}

export function resolveCustomDocsLayout<Node>(
  theme: NativeDocsTheme<Node> | undefined,
  full = false,
) {
  const layout = resolveDocsLayout(theme, "page", full)
  return isDefaultDocsLayout(layout) ? undefined : layout
}

type TokenLayer = Record<string, Record<string, string | { light?: string; dark?: string }>>
function mergeTokens(parent: ThemeTokens | undefined, overrides: ThemeTokens | undefined) {
  const tokens: TokenLayer = {}
  for (const [domain, group] of Object.entries({ ...parent, ...overrides })) {
    const inherited = (parent as TokenLayer | undefined)?.[domain]
    const definitions = (tokens[domain] = { ...inherited })
    for (const [key, value] of Object.entries(group ?? {})) {
      const previous = inherited?.[key]
      definitions[key] =
        typeof value === "string" || previous === undefined
          ? value
          : {
              ...(typeof previous === "string" ? { light: previous, dark: previous } : previous),
              ...value,
            }
    }
  }
  return tokens as ThemeTokens
}

export function composeNativeTheme<Node>(
  parent: NativeDocsTheme<Node> | undefined,
  overrides: NativeDocsTheme<Node>,
): NativeDocsTheme<Node> {
  const specified = Object.fromEntries(
    Object.entries(overrides).filter(([, value]) => value !== undefined),
  ) as NativeDocsTheme<Node>
  const theme = composeTheme<Node, NativeDocsTheme<Node>>(parent, specified)
  if (overrides.chromeComponents)
    theme.chromeComponents = { ...parent?.chromeComponents, ...overrides.chromeComponents }
  if (overrides.presentation) {
    const items = mergePresentationItems(parent?.presentation?.items, overrides.presentation.items)
    const renderers = { ...parent?.presentation?.renderers, ...overrides.presentation.renderers }
    theme.presentation = {
      ...(items && { items }),
      ...(Object.keys(renderers).length && { renderers }),
    }
  }
  if (overrides.slots)
    theme.slots = {
      ...parent?.slots,
      ...Object.fromEntries(
        Object.entries(overrides.slots).filter(([, value]) => value !== undefined),
      ),
    }
  return overrides.tokens
    ? { ...theme, tokens: mergeTokens(parent?.tokens, overrides.tokens) }
    : theme
}

const regionNames: readonly RegionName[] = [
  "Header",
  "Sidebar",
  "Outline",
  "OutlineActions",
  "Footer",
  "ArticleHeader",
  "Pagination",
]
const staticRegionKey = Symbol.for("docs-sdk.static-region")

/**
 * Mark a region component that renders the same markup on every page around its children, such as a site banner.
 * Soft navigation keeps working with it, since nothing it adds changes between pages.
 */
export function staticRegion<Component extends (...args: never[]) => unknown>(
  component: Component,
): Component {
  return Object.assign(component, { [staticRegionKey]: true })
}

export function isStaticRegion(component: unknown) {
  return (
    typeof component === "function" &&
    (component as { [staticRegionKey]?: boolean })[staticRegionKey] === true
  )
}

/** Slots outside the article and outline must remain stable during soft navigation. */
export function hasChangingShellSlots<Node>(slots: NativeDocsTheme<Node>["slots"]) {
  return Object.entries(slots ?? {}).some(
    ([name, component]) =>
      !!component &&
      name !== "navigation.filters" &&
      !name.startsWith("article.") &&
      !name.startsWith("outline.") &&
      !isStaticRegion(component),
  )
}

/** Whether the Framework theme can keep its shell while the host replaces the page regions. */
export function themeSupportsSoftNavigation<Node>(theme: NativeDocsTheme<Node>) {
  return (
    !hasChangingShellSlots(theme.slots) &&
    [theme.Header, theme.Sidebar, theme.Outline, theme.Footer, theme.Pagination].every(
      (region) => !region || isStaticRegion(region),
    )
  )
}

/**
 * Compose theme plugins in order. Renderers merge, and when two plugins wrap the same region, the later one wraps the
 * earlier one's output, so a banner and an Ask AI button can both extend the header. Plugins that replace a region
 * without rendering its children end the chain there.
 */
type ThemeRegion<Node> = (props: ThemeRegionProps<Node>) => Node

/** Merge layers without evaluating native components outside their renderer. */
export function composeThemeLayers<Node>(
  render: (component: ThemeRegion<Node>, props: ThemeRegionProps<Node>) => Node,
  themes: readonly NativeDocsTheme<Node>[],
): NativeDocsTheme<Node> {
  function wrap(outer: ThemeRegion<Node>, inner: ThemeRegion<Node> | null): ThemeRegion<Node> {
    const region = (props: ThemeRegionProps<Node>) =>
      render(outer, {
        ...props,
        get children() {
          return inner ? render(inner, props) : (null as Node)
        },
      })
    return isStaticRegion(outer) && (inner === null || isStaticRegion(inner))
      ? staticRegion(region)
      : region
  }
  return themes.reduce<NativeDocsTheme<Node>>((parent, theme) => {
    const composed = composeNativeTheme(parent, theme)
    for (const name of regionNames) {
      const outer = theme[name]
      const inner = parent[name]
      if (outer && inner !== undefined) composed[name] = wrap(outer, inner)
    }
    for (const name of Object.keys(theme.slots ?? {}) as ThemeSlot[]) {
      const outer = theme.slots?.[name]
      const inner = parent.slots?.[name]
      if (outer && inner !== undefined) composed.slots![name] = wrap(outer, inner)
    }
    return composed
  }, {})
}

/**
 * Compose theme plugins in order. Renderers merge, and when two plugins wrap the same region, the later one wraps the
 * earlier one's output, so a banner and an Ask AI button can both extend the header. Plugins that replace a region
 * without rendering its children end the chain there.
 */
export function composeThemes<Node>(
  ...themes: readonly NativeDocsTheme<Node>[]
): NativeDocsTheme<Node> {
  return composeThemeLayers((component, props) => component(props), themes)
}

export {
  createScopedThemes,
  scopedStylesheets,
  scopedThemeCompanion,
  scopedTokenStyles,
} from "./scoped-themes.js"
