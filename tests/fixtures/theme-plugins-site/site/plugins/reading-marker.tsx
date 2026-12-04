import { defineThemePlugin } from "@docs-sdk-dev/site/theme-plugins"

export default defineThemePlugin({
  requires: ["page-actions"],
  theme: {
    ArticleHeader: ({ children, document }) => (
      <>
        {children}
        {document.identity.id === "start" && <span data-docs-plugin="reading-marker">Reading guide</span>}
      </>
    ),
  },
})
