import type { Document } from "@docs-sdk-dev/core"
import type { Navigation } from "@docs-sdk-dev/core/reader"
import { composeTheme, type ThemeContent } from "./renderers.js"
import type { ThemeTokens } from "@docs-sdk-dev/core/theme"

export type RegionName =
  "Header" | "Sidebar" | "Outline" | "Footer" | "ArticleHeader" | "Pagination"
type AccessRegionName =
  "SignIn" | "UserMenu" | "AccessDenied" | "UpgradeRequired" | "ProtectedContent"

export interface ThemeAccessProps<Node> {
  login?: string
  logout?: string
  denied?: string
  upgrade?: string
  account?: { name?: string }
  status?: "sign-in" | "denied" | "locked"
  children: Node
}

export interface ThemeRegionProps<Node> {
  dimensionControls?(region: string): Node
  document: Document
  navigation: Navigation
  locale: string
  siteTitle: string
  children: Node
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
  document: Pick<Document, "identity" | "title" | "description" | "route" | "meta" | "template">
  navigation: Navigation
  locale: string
  siteTitle: string
  regions: DocsRegions<Node>
}

export type NativeDocsTheme<Node> = Partial<
  Record<RegionName, (props: ThemeRegionProps<Node>) => Node>
> &
  ThemeContent<Node> & {
    tokens?: ThemeTokens
    Layout?(props: DocsLayoutProps<Node>): Node
    FullLayout?(props: DocsLayoutProps<Node>): Node
    EmbeddedLayout?(props: DocsLayoutProps<Node>): Node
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
  const theme = composeTheme<Node, NativeDocsTheme<Node>>(parent, overrides)
  return overrides.tokens
    ? { ...theme, tokens: mergeTokens(parent?.tokens, overrides.tokens) }
    : theme
}
