import { DocsError, type Document } from "@docs-sdk-dev/core"
import { resolveTheme, type ThemeConfig } from "@docs-sdk-dev/core/theme"
import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
import { composeThemes, type NativeDocsTheme } from "@docs-sdk-dev/web/theme"

export function createScopedThemes<Node>(
  base: NativeDocsTheme<Node>,
  layers: Readonly<Record<string, NativeDocsTheme<Node>>>,
) {
  const cache = new Map<
    string,
    { theme: NativeDocsTheme<Node>; tokens: boolean; paths: readonly string[] }
  >()
  return function themeFor(document: Document) {
    const entry = document.provenance.find(
      ({ layer, git, source }) => layer === "entry" && !git && source.startsWith("content/pages/"),
    )?.source
    const parts = (
      entry ??
      ["content/pages", document.identity.scope, document.identity.id].filter(Boolean).join("/")
    ).split("/")
    const stem = parts.pop()!.replace(/\.(?:(?:doc|page|view)\.)?(?:mdx?|json|tsx?)$/, "")
    const paths = []
    for (let depth = 2; depth <= parts.length; depth++) {
      const path = parts.slice(0, depth).join("/") + "/_theme"
      if (Object.hasOwn(layers, path)) paths.push(path)
    }
    const named = document.meta?.theme
    if (named !== undefined && named !== null && typeof named === "string") {
      const path = Array.from(
        { length: parts.length - 1 },
        (_, index) => parts.slice(0, parts.length - index).join("/") + "/" + named + ".theme",
      ).find((path) => Object.hasOwn(layers, path))
      if (!path)
        throw new DocsError(
          "DOCS_SITE_INVALID",
          "The named scoped theme is not available for this page.",
          {
            source: entry,
            field: "theme",
          },
        )
      paths.push(path)
    }
    const path = parts.join("/") + "/" + stem + ".theme"
    if (Object.hasOwn(layers, path) && !paths.includes(path)) paths.push(path)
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
        theme: composeThemes(base, ...selected),
        paths,
        tokens: selected.some((theme) => theme.tokens !== undefined),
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
  if (!scoped?.tokens || config?.cssMode === "replace") return
  return themeTokenStyles(resolveTheme(config, scoped.theme.tokens))
}
