import { documentEntityId } from "@docs-sdk-dev/core"
import { defineThemePlugin } from "@docs-sdk-dev/site/theme-plugins"

export default defineThemePlugin({
  theme: {
    ArticleHeader: ({ children, document }) => (
      <>
        {children}
        <span
          hidden
          data-docs-plugin="document-events"
          data-document={documentEntityId(document.identity)}
          data-context={JSON.stringify(document.identity.dimensions)}
        />
      </>
    ),
  },
})
