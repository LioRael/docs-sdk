---
dimensions: { locale: en }
description: "Redraw the Islands layout as ink on cotton paper, with hand-drawn icons."
---

# Draw the site by hand

`sketchTheme` redraws the Islands layout as ink on paper: cotton paper in light mode and warm charcoal in dark mode. Headings use the bundled Caveat font, and panels, code blocks and tables get uneven ink outlines. Section headings, inline code and the current page get a highlighter mark. Compose it in `site/theme.tsx` and import its stylesheet:

```tsx title="site/theme.tsx"
import { defineTheme } from "@docs-sdk-dev/solid/theme"
import { sketchTheme } from "@docs-sdk-dev/solid/sketch"
import "@docs-sdk-dev/solid/sketch.css"

export default defineTheme({ extends: sketchTheme() })
```

The theme brings its own color and font tokens, exported as `sketchTokens`. Content components, menus, the search dialog, the outline, the [Islands homepage layouts](/site/authoring/#customize-the-islands-homepage) and the Markdown `layout: home` hero use the same look. Body text keeps the default font, and Chinese headings use a Kaiti font from the system because Caveat covers Latin only.

Navigation entries whose `icon` names one of the theme's hand-drawn icons show that drawing: `arrow`, `book`, `bulb`, `check`, `chevron`, `close`, `code`, `copy`, `cube`, `danger`, `external`, `folder`, `gear`, `github`, `home`, `important`, `link`, `monitor`, `moon`, `note`, `pen`, `rocket`, `search`, `sparkle`, `star`, `sun`, `tip` and `warning`. Other names show no icon. Pass `icons`, a map from name to a function that returns a 24-unit SVG painted with `currentColor`, to add names or replace a drawing.

`SketchIcon` renders one of the built-in drawings in your own components, for example `<SketchIcon name="rocket" />`.

To draw a React or Next site by hand, compose `sketchTheme()` from `@docs-sdk-dev/react/sketch` and import `@docs-sdk-dev/react/sketch.css` in the root layout. `DocsPage` applies the theme's paper colors.
