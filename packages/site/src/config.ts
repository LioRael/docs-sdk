import type {
  DocsConfig as ProjectConfig,
  DocsConfigFactory as ProjectConfigFactory,
} from "@docs-sdk-dev/node/config"
import type { SiteViteConfig } from "./vite-options.js"
export type { SiteViteConfig, SiteViteOptions, SiteVitePhase } from "./vite-options.js"

export type DocsConfig = ProjectConfig & {
  site?: { vite?: SiteViteConfig }
}
export type DocsConfigFactory = (
  inputs: Parameters<ProjectConfigFactory>[0],
) => DocsConfig | Promise<DocsConfig>

export function defineConfig(config: DocsConfig): DocsConfig
export function defineConfig(config: DocsConfigFactory): DocsConfigFactory
export function defineConfig(config: DocsConfig | DocsConfigFactory) {
  return config
}

export {
  defineMeta,
  nav,
  type FolderDefaults,
  type FolderMetadata,
  defineTokens,
  defineComponent,
  type ThemeConfig,
  type ThemeTokens,
  type ThemePreset,
  type PageView,
  type ViewModule,
  type ComponentDefinition,
  type ComponentProp,
  type FrontmatterSchema,
  type StandardSchemaV1,
} from "@docs-sdk-dev/node/config"
