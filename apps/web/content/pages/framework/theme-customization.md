---
dimensions: { locale: en }
description: "Arrange reading controls and package a theme for Solid and React Sites."
---

# Customize and share a theme

## Keep styles within the document

The built-in styles use CSS `@scope`. A Docs SDK surface owns its controls and prose; an embedded surface does not style siblings in the host application. Whole-document hosts can opt into the body background and other page-level styles with `data-docs-site-root` on `html`. Leave it off when embedding documentation in a larger application.

Live example output and its preview snapshots keep their own component styles by default. If an example showcases Docs SDK components, set `preview: { theme: "inherit" }` to use the current documentation theme for the live output and its initial frame. Wrap other app-owned content with `data-docs-style-isolate` to stop SDK selectors at that subtree. To isolate an example’s own styles from the surrounding page as well, set `preview.isolated: true` and give the example its own styles.

## Order reading controls [#order-reading-controls]

Set up `runtime`, `detail`, and `display` preference Dimensions in `docs.config.ts`. Give them finite choices and defaults. Paste this theme into `site/theme.tsx` in the Solid starter. Keep just the first call to show one control, or add the others in the order you want. The drawer adds a second runtime control that shares the same selection.

```tsx
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({
  slots: {
    "navigation.filters": ({ dimensionControls }) => (
      <>
        {dimensionControls?.("navigation.filters", "runtime")}
        {dimensionControls?.("navigation.filters", "detail")}
        {dimensionControls?.("navigation.filters", "display")}
      </>
    ),
    "navigation.drawer": ({ children, dimensionControls }) => (
      <>
        {children}
        {dimensionControls?.("drawer", "runtime")}
      </>
    ),
  },
})
```

Open the drawer at a narrow viewport. Use the keyboard to choose a runtime and close the popup. The focus returns to the current control. Resize to desktop and verify both placements show the same value. In a React Site starter, change the import to the React theme entry.

## Package a theme for both renderers [#package-a-theme]

In a separate package, add this `package.json` and the two Solid files below. For `react.mjs` and `react.d.mts`, import from `@docs-sdk-dev/react/theme` and use `ReactDocsTheme` in the declaration. For JSX-based themes, build the native modules to JavaScript with declarations and point each export at its corresponding build output. Run `npm pack`, install the resulting tarball in each Site starter, and build the two starters with their respective renderer. Use the regular npm publish workflow after checking both consumers.

```json title="package.json" docs-values
{
  "name": "@acme/reading-theme",
  "version": "0.1.0",
  "type": "module",
  "exports": {
    "./solid": { "types": "./solid.d.mts", "default": "./solid.mjs" },
    "./react": { "types": "./react.d.mts", "default": "./react.mjs" }
  },
  "files": ["solid.mjs", "solid.d.mts", "react.mjs", "react.d.mts"],
  "peerDependencies": {
    "@docs-sdk-dev/solid": "{{docsThemePeers#solid}}",
    "@docs-sdk-dev/react": "{{docsThemePeers#react}}"
  },
  "peerDependenciesMeta": {
    "@docs-sdk-dev/solid": { "optional": true },
    "@docs-sdk-dev/react": { "optional": true }
  }
}
```

```js title="solid.mjs"
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({ tokens: { colors: { accent: "#4758ae" } } })
```

```ts title="solid.d.mts"
import type { SolidDocsTheme } from "@docs-sdk-dev/solid/theme"

declare const theme: SolidDocsTheme
export default theme
```

To customize the installed Solid theme locally, use the following `site/theme.tsx`. The base theme supplies its other slots and tokens. The local theme owns its accent and the additional article link. The React version imports `@acme/reading-theme/react` and the React `defineTheme`.

```tsx title="site/theme.tsx"
import base from "@acme/reading-theme/solid"
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({
  extends: base,
  tokens: { colors: { accent: "#334cb3" } },
  slots: { "article.after": () => <a href="/support/">Support</a> },
})
```
