---
dimensions: { locale: en }
description: "Compose article, navigation and reading regions while keeping routes and sessions in your application."
---

# Build a documentation layout

Resolve a document on the server, then compose its title, content and navigation around the layout your application already uses. Start with [the host setup](/framework/hosts/). Keep a normal anchor for every document destination so a direct request, browser back and a pre-hydration click all work.

## Attach an outline

Use the resolved outline for the active document. Nest groups only when the outline view defines them. Render links from the outline's published anchor values. To track the outline in a nested scrolling pane in React or Next.js, enable `trackOutline` on the server `Document.Root` and add `data-docs-scroll-root` to the pane that scrolls. Place the outline built from the resolved anchors inside the same document root.

```tsx
import type { Document as CompiledDocument } from "@docs-sdk-dev/core"
import { Document } from "@docs-sdk-dev/react/server"

export function ReadingPane({ document }: { document: CompiledDocument }) {
  return (
    <Document.Root trackOutline>
      <div data-docs-scroll-root style={{ maxHeight: "70vh", overflowY: "auto" }}>
        <Document.Title document={document} />
        <Document.Content document={document} />
      </div>
    </Document.Root>
  )
}
```

For a Solid document hosted in your application, pass the scrolling element to `Document.Root` through its `scrollRoot` prop.

Test the same heading link three ways: from the outline, from a new tab and from a link copied before hydration. A heading hidden in the outline can still have a valid anchor in the article.

## Add search and reading controls

