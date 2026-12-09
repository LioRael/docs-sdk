import { Slot } from "one"
import "@docs-sdk-dev/react/styles.css"
import { resolveTheme } from "@docs-sdk-dev/core/theme"
import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
import { appearanceScript } from "@docs-sdk-dev/react/theme"
import theme from "../site/theme"

const tokens = themeTokenStyles(resolveTheme({}, theme.tokens))

export default function Layout() {
  return (
    <html lang="en" data-docs-preset="default" data-docs-theme-scope="" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <script dangerouslySetInnerHTML={{ __html: appearanceScript }} />
        <style>{tokens}</style>
      </head>
      <body>
        <Slot />
      </body>
    </html>
  )
}
