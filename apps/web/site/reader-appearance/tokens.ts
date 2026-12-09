import { resolveTheme } from "@docs-sdk-dev/core/theme"
import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"

// Change preset appearance tokens, not the document layout or its navigation breakpoints.
const uisdk = resolveTheme({ preset: "uisdk" })
const islands = resolveTheme()
const visual = (theme: typeof islands.light) => ({
  colors: theme.colors,
  typography: theme.typography,
  shape: theme.shape,
})
export const swatchCss = themeTokenStyles(
  {
    ...uisdk,
    light: { ...islands.light, ...visual(uisdk.light) },
    dark: { ...islands.dark, ...visual(uisdk.dark) },
  },
  'html[data-docs-reader-theme="uisdk"]',
)
