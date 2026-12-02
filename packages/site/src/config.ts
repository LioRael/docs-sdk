export { defineMeta, type FolderMetadata, defineConfig, defineTokens, defineComponent, type ThemeConfig, type ThemeTokens, type ThemePreset, type DocsConfig, type DocsConfigFactory,
  type ComponentDefinition, type ComponentProp, type FrontmatterSchema, type StandardSchemaV1 } from "@docs-sdk-dev/cli/config"

import { defineTokens, type ThemePreset } from "@docs-sdk-dev/cli/config"
import { defineTheme as composeTheme, type SolidDocsTheme } from "@docs-sdk-dev/solid/theme-definition"
export { defineRenderers, defineThemeProfile } from "@docs-sdk-dev/solid/theme-definition"

type ThemeDefinition = SolidDocsTheme & { extends?: SolidDocsTheme }

export function defineTheme(theme: ThemeDefinition): SolidDocsTheme
/** @deprecated Use defineTokens for a visual token preset. */
export function defineTheme(preset: ThemePreset): ThemePreset
export function defineTheme(theme: ThemeDefinition | ThemePreset) {
  return "id" in theme || "tokens" in theme || "title" in theme
    ? defineTokens(theme as ThemePreset) : composeTheme(theme)
}
