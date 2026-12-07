import type { DocumentationClientEvents } from "@docs-sdk-dev/core/events"
import { DocsError } from "@docs-sdk-dev/core"
import type { SolidDocsTheme } from "@docs-sdk-dev/solid/theme"
import { composeThemes, type NativeDocsTheme } from "@docs-sdk-dev/web/theme"

/** An opt-in Site theme layer with an optional list of required local plugin names. */
export interface SiteThemePlugin {
  theme: SolidDocsTheme
  requires?: readonly string[]
}

/** Optional browser hooks in a convention-discovered plugin's sibling client entry. */
export interface SiteThemePluginClient {
  mountTheme?(root: Document, signal: AbortSignal): void
  documentationEvents?(root: Document, signal: AbortSignal): DocumentationClientEvents | undefined
}

/** Declare a theme layer. The filename supplies the stable plugin name. */
export function defineThemePlugin(plugin: SiteThemePlugin): SiteThemePlugin {
  return plugin
}

type ThemePlugin<Node> = { theme: NativeDocsTheme<Node>; requires?: readonly string[] }

/** Compose enabled layers in dependency order on top of the selected Site theme. */
export function composeSiteTheme<Node>(
  base: NativeDocsTheme<Node>,
  entries: readonly (readonly [
    id: string,
    source: string,
    plugin: ThemePlugin<Node> | NativeDocsTheme<Node>,
  ])[],
  compose: (...themes: readonly NativeDocsTheme<Node>[]) => NativeDocsTheme<Node> = composeThemes,
): NativeDocsTheme<Node> {
  const plugins = new Map<string, { source: string; plugin: ThemePlugin<Node> }>()
  for (const [id, source, value] of entries) {
    const invalid = () =>
      new DocsError("DOCS_SITE_INVALID", "Export a theme layer or defineThemePlugin descriptor.", {
        source,
      })
    if (plugins.has(id))
      throw new DocsError("DOCS_SITE_INVALID", `Duplicate theme plugin ${id}.`, { source })
    if (!value || typeof value !== "object" || Array.isArray(value)) throw invalid()
    const plugin = "theme" in value ? value : { theme: value }
    if (
      !plugin.theme ||
      typeof plugin.theme !== "object" ||
      Array.isArray(plugin.theme) ||
      (plugin.requires !== undefined &&
        (!Array.isArray(plugin.requires) ||
          plugin.requires.some((name) => typeof name !== "string")))
    )
      throw invalid()
    plugins.set(id, { source, plugin })
  }
  const sorted: NativeDocsTheme<Node>[] = []
  const resolved = new Set<string>()
  function visit(id: string, parents: readonly string[]) {
    if (resolved.has(id)) return
    const entry = plugins.get(id)
    if (!entry)
      throw new DocsError("DOCS_SITE_INVALID", `Enable required theme plugin ${id}.`, {
        source: plugins.get(parents.at(-1)!)?.source,
      })
    if (parents.includes(id))
      throw new DocsError(
        "DOCS_SITE_INVALID",
        `Theme plugin cycle ${[...parents, id].join(" → ")}.`,
        {
          source: entry.source,
        },
      )
    for (const dependency of entry.plugin.requires ?? []) visit(dependency, [...parents, id])
    sorted.push(entry.plugin.theme)
    resolved.add(id)
  }
  for (const id of plugins.keys()) visit(id, [])
  return compose(base, ...sorted)
}
