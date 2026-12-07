import { twoslashTheme } from "@docs-sdk-dev/solid/twoslash"
import "@docs-sdk-dev/solid/twoslash.css"
import { defineTheme, type ThemeRegionProps } from "@docs-sdk-dev/solid/theme"

import { staticRegion } from "@docs-sdk-dev/web/theme"

export default defineTheme({
  extends: twoslashTheme(),
  slots: {
    "navigation.filters": null,
    "header.end": staticRegion(({ children, dimensionControls }: ThemeRegionProps) => (
      <>
        {dimensionControls?.("header", "locale")}
        <div class="docs-header-preferences" data-docs-nav="header-preferences">
          {dimensionControls?.("header", "framework")}
        </div>
        {children}
      </>
    )),
    "navigation.drawer": staticRegion(({ dimensionControls }: ThemeRegionProps) => (
      <>
        {dimensionControls?.("drawer", "locale")}
        {dimensionControls?.("drawer", "framework")}
      </>
    )),
  },
})
