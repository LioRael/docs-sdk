import type { Document } from "@docs-sdk-dev/core"
import { editSource, isSourceAssetPath } from "@docs-sdk-dev/core/internal/navigation"
import { DocsError } from "@docs-sdk-dev/reader"
import { resolveTheme, type ThemeConfig } from "@docs-sdk-dev/core/theme"
import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
import { type NativeDocsTheme } from "./theme.js"

/** Match a companion to the physical document stem, including compound page extensions. */
export function scopedThemeCompanion(source: string) {
  return source.replace(/\.(?:(?:doc|page|view)\.)?(?:mdx?|json|tsx?)$/, "") + ".theme"
}

export function createScopedThemes<Node>(
  base: NativeDocsTheme<Node>,
  layers: Readonly<Record<string, NativeDocsTheme<Node>>>,
  compose: (...themes: readonly NativeDocsTheme<Node>[]) => NativeDocsTheme<Node>,
) {
  const cache = new Map<
    string,
    { theme: NativeDocsTheme<Node>; tokens: boolean; paths: readonly string[]; shell: string }
  >()
  return function themeFor(document: Document, groupTheme?: string | null) {
    const source = editSource(document)
    const entry = source && isSourceAssetPath(source) ? source : undefined
    const parts = (
      entry ??
      ["content/pages", document.identity.scope, document.identity.id].filter(Boolean).join("/")
    ).split("/")
    const companion = scopedThemeCompanion(parts.join("/"))
    parts.pop()
    const paths: string[] = []
    const add = (path: string) => {
      if (Object.hasOwn(layers, path) && !paths.includes(path)) paths.push(path)
    }
    const folders = (path: readonly string[]) => {
      for (let depth = 1; depth <= path.length; depth++)
        add(path.slice(0, depth).join("/") + "/_theme")
    }
    folders(parts)
    const named = document.meta?.theme
    const themeOrigin = document.defaultOrigins?.findLast(({ field }) => field === "theme")
    const origin = themeOrigin?.source
    const explicit = origin ? !/(?:^|\/)_?meta\.(?:ts|json)$/.test(origin) : named !== undefined
    const clearsTheme = named === null || themeOrigin?.action === "clear"
    function addNamed(name: string, owner: readonly string[], declaredAt?: string) {
      const candidates = Array.from(
        { length: owner.length },
        (_, index) => owner.slice(0, owner.length - index).join("/") + "/" + name + ".theme",
      )
      const namedPath = candidates.find((path) => Object.hasOwn(layers, path))
      if (!namedPath)
        throw new DocsError(
          "DOCS_SITE_INVALID",
          "The scoped theme " + name + " is unavailable for " + (entry ?? document.route) + ".",
          { source: declaredAt ?? entry, field: "theme" },
        )
      add(namedPath)
    }
    if (!explicit && typeof named === "string") {
      const owner = origin && isSourceAssetPath(origin) ? origin.split("/").slice(0, -1) : parts
      if (owner !== parts) folders(owner)
      if (groupTheme !== null) addNamed(named, owner, origin)
    }
    if (typeof groupTheme === "string" && !(explicit && clearsTheme)) addNamed(groupTheme, parts)
    if (explicit && typeof named === "string") addNamed(named, parts, origin)
    if (!explicit && !clearsTheme) add(companion)
    if (!paths.length) return
    const key = paths.join("\n")
    let scoped = cache.get(key)
    if (!scoped) {
      const selected = paths.map((path) => {
        const layer = layers[path]
        if (!layer || typeof layer !== "object" || Array.isArray(layer))
          throw new DocsError(
            "DOCS_SITE_INVALID",
            "Export a Framework theme from the scoped theme module.",
            {
              source: path,
            },
          )
        return layer
      })
      scoped = {
        theme: compose(base, ...selected),
        paths,
        tokens: selected.some((theme) => theme.tokens !== undefined),
        shell: paths
          .filter((_, index) => {
            const layer = selected[index]!
            return (
              [layer.Header, layer.Sidebar, layer.Footer, layer.Pagination].some(
                (region) => region !== undefined,
              ) ||
              Object.keys(layer.slots ?? {}).some(
                (slot) =>
                  slot !== "navigation.filters" &&
                  !slot.startsWith("article.") &&
                  !slot.startsWith("outline."),
              )
            )
          })
          .join(" "),
      }
      cache.set(key, scoped)
    }
    return scoped
  }
}

export function scopedStylesheets(
  paths: readonly string[] | undefined,
  styles: Readonly<Record<string, readonly string[]>> | undefined,
) {
  return [...new Set(paths?.flatMap((key) => styles?.[key] ?? []))]
}

export function scopedTokenStyles<Node>(
  scoped: ReturnType<ReturnType<typeof createScopedThemes<Node>>>,
  config?: ThemeConfig,
) {
  if (!scoped?.tokens || config?.cssMode === "replace" || config?.cssMode === "none") return
  return themeTokenStyles(resolveTheme(config, scoped.theme.tokens))
}
