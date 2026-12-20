---
dimensions: { locale: en }
description: "Set the accent, add a stylesheet, or compose a native theme."
---

# Customize the reading experience

Islands defaults to `slate`. The official site uses `palette: "green"`. Other palettes are `blue`, `indigo`, `violet`, `amber`, `rose` and `teal`. Set a six-digit `accent` for links and controls and `neutral` for surfaces. Override either derived accent with `tokens.colors.accent`, for example `{ light: "#354590", dark: "#b9c7ff" }`. Warning, danger and success colors stay independent.

```ts twoslash
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  site: {
    theme: {
      accent: "#4758ae",
      neutral: "#64748b",
      density: "compact",
      tokens: {
        typography: { bodySize: "16px" },
        layout: { contentWidth: "680px", sidebarWidth: "300px", columnGap: "8px" },
        shape: { panelRadius: "12px" },
        motion: { duration: "120ms" },
      },
    },
  },
})
```

## Preview and export a theme

Run `docs dev --workbench`. Choosing a palette in **Theme** clears the custom accent. Check links and focus in light and dark modes. Try header and section layouts in **Config**.

**Defaults** clears editor settings. **Reset** restores the saved file. **Save** updates it. **Export** downloads literal settings and tokens as `docs.config.ts` for a fresh Site. Keep custom navigation views, modules and computed values in the original project.

For a reusable set of tokens, export a preset with `defineTokens`. For structural changes, call `defineTheme` from the host’s Solid or React theme entry. The Site defaults to Solid 2. Set `site.renderer` to `"react"` to use the React theme entry in 0.5.0 or later. A custom theme can supply renderers and replace a layout while retaining the same manifest, navigation data, search and Markdown output. Consult the [configuration declarations](/reference/api/site-config/) for the distinction between a preset and a complete theme.

If an application already owns the shell, use its [native adapter](/framework/hosts/). To offer an appearance control, import `ThemeSwitcher` from `@docs-sdk-dev/solid/appearance` or `@docs-sdk-dev/react/client`. The control follows the operating system until the reader chooses Light or Dark, and shares the Site's saved preference. Render `appearanceScript` from the adapter's `/theme` entry as an inline script in the document head before the stylesheets. It applies a saved choice before the first paint. If the host hydrates the root `html` element with React, set `suppressHydrationWarning` there because the script may update its theme attribute.

In React and Next.js, `DocsPage` writes the `tokens` of the theme passed to it, so changing the theme changes the page colors without a layout edit. Pass host settings as `themeConfig` to keep them above the theme's tokens.

## Configure document motion [#configure-document-motion]

Islands enables sliding hover by default. Switching dimensions animates changed content in place, and Package Install animates changed command tokens. Site honors reduced motion.

```yaml
presentation:
  motion:
    on: [context]
    sections: [install]
    content: [code, prose]
```

Use `context` to narrow the default effect. Opt into `template-navigation` for pages sharing a template or `preview-update` for dev edits. A page overrides its template and Site policy. Use `site.motion: false` to disable default feedback site-wide, or `presentation.motion: false` for one article. Keep stable section IDs when animating inserted content.

## Configure the Islands layout

Islands is the default for Solid Site projects. Its layout uses `site.theme.chrome`. Set `header` to `"sidebar"`, `"top"`, or `"hidden"` on desktop. The full-width header keeps the section selector horizontal. With the sidebar header, set `sections` to `"horizontal"` or `"vertical"`.

Use `footer` for desktop and `mobileFooter` for phones. Both accept `"fixed"`, `"scroll"`, and `"hidden"` (the Islands default). In scroll mode, the footer comes into view when the reader continues scrolling past the end of the article. Set `footerAgentResources: "on"` to add a disclosure for `llms.txt` and `manifest.json` to an enabled Islands footer.

Use `headingAnchors: "off"` to hide section permalinks or `openAsMarkdown: "off"` to hide the outline action. `scrollToTop` accepts `"auto"` (after scrolling), `"on"`, or `"off"`.

