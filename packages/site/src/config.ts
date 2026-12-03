export {
  defineMeta,
  nav,
  type FolderDefaults,
  type FolderMetadata,
  defineConfig,
  defineTokens,
  defineComponent,
  type ThemeConfig,
  type ThemeTokens,
  type ThemePreset,
  type DocsConfig,
  type DocsConfigFactory,
  type PageView,
  type ViewModule,
  type ComponentDefinition,
  type ComponentProp,
  type FrontmatterSchema,
  type StandardSchemaV1,
} from "@docs-sdk-dev/node/config"

import { defineTokens, type ThemePreset } from "@docs-sdk-dev/node/config"
import {
  defineTheme as composeTheme,
  type SolidDocsTheme,
} from "@docs-sdk-dev/solid/theme-definition"
export { defineRenderers, defineThemeProfile } from "@docs-sdk-dev/solid/theme-definition"

type ThemeDefinition = SolidDocsTheme & { extends?: SolidDocsTheme }

function isTokenPreset(theme: ThemeDefinition | ThemePreset): theme is ThemePreset {
  return (
    typeof (theme as Partial<ThemePreset>).id === "string" &&
    typeof (theme as Partial<ThemePreset>).title === "string"
  )
}

export function defineTheme(theme: ThemeDefinition): SolidDocsTheme
/** @deprecated Use defineTokens for a visual token preset. */
export function defineTheme(preset: ThemePreset): ThemePreset
export function defineTheme(theme: ThemeDefinition | ThemePreset): SolidDocsTheme | ThemePreset {
  return isTokenPreset(theme) ? defineTokens(theme) : composeTheme(theme)
}
