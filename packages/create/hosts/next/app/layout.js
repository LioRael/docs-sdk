import { resolveTheme } from "@docs-sdk-dev/core/theme"
import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
import "@docs-sdk-dev/react/styles.css"
import { appearanceScript } from "@docs-sdk-dev/react/theme"

export default function Layout({ children }) {
  return (
    <html lang="en" data-docs-preset="default" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: appearanceScript }} />
        <style>{themeTokenStyles(resolveTheme())}</style>
      </head>
      <body>{children}</body>
    </html>
  )
}
