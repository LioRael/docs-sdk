import { defineThemePlugin } from "@docs-sdk-dev/site/theme-plugins"
import { staticRegion } from "@docs-sdk-dev/solid/theme"
import { prepareSelectorStyle } from "./preferences.js"

export default defineThemePlugin({
  theme: {
    slots: {
      "document.head": staticRegion(() => (
        <script data-docs-plugin="reader-appearance" innerHTML={prepareSelectorStyle} />
      )),
    },
  },
})
