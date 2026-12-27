---
dimensions: { locale: en }
description: "Filter a page’s outline by name and jump to a function, type or endpoint."
---

# Browse APIs with the Reference theme

If readers look up functions within a module, enable the Reference theme in `docs.config.ts` for a Solid or React Site.

```ts twoslash
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  site: { theme: { preset: "reference" } },
})
```

Open a page with several headings. Documents appear on the left, the current page’s headings in the middle and the full article on the right. Type part of a name and press Enter to jump to the first match, or use the arrow keys to choose a match before pressing Enter. The index follows the article as you scroll. On narrow screens, expand either navigation list above the article. Header search still finds other pages.

## Keep the guide layout [#limit-the-theme]

To keep the existing layout for guides, replace the `theme` value above with `{ referenceScopes: ["api"] }`. This selects the `api` scope and descendants such as `api/client`. Use document scopes without URL prefixes. Custom layouts take precedence. If the index is missing, check that the page enables the table of contents and has visible outline entries.

## Customize index entries [#customize-entries]

The index uses existing anchors. On a page titled `std.text`, the entry for `std.text.trim` displays as `trim` and still matches the full name. To add type hints, supply `referenceEntry` in `defineTheme` in `site/theme.tsx`. For example, `referenceEntry: ({ anchor }) => anchor === "trim" ? { detail: "fn" } : undefined` annotates just that anchor. Return `label` to change the displayed name.
