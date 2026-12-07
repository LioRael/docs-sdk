import type { SolidDocsTheme } from "./theme.js"
import { composeThemeLayers } from "@docs-sdk-dev/web/theme"
import { createComponent } from "solid-js"
import type { JSX } from "@solidjs/web"

/** Extend only the layouts or region components that change. */
export function defineTheme({
  extends: parent,
  ...overrides
}: SolidDocsTheme & { extends?: SolidDocsTheme }): SolidDocsTheme {
  return parent ? composeThemes(parent, overrides) : overrides
}

/** Compose theme plugins in order: renderers merge and later plugins wrap earlier ones' regions. */
export const composeThemes = (...themes: readonly SolidDocsTheme[]): SolidDocsTheme =>
  composeThemeLayers<JSX.Element>(createComponent, themes)
