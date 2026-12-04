import type { SolidDocsTheme } from "./theme.js"
import { composeNativeTheme } from "@docs-sdk-dev/web/theme"
import type { JSX } from "@solidjs/web"

/** Extend only the layouts or region components that change. */
export function defineTheme({
  extends: parent,
  ...overrides
}: SolidDocsTheme & { extends?: SolidDocsTheme }): SolidDocsTheme {
  return composeNativeTheme<JSX.Element>(parent, overrides)
}