Give Search a backend that returns the same authorized publication as the page. Use the [search parts](/framework/hosts/#share-a-theme-across-hosts) for the input and result list. Scope an asynchronous result to the query and selected edition that produced it. Keep a status available for loading, empty results and errors. A route change should leave the visitor in the new article rather than return focus to an input that was removed.

Place [reading preferences and feedback](/framework/reading/) close to their article. The host owns feedback delivery. Keep access checks on the submission endpoint and send the article identity and resolved edition so the feedback can be interpreted after the next publication.

## Apply a native theme

Use the shared tokens for typography, surfaces and state colors, and the framework's `defineTheme` for named regions and custom renderers. A Next server layout can apply generated token CSS before client controls hydrate. Put the smallest interactive part that needs browser state in a client component. Test its first render at a direct fragment URL in the two color schemes.

In a Site starter, create `site/theme.tsx` and import `defineTheme` from the selected renderer's theme entry. In a standalone React or Next.js starter, edit `site/theme.mjs`. These starters use the same theme for the document and the initial token stylesheet. Set `tokens: { colors: { accent: "#4758ae" } }` in that file to change the accent while keeping the default reading layout.

## Arrange the complete layout

Replace `Layout` when you need to place the major reading regions yourself. This Site example retains search, navigation, the article and its outline. Save it as `site/theme.tsx` and run `npm run dev` in the starter.

```tsx
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({
  Layout: ({ regions }) => (
    <>
      {regions.header()}
      {regions.search()}
      <div class="layout" data-docs-layout="">
        {regions.navigation()}
        {regions.article()}
        {regions.outline()}
      </div>
      {regions.footer()}
    </>
  ),
})
```

For a React Site, use `@docs-sdk-dev/react/theme` and `className`. The published article and its controls remain available through `regions`. The custom layout determines where they appear, including the wrapper that holds the reading columns.

## Customize individual theme slots

Keep the default layout and change a specific slot with `defineTheme`. An omitted slot inherits the previous implementation. A component can replace the slot or render `children` to wrap its default content. Set a slot to `null` to remove its content.

```tsx
import { defineTheme, staticRegion } from "@docs-sdk-dev/solid/theme"

export default defineTheme({
  slots: {
    "brand.after": staticRegion(() => <a href="/status/">Service status</a>),
    "header.end": staticRegion(({ children }) => <div class="header-controls">{children}</div>),
    "article.before": ({ document }) => <p>Guide {document.identity.id}</p>,
    "outline.actions": null,
  },
})
```

For React, import the same APIs from `@docs-sdk-dev/react/theme`. Brand, header and navigation slots belong to the persistent Site shell. Use `staticRegion` for shell components whose markup stays the same between documents. Article and outline slots follow the selected document. The default Site can update page-local styles and tokens during soft navigation. Switching to a different shell or a custom layout can require a full page load.

The Site puts active edition, preference and language controls in `navigation.filters`. Set the slot to `null` to hide the automatic controls. Place a specific dimension with `dimensionControls?.("header", "framework")`. A token preset controls appearance. Select `site.theme.skin: "fumadocs"` to opt into the Fumadocs skin with the Solid renderer.

In the default Site theme, use `navigation.drawer` for links and controls inside the mobile navigation menu. For example, `"navigation.drawer": ({ dimensionControls }) => dimensionControls?.("drawer", "framework")` adds the framework control there. A copy in another region uses the same reading selection.

Framework hosts can apply these same slot semantics when they assemble their own regions. Import `DocsRegion` from the selected framework’s theme entry and pass the slot component as `override`, along with the current region props and fallback children.

`DocsPage`, `DocsPanel`, `DocsEmbed` and `DocsDialog` apply a theme's `renderers` and the document's `rendererProfile` to published HTML. Pass `theme` directly to `Document.Content` when assembling a custom surface and set `format="auto"` to read its compiled output. Use `renderDefault()` inside a wrapper to keep the original element and its anchor. Use `renderIslandFallback()` to customize an island's static preview and keep its client mount and authored children. Older publications without render plans still display their published HTML.

Set `site.theme.cssMode: "extend"` to add `site/style.css` after the default skin. With `"replace-skin"`, that file supplies the skin and can use the generated global and scoped CSS tokens. Use `"replace"` when your stylesheet also supplies all tokens. Both replacement modes require `site/style.css`.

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

In a separate package, add this `package.json`. Write `solid.mjs` with the Solid example below. For `react.mjs`, change the import to `@docs-sdk-dev/react/theme`. For JSX-based themes, build the native modules to JavaScript and point each export at its corresponding build output. Run `npm pack`, install the resulting tarball in each Site starter, and build the two starters with their respective renderer. Use the regular npm publish workflow after checking both consumers.

```json
{
  "name": "@acme/reading-theme",
  "version": "0.1.0",
  "type": "module",
  "exports": {
    "./solid": "./solid.mjs",
    "./react": "./react.mjs"
  },
  "files": ["solid.mjs", "react.mjs"],
  "peerDependencies": {
    "@docs-sdk-dev/solid": "^0.4.0",
    "@docs-sdk-dev/react": "^0.4.0"
  },
  "peerDependenciesMeta": {
    "@docs-sdk-dev/solid": { "optional": true },
    "@docs-sdk-dev/react": { "optional": true }
  }
}
```

```js
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({ tokens: { colors: { accent: "#4758ae" } } })
```

To customize the installed Solid theme locally, use the following `site/theme.tsx`. The base theme supplies its other slots and tokens. The local theme owns its accent and the additional article link. The React version imports `@acme/reading-theme/react` and the React `defineTheme`.

```tsx
import base from "@acme/reading-theme/solid"
import { defineTheme } from "@docs-sdk-dev/solid/theme"

export default defineTheme({
  extends: base,
  tokens: { colors: { accent: "#334cb3" } },
  slots: { "article.after": () => <a href="/support/">Support</a> },
})
```

## Scope a Site theme [#scope-a-site-theme]

Set `presentation: { theme: "product", toc: false }` on a `nav.group` to apply the named theme and hide the visible table of contents for its documents. When a document appears in several sidebar groups, the first placement supplies its inherited presentation for every entry to that route. A document can override the inherited sidebar or table of contents in its own `presentation`. Its semantic outline remains available to readers and tools.

Set a region such as `Header` or `Outline` to `null` to hide it in that scope. Set a region to a component and render its children to wrap the inherited region.

Export the active framework’s `defineTheme` from `content/pages/guide/_theme.tsx` to customize that folder. The Site applies the global theme, each ancestor folder theme from outermost to innermost, a selected named theme, and the same-name document theme in that order. For example, `guide/setup.theme.tsx` can replace the outline actions or the entire `Layout` for `guide/setup.md`. A theme can supply layouts, slots, content renderers, tokens and CSS.

Set `defaults: { theme: "product" }` in `_meta.json` or `_meta.ts`, or set `theme: product` in document frontmatter. The Site searches up the folder tree for the nearest `product.theme.tsx`. The document's explicit choice takes precedence over its same-name theme file. Set `theme: null` on a document to keep the global and directory themes and skip its named and same-name layers. For projects that use both renderers, use `_theme.solid.tsx` and `_theme.react.tsx`, or `product.theme.solid.tsx` and `product.theme.react.tsx`. The renderer-specific file takes precedence over the unsuffixed file, which can hold shared configuration such as tokens. Use folder metadata to configure navigation groups, and native components in the theme to customize individual reading regions. A layout or slot can place a particular dimension control with `dimensionControls?.("sidebar", "packageManager")`. Call `dimensionControls?.("navigation.filters")` to render the active choices together.

Keep a document companion beside its owning source file. When two document files share a stem, give them distinct stems. Site reports unreferenced theme companions under `content/pages`.

## Page actions

Use the `article.actions` slot to put actions below the title independently of the outline. For example, a page can set `presentation: { toc: false }` and keep the actions in the article.

Import `PageActions` from `@docs-sdk-dev/solid/page-actions` or `@docs-sdk-dev/react/page-actions` to place the actions inside a custom navigation, article or footer region. Pass the region's `document`, `locale`, `labels` and `visibility`, along with an `options` object. Both Frameworks accept `markdown` and `edit` callbacks and the `markdown`, `edit` and `back-to-top` targets.
