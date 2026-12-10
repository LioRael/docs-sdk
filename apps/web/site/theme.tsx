import { twoslashTheme } from "@docs-sdk-dev/solid/twoslash"
import "@docs-sdk-dev/solid/twoslash.css"
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({
  extends: twoslashTheme(),
  ArticleHeader: ({ document, children }) => (
    <>
      {children}
      {document.identity.scope.startsWith("framework/components/") && (
        <style>{`
          #main:has(> section:first-of-type > .prose > #interactive-preview[data-docs-example-frame]:first-child)
            > :is(.article-lead, .intro) { display: none; }
        `}</style>
      )}
    </>
  ),
})
