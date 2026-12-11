import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({
  slots: {
    "navigation.filters": ({ document, dimensionControls, editionList }) =>
      Object.keys(document.identity.dimensions).length > 0 ? (
        <>
          {dimensionControls?.("navigation.filters")}
          {editionList?.()}
        </>
      ) : (
        <>
          {dimensionControls?.("navigation.filters", "version")}
          {dimensionControls?.("navigation.filters", "locale")}
          {["reader-host", "reading-preferences"].includes(document.identity.id) &&
            dimensionControls?.("navigation.filters", "runtime")}
        </>
      ),
  },
})
