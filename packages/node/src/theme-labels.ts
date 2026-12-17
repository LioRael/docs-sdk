import { DocsError } from "@docs-sdk-dev/core"
import { parseJsonObject } from "@docs-sdk-dev/core/content-json"
import { extensionIdentity } from "@docs-sdk-dev/core/extensions"
import {
  compileThemeLabels,
  ThemeLabelError,
  themeLabelSources,
  type ThemeLabelSource,
} from "@docs-sdk-dev/web/internal/theme-labels"
import type { ProjectDefinition } from "./load-config.js"
import type { Snapshot } from "./project.js"

export function loadThemeLabels(
  files: Snapshot["files"],
  definition: ProjectDefinition,
  configFile?: string,
): ProjectDefinition {
  try {
    const sources: ThemeLabelSource[] = []
    for (const extension of definition.registry?.ordered ?? []) {
      if (extension.themeLabels === undefined) continue
      const name = extensionIdentity(extension)
      const file = definition.registry?.origins.get(extension) ?? configFile
      // Check the declared array without Array.isArray widening its typed packs to any.
      const packs: unknown = extension.themeLabels
      if (!Array.isArray(packs))
        throw new DocsError("DOCS_SITE_INVALID", "Expected an array of theme language packs.", {
          field: "themeLabels",
          source: file,
        })
      const origin = { kind: "extension", source: file ? `${name} (${file})` : name } as const
      for (const pack of extension.themeLabels) {
        if (!pack || typeof pack !== "object")
          throw new DocsError("DOCS_SITE_INVALID", "Expected a theme language pack.", {
            field: "themeLabels",
            source: file,
          })
        sources.push({ locale: pack.locale, labels: pack.labels, origin })
      }
    }
    for (const [path, file] of files) {
      const match = /^site\/labels\/([^/]+)\.json$/.exec(path)
      if (!match || file.git) continue
      const labels = parseJsonObject(file.text, path, "DOCS_SITE_INVALID")
      sources.push({
        locale: match[1]!,
        labels,
        origin: { kind: "file", source: path },
      })
    }
    sources.push(...themeLabelSources(definition.site?.labels, configFile))
    if (!sources.length) return definition
    const catalog = compileThemeLabels(sources)
    return {
      ...definition,
      site: { ...definition.site, labels: catalog.overrides },
      themeLabelSources: sources,
    }
  } catch (error) {
    if (error instanceof ThemeLabelError)
      throw new DocsError("DOCS_SITE_INVALID", error.message, {
        field: error.field,
        source: error.origin.source,
      })
    throw error
  }
}