Use `titleNavigation: "off"` or `bottomNavigation: "off"` to hide either set of previous and next links independently. Set `selectorStyle: "group"` to join stacked dimension selectors in the sidebar and mobile menu. The default is `"separate"`.

Islands defaults to `appearance: "auto"`. On each screen size, a fixed footer holds the control. With a hidden or scrolling footer, the control sits at the bottom of the desktop outline rail, at the end of the article when the rail is absent, and in the navigation menu on mobile. Set `appearance` to `"outline"`, `"footer"`, `"header"`, `"sidebar"`, or `"hidden"` to override this behavior. To put the control in a scrolling footer, choose `"footer"` explicitly.

Set `search: "off"` in `chrome` to turn off Site search. Use `searchFilterPlacement` to place the built-in filters at the logical `"start"` or `"end"` of the filter bar. Product, section and tag filters start on the leading side by default, and language sits at the trailing end. For example, `searchFilterPlacement: { locale: "start" }` puts language on the leading side, using the site’s language dimension ID when it differs from `locale`.

On mobile, the page outline is a separate island by default. Set `mobileOutline: "header"` to move its control into the header after the reader scrolls.

In local development, start with `docs dev --workbench` to open DevTools from the corner of the page. Try layout and theme changes in place. **Save** writes the configuration to disk. Set `site.theme.preset` to `"uisdk"` to use the UI SDK preset.

## Localize the chrome

The default theme includes English, French and Simplified Chinese. Declare the site languages and write the matching document editions. Search, navigation, and accessible control names use the active page language.

```json title="site/labels/zh-CN.json"
{ "searchDocs": "搜索使用手册" }
```

The build discovers `site/labels/<locale>.json` when it exists. An activated Extension can supply a language pack with `themeLabels: [{ locale: "de", labels: { searchDocs: "Dokumentation durchsuchen" } }]`. For each locale, the file overrides the Extension and programmatic `site.labels` overrides the file. A repeated key from two Extensions produces a conflict with both origins. Keys for `fr-CA` take precedence over keys for `fr`. Missing keys use the built-in language, with English as the final fallback.

Every override must use a supported key, nonempty text and the placeholders the label expects. Use `resolveThemeLabels` from [the Web labels API](/reference/api/web-labels/) to inspect the winning source for individual keys. Localize document titles in the document edition and navigation titles in folder metadata.

## Replace a region

Override a named region when the new design still uses the rest of the theme layout. Replace the layout when your host owns how article, navigation, outline and tools fit together. Preserve shareable links through the publication and keep the article available before interactive controls load. See [Build a documentation layout](/framework/custom-layout/) for scroll roots and article anchors.

To customize an installed theme, import it in `site/theme.tsx` and pass it as `extends` to `defineTheme` from your renderer's theme entry. To use a package theme directly, set `site.theme.module` in `docs.config.ts`. Choose one of these entries per project.

## Scope a theme to a folder or document

