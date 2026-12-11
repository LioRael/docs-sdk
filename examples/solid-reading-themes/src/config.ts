import type { ThemeConfig } from "@docs-sdk-dev/core/theme"

export const archive = {
  navigationPreset: "sidebar",
  module: "@docs-sdk-dev/example-reading-themes/archive",
} satisfies ThemeConfig

export const scrub = {
  module: "@docs-sdk-dev/example-reading-themes/scrub",
  clientModule: "@docs-sdk-dev/example-reading-themes/client",
} satisfies ThemeConfig
