import type { SolidDocsTheme } from "./theme.js"
import { composeTheme } from "@docs-sdk-dev/web/renderers"
import type { JSX } from "@solidjs/web"
export { defineRenderers, defineThemeProfile } from "./renderers.js"
export type { SolidDocsTheme } from "./theme.js"

/** Extend only the layouts or region components that change. */
export function defineTheme({
  extends: parent,
  ...overrides
}: SolidDocsTheme & { extends?: SolidDocsTheme }): SolidDocsTheme {
  return composeTheme<JSX.Element, SolidDocsTheme>(parent, overrides)
}
