---
description: "Set the accent, add a stylesheet, or own the layout in a Solid host."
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

For a reusable set of tokens, export a preset with `defineTokens`. For structural changes, compose a Solid theme with `defineTheme`. A custom theme can supply renderers and replace a layout while retaining the same manifest, navigation data, search and Markdown output. Consult the [configuration declarations](/reference/api/site-config/) for the distinction between a preset and a complete theme.

If the application already owns the shell and routing, embed the [Solid runtime](/framework/rendering/) there. A CSS override alone doesn't require a host application.
