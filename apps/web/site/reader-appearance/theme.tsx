import { defineThemePlugin } from "@docs-sdk-dev/site/theme-plugins"

export default defineThemePlugin({
  theme: {
    slots: {
      "article.after": () => <span data-docs-plugin="reader-appearance" hidden />,
    },
  },
})
