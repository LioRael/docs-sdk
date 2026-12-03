import type { Document } from "@docs-sdk-dev/core"
import type { Navigation } from "@docs-sdk-dev/core/reader"
import type { ThemeContent } from "./renderers.js"

type RegionName = "Header" | "Sidebar" | "Outline" | "Footer" | "ArticleHeader" | "Pagination"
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
    Layout?(props: DocsLayoutProps<Node>): Node
    FullLayout?(props: DocsLayoutProps<Node>): Node
    EmbeddedLayout?(props: DocsLayoutProps<Node>): Node
  } & Partial<Record<AccessRegionName, (props: ThemeAccessProps<Node>) => Node>>
