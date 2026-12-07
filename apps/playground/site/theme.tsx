import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({
  slots: {
    "navigation.filters": ({ document, dimensionControls, children }) =>
      Object.keys(document.identity.dimensions).length > 0 ? (
        children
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
