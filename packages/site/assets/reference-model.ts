import type { Document } from "@docs-sdk-dev/core"
import type { SitePageRenderInput } from "@docs-sdk-dev/node/internal/site-build"
import { anchorHref } from "@docs-sdk-dev/web/anchor-navigation"
import { englishLabels } from "@docs-sdk-dev/web/labels"
import type { DocsLayoutProps, NativeDocsTheme } from "@docs-sdk-dev/web/theme"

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
  return (
    theme?.preset === "reference" ||
    !!theme?.referenceScopes?.some((root) => scope === root || scope.startsWith(root + "/"))
  )
}

export type ReferenceEntry = NativeDocsTheme<unknown>["referenceEntry"]

export function referenceModel(
  {
    document: { title, route },
    outline = [],
    labels = englishLabels,
  }: Pick<DocsLayoutProps<unknown>, "document" | "outline" | "labels">,
  sidebar: boolean,
  entry: ReferenceEntry,
) {
  const prefix = title + "."
  const rows = outline.map((item) => {
    const { anchor, text, level, hidden } = item
    const custom = entry?.({ ...item, route })
    return {
      href: anchorHref(anchor),
      text,
      label: custom?.label ?? (text.startsWith(prefix) ? text.slice(prefix.length) : text),
      detail: custom?.detail,
      level,
      hidden,
    }
  })
  return {
    title,
    rows,
    sidebar,
    navigation: labels.documentationNavigation,
    index: labels.onThisPage,
    filter: labels.search + " · " + labels.onThisPage,
    empty: labels.searchNoResults,
  }
}
