import { resolveTheme } from "@docs-sdk-dev/core/theme"
import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
import "@docs-sdk-dev/react/styles.css"

export default function Layout({ children }) {
  return (
    <html lang="en" data-docs-preset="default">
      <head>
        <style>{themeTokenStyles(resolveTheme())}</style>
      </head>
      <body>{children}</body>
    </html>
  )
}
