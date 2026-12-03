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

## Add page actions

The default theme has no page actions. To let readers copy a page's Markdown or open it in an assistant, compose `pageActionsTheme` into the project theme in `site/theme.tsx` and import its stylesheet:

```tsx
import { defineTheme } from "@docs-sdk-dev/solid/theme"
import { pageActionsTheme } from "@docs-sdk-dev/solid/page-actions"
import "@docs-sdk-dev/solid/page-actions.css"

export default defineTheme({ extends: pageActionsTheme({ url: "https://docs.example.org" }) })
```

Each page then shows **Copy page**, **Open in ChatGPT** and **Open in Claude** under its title. Copy page copies the published Markdown and needs JavaScript, so it stays hidden without it. The assistant links ask the assistant to read that Markdown from `url`, the same address as `site.url`. Without `url`, pages offer Copy page only. Choose actions and their order with `targets`, such as `["copy", "claude"]`. Rename actions per language with `labels`, and change the assistant's opening request with `prompt`. Pages with access rules show no actions, so their address never reaches an assistant. Page actions keep soft navigation. React and Next hosts can build the same actions with `pageActions` and `copyPageMarkdown` from `@docs-sdk-dev/web/page-actions`.

## Add a banner

The default theme has no announcement banner. Compose `bannerTheme` to show one above the header on every page:

```tsx
import { defineTheme } from "@docs-sdk-dev/solid/theme"
import { bannerTheme } from "@docs-sdk-dev/solid/banner"
import "@docs-sdk-dev/solid/banner.css"

export default defineTheme({
  extends: bannerTheme({
    id: "v2-launch",
    message: { en: "Version 2 is out.", fr: "La version 2 est disponible." },
    link: { href: "/guide/upgrade/", text: { en: "Upgrade", fr: "Mettre à jour" } },
  }),
})
```

Readers can dismiss the banner, and it stays hidden on their device until its `id` changes, so give each new announcement a new ID. Set `dismissible: false` for one that must stay, and `tone: "warning"` for an urgent one. The message and link text take one text, or one per language. Readers without JavaScript see the banner without its dismiss button. The banner keeps soft navigation.

## Let readers enlarge images

Compose `imageZoomTheme` to let readers open content images enlarged in a dialog:

```tsx
import { defineTheme } from "@docs-sdk-dev/solid/theme"
import { imageZoomTheme } from "@docs-sdk-dev/solid/image-zoom"
import "@docs-sdk-dev/solid/image-zoom.css"

export default defineTheme({ extends: imageZoomTheme() })
```

Readers open an image with a click, Enter or Space, and close it with Escape, a click or the close button. Focus then returns to the image. Its alternative text names the control and the dialog, so write alternative text for every image. An image inside a link keeps its link instead. Without JavaScript, images stay as they are.

## Show verified examples

When `docs verify-examples` has recorded checks for your examples, `verifiedExamplesTheme` shows a badge after each example that passed. The badge names the checks and the exact software versions they ran with:

```tsx
import { defineTheme } from "@docs-sdk-dev/solid/theme"
import { verifiedExamplesTheme } from "@docs-sdk-dev/solid/verified-examples"
import "@docs-sdk-dev/solid/verified-examples.css"

export default defineTheme({ extends: verifiedExamplesTheme() })
```

An example with several variants, such as one per framework, passes only when every variant does. By default readers see only passed examples. Set `show: ["passed", "failed", "stale"]` to also flag failed checks and checks made before the example or its environment changed. Readers then never take an outdated check for a current one. The badge reads the recorded facts, so it disappears when a change makes the record stale.

See the [verified examples API](/reference/api/solid-verified-examples/) for the plugin options and the helper that resolves a badge outcome from recorded checks.

## Combine plugins

Compose several plugins with `composeThemes`. When two plugins extend the same region, the later one wraps the earlier one, and their renderers merge:

```tsx
import { composeThemes } from "@docs-sdk-dev/solid/theme"
import { bannerTheme } from "@docs-sdk-dev/solid/banner"
import { pageActionsTheme } from "@docs-sdk-dev/solid/page-actions"
import "@docs-sdk-dev/solid/banner.css"
import "@docs-sdk-dev/solid/page-actions.css"

export default composeThemes(
  bannerTheme({ id: "v2-launch", message: "Version 2 is out." }),
  pageActionsTheme({ url: "https://docs.example.org" }),
)
```

A plugin region marked with `staticRegion` adds the same markup on every page and keeps soft navigation. Other overrides of the header, sidebar, outline, footer or pagination load each page in full.
