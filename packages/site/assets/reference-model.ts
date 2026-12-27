import { filterNavigationView } from "@docs-sdk-dev/reader"
import type { Document } from "@docs-sdk-dev/core"
import type { SitePageRenderInput } from "@docs-sdk-dev/node/internal/site-build"
import { anchorHref } from "@docs-sdk-dev/web/anchor-navigation"
import { englishLabels } from "@docs-sdk-dev/web/labels"
import type { DocsLayoutProps, NativeDocsTheme, ReferenceOptions } from "@docs-sdk-dev/web/theme"

function matchesScope(scope: string, roots: readonly string[]) {
  return roots.some((root) => scope === root || scope.startsWith(root + "/"))
}

export function usesReference(document: Document, theme: SitePageRenderInput["assets"]["theme"]) {
  const layout = document.nativeView?.layout ?? document.presentation?.layout
  if (
    document.key === "404" ||
    layout === false ||
    layout === "custom" ||
    layout === "full" ||
    layout === "home"
  )
    return false
  const { scope } = document.identity
  return theme?.preset === "reference" || matchesScope(scope, theme?.referenceScopes ?? [])
}

const routesBySite = new WeakMap<Document[], Map<string, Document>>()

// Resolve both destinations from the visible navigation for this edition. A scope
// need not be a URL prefix, and another edition may not have an API at all.
export function referenceSections(
  navigation: DocsLayoutProps<unknown>["navigation"],
  documents: Document[],
  theme: SitePageRenderInput["assets"]["theme"],
  lang: string,
  reference: boolean,
  route: string,
) {
  if (!theme?.referenceScopes?.length) return
  let pages = routesBySite.get(documents)
  if (!pages) {
    pages = new Map(documents.map((page) => [page.route, page]))
    routesBySite.set(documents, pages)
  }
  let guide: string | undefined
  let api: string | undefined
  for (const group of navigation.groups) {
    for (const item of group.items) {
      const page = pages.get(item.route)
      if (!page || page.navigationHidden || page.key === "404") continue
      if (usesReference(page, theme)) api ??= item.route
      else if (!matchesScope(page.identity.scope, theme.referenceScopes)) guide ??= item.route
      if (guide && api) {
        const zh = lang.startsWith("zh")
        return [
          { href: reference ? guide : route, label: zh ? "指南" : "Guides", current: !reference },
          { href: reference ? route : api, label: "API", current: reference },
        ]
      }
    }
  }
}

export function referenceNavigation(
  siteNavigation: DocsLayoutProps<unknown>["navigation"],
  theme: SitePageRenderInput["assets"]["theme"],
  sidebar: string | false,
  themePreset: NativeDocsTheme<unknown>["navigationPreset"],
  reference: boolean,
  mixed: boolean,
) {
  const guide = mixed && !reference
  const preset = theme?.navigationPreset ?? themePreset
  return {
    navigation: guide ? guideNavigation(siteNavigation, theme, sidebar, preset) : siteNavigation,
    navigationPreset:
      guide && theme?.guideSidebar === false && preset === "sidebar"
        ? undefined
        : (preset ?? (reference || theme?.skin === "fumadocs" ? ("sidebar" as const) : undefined)),
    // Docking the brand and switcher in the sidebar would move them on every section change.
    chrome: mixed ? { header: "top" as const, ...theme?.chrome } : theme?.chrome,
  }
}

// Keep the reader's nested directory and edition selection. An explicitly
// authored view or a page-specific sidebar always takes precedence.
function guideNavigation(
  navigation: DocsLayoutProps<unknown>["navigation"],
  theme: SitePageRenderInput["assets"]["theme"],
  sidebar: string | false,
  preset: "sidebar" | "products" | undefined,
) {
  const scopes = theme?.referenceScopes
  if (
    !scopes ||
    sidebar !== "sidebar" ||
    navigation.views?.sidebar ||
    theme.chrome?.tree ||
    preset === "products"
  )
    return navigation
  const routes = new Set(
    navigation.groups
      .filter((group) => !matchesScope(group.scope, scopes))
      .flatMap((group) => group.items.map((item) => item.route)),
  )
  if (
    theme.guideSidebar === false ||
    (theme.guideSidebar !== true && preset !== "sidebar" && routes.size < 2)
  )
    return navigation
  const tree = navigation.automaticSidebar
  if (!tree) return navigation
  const view = filterNavigationView(
    tree,
    tree.context,
    (node) => !node.route || routes.has(node.route),
  )
  return { ...navigation, automaticSidebar: view, views: { ...navigation.views, sidebar: view } }
}

export type ReferenceEntry = NativeDocsTheme<unknown>["referenceEntry"]

export type ReferenceConfig = NativeDocsTheme<unknown>["reference"]

export function referenceModel(
  {
    document,
    navigation,
    siteTitle,
    locale,
    outline = [],
    labels = englishLabels,
  }: DocsLayoutProps<unknown>,
  sidebar: boolean,
  entry: ReferenceEntry,
  configure: ReferenceConfig,
) {
  const options = configure?.(document) ?? {}
  const { title, route } = document
  const prefix = title + "."
  const rows =
    options.entries?.map((row) => ({
      ...row,
      href: anchorHref(row.anchor),
      text: row.label,
      hidden: false,
      level: 1,
    })) ??
    outline.map((item) => {
      const { anchor, text, level, hidden } = item
      const custom = entry?.({ ...item, route })
      return {
        href: anchorHref(anchor),
        text,
        level,
        hidden,
        label: custom?.label ?? (text.startsWith(prefix) ? text.slice(prefix.length) : text),
        detail: custom?.detail,
        tone: undefined,
      }
    })
  const modules: NonNullable<ReferenceOptions["modules"]> =
    options.modules ??
    navigation.groups.flatMap((group) =>
      group.items.map((item) => ({
        group: group.label,
        label: item.title,
        href: item.route,
      })),
    )
  const groups = new Map<string, (typeof modules)[number][]>()
  for (const item of modules) {
    if (!groups.has(item.group)) groups.set(item.group, [])
    groups.get(item.group)!.push(item)
  }
  const zh = locale.startsWith("zh")
  const guide = options.kind === "guide" || options.kind === "changes"
  const index = options.indexLabel ?? (guide ? labels.onThisPage : zh ? "符号" : "Symbols")
  return {
    ...options,
    shortcuts:
      options.modules &&
      options.links?.every((link) => modules.some((item) => item.href === link.href)),
    route,
    home: options.home ?? "/",
    brand: options.brand ?? siteTitle,
    title: options.title ?? title,
    description: options.description ?? document.description,
    pageTitle: title,
    rows,
    sidebar,
    groups: Array.from(groups, ([label, items]) => ({ label, items })),
    navigation: options.navigationLabel ?? labels.documentationNavigation,
    index,
    moduleTitle: modules.find((item) => item.href === route)?.label ?? (zh ? "模块" : "Modules"),
    filter: options.filterLabel ?? (zh ? "筛选符号" : "Filter symbols"),
    search: options.searchLabel ?? labels.searchDocs,
    empty: labels.searchNoResults,
    guide,
    custom: !!configure,
  }
}
