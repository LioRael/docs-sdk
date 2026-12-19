import type { ReactNode } from "react"
import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
import { resolveTheme } from "@docs-sdk-dev/core/theme"
import "@docs-sdk-dev/next/styles.css"
import "@docs-sdk-dev/react/twoslash.css"
import "@docs-sdk-dev/react/page-actions.css"
import "@docs-sdk-dev/react/image-zoom.css"
import "@docs-sdk-dev/react/banner.css"
import "@docs-sdk-dev/react/ask-ai.css"
import { appearanceScript } from "@docs-sdk-dev/react/theme"
import { DocsDevRefresh } from "@docs-sdk-dev/next/server"
import { docs } from "../lib/docs"

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      data-docs-preset="default"
      data-docs-theme-scope=""
      data-docs-site-root=""
      data-docs-theme="light"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: appearanceScript }} />
        <style>{themeTokenStyles(resolveTheme())}</style>
      </head>
      <body>
        {children}
        <DocsDevRefresh docs={docs} />
      </body>
    </html>
  )
}
