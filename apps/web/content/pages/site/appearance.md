---
description: "Set the accent, add a stylesheet, or compose a native theme."
---

# Customize the reading experience

The default theme supplies a reading column, navigation, a page outline, search, and appearance controls. Start with a token when a site needs a brand color. The same setting applies to links and controls throughout the site.

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  site: { theme: { tokens: { colors: { accent: "#4758ae" } } } },
})
```

Check the resulting links, focus indicators and active controls in both light and dark appearances. Try the mobile menu with the keyboard as well as a pointer.

For a reusable set of tokens, export a preset with `defineTokens`. For structural changes, call `defineTheme` from the host’s Solid or React theme entry. The standalone Site uses Solid. A custom theme can supply renderers and replace a layout while retaining the same manifest, navigation data, search and Markdown output. Consult the [configuration declarations](/reference/api/site-config/) for the distinction between a preset and a complete theme.

If an application already owns the shell, use its [native adapter](/framework/hosts/). To offer an appearance control, import `ThemeSwitcher` from `@docs-sdk-dev/solid/appearance` or `@docs-sdk-dev/react/client`. The control follows the operating system until the reader chooses Light or Dark, and shares the Site's saved preference. Render `appearanceScript` from the adapter's `/theme` entry as an inline script in the document head before the stylesheets. It applies a saved choice before the first paint. If the host hydrates the root `html` element with React, set `suppressHydrationWarning` there because the script may update its theme attribute.

## Localize the chrome

Use `site.labels` to supply supported interface strings for a locale. These strings name controls such as search and navigation. Localized document titles belong to the document edition and localized navigation labels belong to its metadata. Test both the article and the labels around it under a translated route.

## Replace a region

Override a named region when the new design still uses the rest of the theme layout. Replace the layout when your host owns how article, navigation, outline and tools fit together. Preserve shareable links through the publication and keep the article available before interactive controls load. See [Build a documentation layout](/framework/custom-layout/) for scroll roots and article anchors.