See [scoped Site layouts](/framework/custom-layout/#scope-a-site-theme) for folder defaults, named themes, and per-document overrides.

## Enable a Site plugin

This convention is available since 0.4.0. Check the [compatibility reference](/reference/compatibility/) for your installed release.

Run `docs add image-zoom` to review the activation file. Apply the returned review with `docs add image-zoom --apply <review>`, then run your usual build. The Site catalog also offers `page-actions`, `twoslash` and `ask-ai`. Review the Ask AI endpoint before enabling that plugin.

You can write the activation file yourself. This example enables Page Actions with its stylesheet and browser behavior.

```ts title="content/extensions/page-actions.extension.ts"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
export default defineExtension({
  id: "project/page-actions",
  version: "1.0.0",
  siteThemes: [
    {
      id: "page-actions",
      server: "@docs-sdk-dev/site/plugins/page-actions",
      package: true,
      export: "pageActions",
      factory: {
        options: { url: "https://docs.example.com", targets: ["copy", "chatgpt", "claude"] },
      },
    },
  ],
})
```

Site reads active Extension contributions from the project resource declaration. Remove the activation file to disable the layer. The base comes from `site/theme.tsx` or a theme package. Dependencies declared by `defineThemePlugin` are applied before their dependents. Use `client` to name an optional project-relative module that exports `mountTheme(root, signal)` and use ordinary imports for styles. The client module loads when the rendered page contains `data-docs-plugin="<id>"`. Use the signal to release listeners when the reader navigates. Framework hosts can compose the same regions through their own theme entry points.

## Add page actions

The default theme has no page actions. To let readers copy a page's Markdown or open it in an assistant, compose `pageActionsTheme` into the project theme in `site/theme.tsx` and import its stylesheet:

```tsx
import { defineTheme } from "@docs-sdk-dev/solid/theme"
import { pageActionsTheme } from "@docs-sdk-dev/solid/page-actions"
import "@docs-sdk-dev/solid/page-actions.css"

export default defineTheme({ extends: pageActionsTheme({ url: "https://docs.example.org" }) })
```

Each page then shows **Copy page**, **Open in ChatGPT** and **Open in Claude** under its title. Set `placement: "outline"` to put them alongside the existing actions below the table of contents in the default Site theme’s desktop sidebar. Copy page copies the published Markdown and needs JavaScript, so it stays hidden without it. The assistant links ask the assistant to read that Markdown from `url`, the same address as `site.url`. Without `url`, pages offer Copy page only. Choose actions and their order with `targets`, such as `["copy", "claude"]`. Rename actions per language with `labels`, and change the assistant's opening request with `prompt`. Pages with access rules show no actions, so their address never reaches an assistant. Page actions keep soft navigation. React and Next hosts use [the React plugin](#use-the-plugins-in-react-and-next).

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

## Answer questions with AI

`askAiTheme` adds an Ask AI button to the corner of every page. It opens a dialog where readers ask a question about your documentation. Give it the endpoint that answers:

```tsx
import { defineTheme } from "@docs-sdk-dev/solid/theme"
import { askAiTheme } from "@docs-sdk-dev/solid/ask-ai"
import "@docs-sdk-dev/solid/ask-ai.css"

export default defineTheme({ extends: askAiTheme({ endpoint: "/api/ask" }) })
```

Docs SDK doesn't pick a model or hold an API key. Serve the endpoint with `createAskHandler` from `@docs-sdk-dev/reader/ask`. It takes an opened publication and a function that writes the answer. For each question, it finds the best-matching sections with the publication's search index and passes their Markdown to your function. It then returns the answer with links to those sections. This handler answers with Claude through the Anthropic SDK:

```ts title="ask.ts"
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import Anthropic from "@anthropic-ai/sdk"
import { openDocs } from "@docs-sdk-dev/reader"
import { createAskHandler } from "@docs-sdk-dev/reader/ask"

export async function openAskHandler(directory: string, inventoryRevision: string) {
  const docs = await openDocs({
    revision: inventoryRevision,
    host: {
      readBytes: (path) => readFile(join(directory, path)),
      sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
    },
  })
  const client = new Anthropic()
  return createAskHandler({
    docs,
    async answer({ question, sources, signal }) {
      const pages = sources
        .map(
          (source) =>
            `<page title="${source.title}" route="${source.route}">\n${source.markdown}\n</page>`,
        )
        .join("\n\n")
      const response = await client.beta.messages.create(
        {
          model: "claude-opus-5-5",
          max_tokens: 16000,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          system:
            "Answer questions about this product's documentation in plain text. Use only the pages provided. " +
            "When they don't answer the question, say so.",
          messages: [{ role: "user", content: `${pages}\n\nQuestion: ${question}` }],
        },
        { signal },
      )
      if (response.stop_reason === "refusal") return "I can't answer that question."
      return response.content
        .flatMap((block) => (block.type === "text" ? [block.text] : []))
        .join("")
    },
  })
}
```

The handler accepts `POST` requests and works in any server that uses the standard `Request` and `Response` objects, such as a Next.js route handler or Hono. It cites sections without their text. It reads only the publication's public sections, so content behind access rules never reaches the model. A dialog question carries the page's reading context, such as its language, and search uses it to choose sections. `limit` sets how many sections the handler passes (5 by default), and `maxQuestionLength` caps the question (500 characters by default). Answers appear as plain text, never as HTML. Readers without JavaScript don't see the button.

See the [Ask AI plugin API](/reference/api/solid-ask-ai/) and the [Ask handler API](/reference/api/reader-ask/) for every option.

## Show types in code blocks

TwoSlash is a code-annotation Extension. It does not replace your theme or require a stylesheet import in `site/theme.tsx`. Run `docs add twoslash` to review the activation, then `docs add twoslash --apply <review>` to create `content/extensions/twoslash.extension.ts`. Install `@docs-sdk-dev/typescript` in the project. If you are moving from `twoslashTheme()`, remove the old theme composition and stylesheet import after activating the Extension.

Add `twoslash` to the fence of each TypeScript or JavaScript block that should show types:

````md
```ts twoslash
import { defineConfig } from "@docs-sdk-dev/site/config"

const config = defineConfig({ site: { title: "Acme" } })
//    ^?
```
````

This site uses the Extension, so the same block shows its types here. Point at `defineConfig` or `site`:

```ts twoslash
import { defineConfig } from "@docs-sdk-dev/site/config"

const config = defineConfig({ site: { title: "Acme" } })
//    ^?
```

[Twoslash](https://twoslash.netlify.app/) checks each marked block at build time, so pages ship no compiler. A `// ^?` comment shows the type of the identifier its caret points at, under that line. A `// ---cut---` line hides the setup code above it, and `// @errors: 2322` shows an error the example means to make. A block with an error it does not declare fails the build with `DOCS_TWOSLASH`, so these examples always type-check. Blocks import packages from the project's `node_modules`, and see Node's types when `@types/node` is installed. Set `root` when the build runs from another folder, and `compilerOptions` for options every block shares. The published Markdown keeps each block as written, and copying copies the code readers see, without the types.

Keyboard readers reach the types too. Tab moves to the first typed identifier in a block, the arrow keys, Home and End move between identifiers, and the focused identifier shows its type until Escape hides it. Blocks keep their line numbers when the site shows them, and the lines under a code line that show a type or error leave the gutter empty.

React and Next hosts read the types from their publication, so they need no theme plugin. Pass the annotator to `buildPublication` and `buildNext`. Next then shows the types without running TypeScript on the server, and `devNext` takes the same options:

```ts
import { buildNext, buildPublication } from "@docs-sdk-dev/next/build"
import { createTwoslashAnnotator } from "@docs-sdk-dev/typescript/twoslash"

const output = ".docs-sdk/next-publication.json"
const options = { annotateCode: createTwoslashAnnotator() }
await buildPublication(process.cwd(), output, options)
await buildNext(process.argv.slice(2), ".next", output, options)
```

Import `@docs-sdk-dev/react/twoslash.css` in the root layout to style the types and the tooltip.

See the [TwoSlash Extension options](/reference/api/site-plugin-twoslash/) for every option.

## Draw the site by hand [#draw-the-site-by-hand]

`sketchTheme` redraws the Islands layout as ink on paper: cotton paper in light mode and warm charcoal in dark mode. Headings use the bundled Caveat font, and panels, code blocks and tables get uneven ink outlines. Section headings, inline code and the current page get a highlighter mark. Compose it in `site/theme.tsx` and import its stylesheet:

```tsx title="site/theme.tsx"
import { defineTheme } from "@docs-sdk-dev/solid/theme"
import { sketchTheme } from "@docs-sdk-dev/solid/sketch"
import "@docs-sdk-dev/solid/sketch.css"

export default defineTheme({ extends: sketchTheme() })
```

The theme brings its own color and font tokens, exported as `sketchTokens`. Content components, menus, the search dialog, the outline, the [Islands homepage layouts](/site/authoring/#customize-the-islands-homepage) and the Markdown `layout: home` hero use the same look. Body text keeps the default font, and Chinese headings use a Kaiti font from the system because Caveat covers Latin only.

Navigation entries whose `icon` names one of the theme's hand-drawn icons show that drawing: `arrow`, `book`, `bulb`, `check`, `chevron`, `close`, `code`, `copy`, `cube`, `danger`, `external`, `folder`, `gear`, `github`, `home`, `important`, `link`, `monitor`, `moon`, `note`, `pen`, `rocket`, `search`, `sparkle`, `star`, `sun`, `tip` and `warning`. Other names show no icon. Pass `icons` to add names or replace a drawing. Each entry returns markup for a 24-unit box that paints with `currentColor`:

```tsx title="site/theme.tsx (partial)"
sketchTheme({
  icons: {
    terminal: () => (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M4 6l6 6-6 6v-2l4-4-4-4zm8 10h8v2h-8z" />
      </svg>
    ),
  },
})
```

`SketchIcon` renders one of the built-in drawings in your own components, for example `<SketchIcon name="rocket" />`. React and Next hosts import the same theme from `@docs-sdk-dev/react/sketch`, as [the React plugins](#use-the-plugins-in-react-and-next) do.

## Use the plugins in React and Next

Set `placement: "outline"` on `pageActionsTheme()` to move opt-in actions to the desktop outline. Use `markdown` to supply the host’s public Markdown path when it differs from the default Next endpoint.

React and Next hosts import the banner, page actions, image zoom and Ask AI plugins from `@docs-sdk-dev/react`. They take the same options as the Solid plugins, render the same markup and share their stylesheets. Compose them with `composeThemes`, pass the theme to `DocsPage`, and import each plugin's stylesheet in the root layout:

```tsx title="lib/docs-page.tsx"
import { composeThemes, defineTheme } from "@docs-sdk-dev/react/server"
import { askAiTheme } from "@docs-sdk-dev/react/ask-ai"
import { bannerTheme } from "@docs-sdk-dev/react/banner"
import { imageZoomTheme } from "@docs-sdk-dev/react/image-zoom"
import { pageActionsTheme } from "@docs-sdk-dev/react/page-actions"

export const theme = defineTheme({
  extends: composeThemes(
    bannerTheme({ id: "v2-launch", message: "Version 2 is out." }),
    pageActionsTheme({ url: "https://docs.example.org" }),
    imageZoomTheme(),
    askAiTheme({ endpoint: "/api/ask" }),
  ),
})
```

```tsx title="app/layout.tsx"
import "@docs-sdk-dev/react/banner.css"
import "@docs-sdk-dev/react/page-actions.css"
import "@docs-sdk-dev/react/image-zoom.css"
import "@docs-sdk-dev/react/ask-ai.css"
```

Copy page reads the Markdown the host serves at `/api/markdown/<route>`, which the Next starter's route handler provides. Set `markdown` to a function from route to URL when the host serves it elsewhere. When Next serves the site under a `basePath`, set `base` on `askAiTheme` so answer links keep it. Serve the endpoint from a route handler with `createAskHandler`.

To draw a React or Next site by hand, compose `sketchTheme()` from `@docs-sdk-dev/react/sketch` and import `@docs-sdk-dev/react/sketch.css` in the root layout. A Next layout writes the color tokens itself, so pass the theme's tokens there too, or the outlines appear without the paper colors:

```tsx title="app/layout.tsx (partial)"
import "@docs-sdk-dev/react/sketch.css"
import { sketchTokens } from "@docs-sdk-dev/react/sketch"

// In <head>:
;<style>{themeTokenStyles(resolveTheme({}, sketchTokens))}</style>
```

`verifiedExamplesTheme` from `@docs-sdk-dev/react/verified-examples` shows the same badges as on the Site, styled by `@docs-sdk-dev/react/verified-examples.css`. The publication carries the checks `docs verify-examples` recorded, so the React page renders each badge after its example without reading the semantic index.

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
