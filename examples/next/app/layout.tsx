import type { ReactNode } from "react"
import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
import { resolveTheme } from "@docs-sdk-dev/core/theme"
import "@docs-sdk-dev/react/styles.css"
import "@docs-sdk-dev/react/twoslash.css"
import { appearanceScript } from "@docs-sdk-dev/react/theme"

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-docs-preset="default" data-docs-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: appearanceScript }} />
        <style>{themeTokenStyles(resolveTheme())}</style>
      </head>
      <body>{children}</body>
    </html>
  )
}
