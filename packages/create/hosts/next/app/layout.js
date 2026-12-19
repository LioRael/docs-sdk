import { resolveTheme } from "@docs-sdk-dev/core/theme"
import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
import "@docs-sdk-dev/next/styles.css"
import { appearanceScript } from "@docs-sdk-dev/react/theme"
import { DocsDevRefresh } from "@docs-sdk-dev/next/server"
import { docs } from "../lib/docs.js"
import theme from "../site/theme.mjs"

export default function Layout({ children }) {
  return (
    <html
      lang="en"
      data-docs-preset="default"
      data-docs-theme-scope=""
      data-docs-site-root=""
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: appearanceScript }} />
        <style>{themeTokenStyles(resolveTheme({}, theme.tokens))}</style>
      </head>
      <body>
        {children}
        <DocsDevRefresh docs={docs} />
      </body>
    </html>
  )
}
