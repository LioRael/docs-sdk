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

For example, write a guide in `content/pages/guide/start.md` and generate operations in the `api` scope. In the development version, the built-in header shows **Guides** and **API** when both appear in the current edition’s navigation. Select either section to open its first visible page. Guides keep the reading layout. API pages show modules, symbols and the article. The switcher disappears when only one section is available.

Choose the frame and the guide sidebar independently in `site.theme`. The defaults are `referenceStyle: "classic"` and `guideSidebar: "auto"`. Use `"islands"` for the default theme’s panel spacing and colors across both sections.

```ts
export default {
  site: {
    theme: {
      referenceScopes: ["api"],
      referenceStyle: "classic",
      guideSidebar: true,
    },
  },
}
```

With `"auto"`, the guide sidebar appears when the current edition has at least two visible guides. Set `true` to show it for one page or `false` to disable the automatic sidebar. It keeps nested folders, excludes API scopes and opens as a menu on small screens. Authored sidebar views and page-level overrides take precedence.

## Customize index entries [#customize-entries]

The index uses existing anchors. On a page titled `std.text`, the entry for `std.text.trim` displays as `trim` and still matches the full name. To add type hints, supply `referenceEntry` in `defineTheme` in `site/theme.tsx`. For example, `referenceEntry: ({ anchor }) => anchor === "trim" ? { detail: "fn" } : undefined` annotates just that anchor. Return `label` to change the displayed name.

## Group modules and add a version [#module-navigation]

In the development version, add a `reference` callback in `site/theme.tsx`. Replace the sample paths with routes from your site. On React, import `defineTheme` from `@docs-sdk-dev/react/theme`.

```ts twoslash
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({
  reference: () => ({
    brand: "Library",
    caption: "API",
    home: "/api/text/",
    version: "0.8.0",
    modules: [{ group: "Data", label: "std.text", href: "/api/text/", count: 2 }],
    links: [{ label: "Examples", href: "/examples/" }],
  }),
})
```

Open `/api/text/`. The header shows the version alongside the library name. The Data group shows the module and its count. On phones, choose a module from the picker. Omit `modules` to keep the site's navigation.

Use the callback's `document.route` to select page data. Set `kind` to `"module"` for a list of symbol headings, `"guide"` for examples or `"changes"` for a release comparison. A module uses the index title for the module name. Keep introductory text you need in the index description. Omit `kind` to keep the normal article. Supply `entries` with existing `anchor` values and labels to replace the automatic outline. Each entry can include `detail` and a change `tone` of `"added"` or `"removed"`. Use `keywords` to color identifiers in plain text code blocks.

Header search uses Site search by default. To search a separate symbol catalog, set `searchIndex: { url: "/symbols.json" }` and publish a JSON array of rows such as `[["std.text.trim", "fn", "/api/text/#trim", "Remove whitespace"]]`. Use same-origin links. Press `/` and type `trim`. If a match opens at the top of the page, check that the destination contains the `trim` anchor.
