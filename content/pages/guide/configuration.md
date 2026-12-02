---
description: "Set the site's title, URL, navigation, edit links, preview image, interface language, static files and redirects."
---

# Configuration

Write Markdown or MDX in `content/pages` and run `docs-site dev` or `docs-site build`. Both work without a configuration file. Add a root `docs.config.ts` when you need site settings.

```ts title="docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  site: {
    title: "Acme Docs",
    url: "https://docs.example.com",
    editUrl: "https://github.com/acme/docs/edit/main/{path}",
    image: "/images/social.png",
    navigation: { sidebar: "section" },
    labels: { de: { onThisPage: "Auf dieser Seite", search: "Suchen" } },
  },
})
```

## Collections and migration

The host discovers default exports in `content/collections/*.collection.ts` and `content/providers/*.provider.ts`. Use a Core collection or provider in each file. For a collection that reads project sources, return it from `collections: read => [apiReference(options, read)]` in the config. A definition in the root config overrides a discovered definition with the same ID. Duplicate IDs within either group are errors. Templates can live in ordinary imported modules.

Older projects can keep their named exports in `content/project.ts`. When that file is active, `docs validate` includes a `DOCS_LEGACY_CONFIG` migration note. To migrate, export one config object at the root, move the existing site, providers, redirects and contracts into it, and return the underlying collections in an array. Remove the CLI registration wrappers. The root config takes precedence when both files exist. Headless CLI projects can import the same config contract from `@docs-sdk-dev/cli/config`.

`docs validate` checks these settings before a build does, and reports a mistake as `DOCS_SITE_INVALID` with the field it found it in.

Validation returns a `snapshotRevision` for the captured project inputs. To publish from those inputs, pass it to `docs build --expected-snapshot <sha256>`. In MCP, pass it as `expectedSnapshot` to `docs_build`. The build rejects a stale snapshot before loading project code. A successful build returns the same revision and records it as `snapshot.revision` in the manifest. The separate `inventoryRevision` verifies the published output bytes.

## Title and URL

`title` names the site in page titles, the header and `llms.txt`. Without one the site is called "Documentation".

With a `url`, every build writes `sitemap.xml` and each page names its absolute canonical URL. Editions that differ only in `locale` list each other as language alternates, so search engines send readers to their own language. Without a `url` there is no sitemap, since a sitemap needs absolute URLs. Set `url` to the public address of the site. For example, `https://example.org/products/sdk/` mounts it under `/products/sdk/`. Keep writing document and public asset links from the site root. See [Deploy](/guide/deploy/) for publishing.

## Navigation

Scopes nest by path: a page in `reference/api/pets` sits in the Reference section, inside an Api folder. Sections are the header's tabs; folders open only on the current page's path, and work without JavaScript.

`navigation.sidebar` sets how much each page lists:

- By default, the UI SDK and Fumadocs presets show the current section in the sidebar. The header or mobile menu links to the other sections.
- `"all"` lists every section. This is the default for custom presets.
- `"auto"` lists the full directory through 100 distinct pages and uses `"window"` above that size. Locales and versions of the same page count once.
- `"section"` lists the current section in full, and every other section or folder as one link to its first page. Large sites need it: listing every page on every page makes a site grow with its page count squared.
- `"window"` also collapses folders outside the current path. For large lists of pages, sibling folders or top-level sections, it shows the group of 20 around the active item, links into the previous and next groups, and the first and last items. The primary navigation uses the same section window. These static links work with JavaScript disabled.

`navigation.titles` names sections and folders by scope, such as `{ reference: "API", "reference/api": "Endpoints" }`, in the navigation and `llms.txt`. A title can also give one text per language, such as `{ reference: { en: "API", fr: "Référence" } }`. Without one, a scope is named from its last path segment.

On phones the navigation starts closed behind a Menu toggle, with or without JavaScript.

## Home page

The site opens on the first page. Give that page `layout: home` in its frontmatter for a landing page: the site's title as the heading, the page's description as the lead, the links in `actions` as buttons, and the page's first list as cards. Agents still read it as ordinary Markdown.

```yaml
layout: home
actions:
  - text: Get started
    href: /guide/getting-started/
```

Every page ends with links for agents: `llms.txt`, `manifest.json` and the page itself in Markdown.

## Edit links and link previews

`editUrl` is a URL pattern with `{path}`. Every page then links to the project file that defines it, as "Edit this page".

`image` is the picture link previews show in chat apps and social networks: a site path to a file in `public/`, made absolute with `url`, or an absolute http(s) URL. Every page already carries its title and description for previews.

## Interface language

The site's own text, such as the skip link, "On this page" and the search dialog, follows each page's `locale`. English and French are built in. For other languages, `labels` supplies the text by locale or language; a regional locale such as `fr-CA` uses its language's labels.

## Static files

Files under `public/` are copied to the site root byte for byte: `public/images/logo.png` is served at `/images/logo.png`. Image links must name such a file, or the build fails. A file that would replace a generated output, or sit inside a page's path, fails the build with `DOCS_PUBLIC_CONFLICT`. When an image points into the adapter’s generated `/assets/` directory, the build checks the emitted file before switching the published revision.

## Redirects

When a page moves, keep its old URL working with the `redirects` setting:

```ts title="docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({ redirects: [{ from: "/guide/start/", to: "/guide/getting-started/" }] })
```

Each build writes a redirect page at every `from` that works on any static host, and a `_redirects` file that Netlify and Cloudflare Pages answer with a real 301. A redirect that would hide a page, or point at a route the site does not publish, fails the build. `docs impact` lists the URLs a change would leave without a page or a redirect.

## Configure the site theme

The built-in `default` preset uses the UI SDK documentation style, with bundled Geist fonts, a centered reading column and fine dividers. Set `site.theme.preset` to `"fumadocs"` for the Lenso Docs port of Fumadocs. It groups pages by section in a collapsible desktop sidebar and a mobile drawer, with a section picker for navigating between them. To show all sections in the sidebar at once, set `site.navigation.sidebar` to `"all"`. The appearance controls are available in the sidebar and drawer. The table of contents follows the current headings and respects the browser’s reduced-motion preference.

```ts title="docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({ site: { theme: { preset: "fumadocs" } } })
```

Both presets start with system appearance, comfortable spacing and standard contrast. A reader's saved appearance takes precedence over the configured appearance. Without scripts, an explicit light or dark configuration still works and system appearance follows the browser. Density and contrast are site settings.

To change just the accent for both appearances, use one token.

```ts title="docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({ site: { theme: { tokens: { colors: { accent: "#7366d9" } } } } })
```

For a shared preset, export a definition from a module. Import that definition, register it in the site's preset list, then select its ID. Custom presets inherit the original Docs SDK layout and base tokens. Registration is local to the config, so two sites can register different presets in the same process. The built-in IDs `default` and `fumadocs` are reserved.

```ts title="manual.ts"
import { defineTokens } from "@docs-sdk-dev/site/config"

export const manual = defineTokens({
  id: "manual", title: "Field manual",
  tokens: { colors: { accent: { light: "#394c90", dark: "#b7c4ff" } } },
})
```

```ts title="docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"
import { manual } from "./manual.ts"

export default defineConfig({ site: { theme: {
  presets: [manual], preset: "manual",
  appearance: "system", density: "comfortable", contrast: "standard",
  tokens: {
    typography: { body: "Inter, sans-serif", code: '"JetBrains Mono", monospace' },
    layout: { contentWidth: "760px", sidebarWidth: "240px", stickyOffset: "12px" },
    spacing: { paragraphGap: "1.1em" },
    code: { syntax: { light: "ayu", dark: "github-high-contrast" }, lineNumbers: "visible" },
  },
} } })
```

Supply font files through your own CSS if readers do not have them installed. The resolver starts with base tokens and applies the built-in preset, density and contrast, any custom preset, then site token overrides. Each named leaf overrides independently. A color string sets both appearances. An object with only `dark` preserves the previous light value. The preset list registers definitions by unique lowercase ID. Arrays have no merge semantics inside tokens. Unknown IDs, duplicate registrations, unknown fields and malformed values produce `DOCS_SITE_INVALID` diagnostics.

## Semantic token reference

Each row lists the keys accepted under `site.theme.tokens`. The full resolved light and dark tables, including defaults, are available from `resolveTheme()` in `@docs-sdk-dev/core/theme`. A renderer can use these data tables without loading the Site or Solid.

| Group | Keys and purpose |
| --- | --- |
| colors | `canvas` page background, `surface` subtle fills, `elevated` search dialog, `text` body, `muted` secondary text, `border` dividers, `control` control edges, `accent` links and active items, `onAccent` primary action text, `focus` focus rings, `selection` and `selectionText` selected text. |
| colors | `success`, `warning`, `danger`, `info` supply foregrounds for custom regions with a matching `data-docs-tone` attribute. |
| typography | `body`, `heading`, `code` font families, `bodyLineHeight`, `labelWeight`, `titleTracking` (main heading letter spacing). |
| typography | `captionSize` (shortcuts and copy), `smallSize` (sidebar, outline and captions), `controlSize` (navigation and buttons), `inputSize`, `brandSize`, `codeSize`, `bodySize`, `leadSize`, `sectionSize` (h2), `heading3Size` through `heading6Size` (nested prose headings), `titleSize` (article title), `displaySize` and `mobileDisplaySize` (home title). Title and display sizes also accept `clamp(min, preferred, max)` with three lengths. |
| layout | `contentWidth`, `sidebarWidth`, `outlineWidth` size the wide layout. `headerHeight`, `columnGap`, `scrollOffset` control header height, column spacing and anchor scroll margin. `stickyOffset` sets the top inset of the sticky sidebar and reduces its available height. `readingMeasure` caps the home lead. `mobileBreakpoint` and `narrowBreakpoint` switch navigation and column layouts. |
| spacing | `pageInset` horizontal desktop inset, `paragraphGap` prose paragraph margins, `sectionGap` space before section headings, `navigationInset` vertical link padding, `codeInset` block padding. Compact density tightens page, section, navigation and code spacing. |
| shape | `panelRadius` panel corners, `dividerWidth` line thickness and `elevation` (raised or flat) for dialog and menu shadows. |
| code | `background`, `border`, `header` color the code block and its caption. `syntax` selects `github` (default), `github-high-contrast` or `ayu`. Use one palette for both appearances or override `light` and `dark` separately. `lineNumbers` accepts `hidden` or `visible`. The default preset numbers multiline source blocks. Other presets start with numbers hidden. Static code fences show numbers without scripts. Copy and Markdown output preserve the original source. |
| motion | `duration` and `easing` control switch travel. Reduced-motion preferences suppress this transition. |

Colors accept three-, four-, six- or eight-digit hex. Selection also accepts the browser defaults `Highlight` and `HighlightText` for its background and foreground respectively. Lengths accept zero or nonnegative px, rem, em, ch, %, vw and vh values. Breakpoints take positive whole pixels, with mobile smaller than narrow. Tracking accepts signed em or px. Line height is a positive unitless number written as a string, and weight is an integer string from 1 to 1000. Fonts accept comma-separated family names. Duration uses ms or s. Easing accepts linear, ease, ease-in, ease-out and ease-in-out.

## Extend or replace the CSS

Put local rules in `site/style.css`. Dev and production link the generated theme stylesheet first, styles imported by `site/theme.tsx` next, and your stylesheet last. Relative font and image URLs in imported stylesheets resolve against their emitted CSS file, including under a deployment subpath. Use `@layer docs.components` in reusable component styles to give unlayered consumer overrides priority regardless of selector specificity. The generated rules use the named layers `docs.tokens` and `docs.components`. Ordinary unlayered rules override both, including explicit dark mode.

```css title="site/style.css"
:root { --docs-color-accent: #7366d9; }
[data-slot="docs-sidebar"] a:hover { text-decoration: underline; }
```

The Solid adapter maps token names to kebab-case properties such as `--docs-typography-body`, `--docs-layout-content-width` and `--docs-color-accent` (the colors prefix is singular). Configure syntax palettes, line numbers, breakpoints and elevation through tokens since the build generates the highlighted HTML, gutters, media queries and shadows.

**Migrating an existing stylesheet.** Earlier versions used `site/style.css` as the entire stylesheet. To keep that behavior on upgrade, set `site.theme.cssMode` to `"replace"` and keep your file. Replacement omits the generated theme stylesheet and keeps theme-module imports after the user stylesheet, so it must supply its own reset, tokens, responsive styles and appearance rules. To adopt the additive default, remove copied base styles and retain your overrides. Use `data-docs-theme="light"` and `data-docs-theme="dark"` on the root for explicit reader choices, and a system color-scheme media query for system mode.

## Compose the Site layout

Export any subset of `SiteTheme` from `site/theme.tsx`. Header, Sidebar, Outline and Footer retain their original props. ArticleHeader wraps the title and introductory content. Pagination wraps previous/next links when present. Each receives the current `document`, `navigation`, `locale`, `siteTitle` and the default region as `children`. Wrap the children to preserve built-in landmarks and interaction hosts.

```tsx title="site/theme.tsx"
import type { SiteTheme } from "@docs-sdk-dev/solid"

export default {
  ArticleHeader: props => <header aria-label={props.siteTitle} lang={props.locale}>{props.children}</header>,
} satisfies SiteTheme
```

The default header hosts UI SDK search, and the footer hosts the appearance picker. A replacement that omits its children also removes that region's controls. CSS-only customization can target `docs-header`, `docs-sidebar`, `docs-outline` and `docs-footer` through `data-slot`. A custom Sidebar can use `navigation.groups` to render the same links for desktop and mobile. Put the desktop list in `.nav-desktop` and the mobile list inside `<details class="nav-mobile">` with a named summary. The summary works with scripts disabled. Its inline markup, accessible name and description carry over to the enhanced menu button. A summary containing a link or form control keeps its native disclosure so the nested control remains usable. Use `item.route` for each link and `aria-current="page"` when `item.current` is true. Code blocks, tabs and callouts follow the document's content projection. Document Views select and organize content independently of the theme, so Guide, API and Component Reference pages can share one configuration.

## Replace the page layout

A token preset controls presentation values. A Solid layout controls the DOM: it can move the outline into the article, put navigation below the page or give reference pages their own composition. For one site, export the theme from `site/theme.tsx`. To share it, put the same export and its CSS in an installed package and point Site at its public module:

```ts title="docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({ site: { theme: { module: "@acme/manual/layout" } } })
```

An explicit module takes precedence over the local theme file. A theme package can export a small data-only config such as `{ module: "@acme/manual/layout", tokens: { /* brand values */ } }` for consumers to use as `site.theme`. Import its styles in the layout entry so the web build handles CSS and fonts alongside the layout. Plain Markdown sites need no theme configuration.

```tsx title="layout.tsx"
import { defineTheme } from "@docs-sdk-dev/framework-solid/theme"
import "./manual.css"

export default defineTheme({
  Layout: ({ regions }) => <div class="manual">
    <header>{regions.header()}{regions.search()}</header>
    <div class="manual-spread">
      <aside>{regions.navigation()}</aside>
      {regions.article()}
      <aside>{regions.outline()}</aside>
    </div>
    {regions.footer()}
  </div>,
  EmbeddedLayout: ({ regions }) => <section class="manual-help">{regions.article()}</section>,
})
```

Each region is a function; call the regions you want once at their placement. `article()` supplies a complete main landmark. To move the title or pagination independently, render `articleHeader()`, `content()` and `pagination()` instead, and supply a `<main id="main" tabindex="-1">` for the skip link. Use CSS grid areas or media queries to reposition an existing region on mobile. Rendering a second search or article creates duplicate interaction hosts or IDs.

The page layout used by the default preset is exported as `uiSdkTheme` from `@docs-sdk-dev/framework-solid/theme`. In a Site theme module, `defineTheme({ extends: uiSdkTheme, Header })` keeps the built-in page structure and replaces its header. Embedded applications pass `uiSdkTheme` to `DocsLayout` with their own regions.

Both layouts receive the current document identity, title, route, author metadata, navigation, locale and site title. A layout can select a different component by `document.meta?.layout` or the page's scope. Custom page shells use ordinary full-page navigation. Built-in layouts retain their existing navigation behavior. `defineTheme({ extends: base, EmbeddedLayout })` replaces only the supplied components.

A theme that needs browser enhancement may expose a separate optional entry, e.g. `site.theme.clientModule: "@acme/manual/client"`. Export `mountTheme(root, signal)` from that module. Bind events to the signal and dispose observers when it aborts. The initial layout and links should work before enhancement or with JavaScript disabled. Only install and configure theme code you trust; portable document publications carry data.

## Limit project snapshot discovery

In a larger repository, add `docs.inputs.json` to keep unrelated work out of the documentation revision. The development server watches the same selection. Editing the configuration adds and removes directory subscriptions while the server is running.

```json
{ "schemaVersion": 1, "include": ["shared/site.ts", "specs"] }
```

The CLI captures the content, site and public directories, project and Git source configuration, root package manifests, lockfiles, TypeScript configs and production Vite environment files. The include list adds exact project-relative file or directory paths. A project without this file retains full discovery. In both modes, local modules observed while loading the project definition must match the captured revisions. A scoped project must include those files. If a file changes after capture, restore it or start a new build. A retry loads fresh ES module exports after a rejected load. When a changed CommonJS dependency is still cached, `docs dev` starts a fresh build worker and retries while keeping the last good site available. Other long-running hosts that load project configuration can restart to pick up the changed module. Project code and plugins remain trusted host code, including any direct filesystem or environment access.

The Solid adapter compiles ordinary project JavaScript, TypeScript and JSON imports in themes and browser examples from the captured file. A text import such as `import notice from "./notice.md?raw"` uses the exact captured text, including line breaks. For example, if `site/theme.tsx` imports `../shared/brand.ts`, include `shared/brand.ts` or `shared` in a scoped project. Previewing an earlier snapshot uses the captured brand, even after its file has been edited. The adapter resolves captured theme and example entry files and exact relative or site-root imports, such as `./brand.ts` or `/site/logo.png`, from the snapshot. A cold preview can replay them after their source directory moves. For an extensionless local import such as `./brand`, the adapter checks captured files in Vite’s extension order, then directory index files. For local JavaScript filenames, an exact captured file wins. If it is absent, `./brand.js` can resolve to `brand.ts` or `brand.tsx`, in that order. The corresponding TypeScript sources for `.mjs`, `.cjs` and `.jsx` are `.mts`, `.cts` and `.tsx`. Adding a higher-priority file invalidates cached bundles that used the old choice. Directory packages with a `package.json`, bare package imports and aliases use the host resolver. Direct imports of assets recognized by Vite, such as `import logo from "./logo.png"`, use captured bytes. An explicit `?url` also uses captured bytes. Vite decides whether to inline each asset based on its size. Use `?inline` to embed a recognized asset or `?no-inline` to emit it as a separate file. Assets referenced only by a server-rendered theme are included in the static publication. Installed dependencies and other Vite query flags follow their host loaders.

Local project modules imported during a provider’s `collect` or collection compilation must also be in the snapshot. The host checks these imports before caching newly generated output. Captured code, JSON modules and WebAssembly files contribute to the cache key even when loaded lazily. Declare other content inputs through the corresponding source-reader contract.

### Capture deployment inputs for project configuration

A host can opt into named environment inputs in `docs.inputs.json`. Use this for public deployment settings such as the audience of a help site.

```json
{ "schemaVersion": 1, "include": [], "environment": ["HELP_AUDIENCE"] }
```

The default export of `docs.config.ts` can be a configuration factory. The CLI calls it with the values captured for this snapshot. Missing variables are `null` and empty strings stay empty.

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig(({ environment }) => {
  const audience = environment.HELP_AUDIENCE ?? "Visitors"
  return {
    site: { title: audience + " help" },
    providers: [{ id: "audience", revision: "1", inputs: [], collect() {
      return { entities: [{ id: "record:audience", type: "record", data: audience, provenance: [] }] }
    } }],
  }
})
```

Changing a declared value changes the snapshot, invalidates Provider and collection reuse, and requires a fresh review for snapshot-pinned plans. The manifest records a digest for the declared environment. Values explicitly returned in page content, site configuration or Provider facts are published as usual. Direct reads of `process.env` by trusted project code still observe the live process. Restart a development server to give it updated shell variables.

## Bind a page to a template

Export a template from `content/templates/topic.template.ts` to make its ID available to pages. A Markdown or MDX page can set `template: topic` and a `data` object in frontmatter. Put a section named `body` in the template to receive the authored prose. A named section can also be configured through the page's `sections` object.

For the same template in a JSON page, save the following as `content/pages/guide/setup.doc.json`.

```json
{ "kind": "template", "template": "topic", "title": "Setup", "data": { "summary": "Install the package." } }
```

For a direct JSON page, use `kind: "document"`, a title and native content blocks. Version 2 requires an explicit ID for each top-level block.

```json
{
  "kind": "document",
  "schemaVersion": 2,
  "title": "Setup",
  "blocks": [
    { "blockId": "install", "type": "codeBlock", "language": "sh", "value": "npm install @acme/ui" }
  ]
}
```

A reference block with a scalar selector can read an extracted fact, for example `{"blockId":"size","type":"reference","target":"prop:components/button#size","select":"default"}`. A missing property produces a diagnostic. Source revisions and dependencies are retained in the semantic publication.

## Take ownership of Site rendering

Run `docs eject theme`, `docs eject layout`, `docs eject component` or `docs eject site` to preview the source, target file, supplying package version, dependencies and review digest. Apply that preview with `docs eject layout --apply <review>`. The first-party resources live in the installed Site adapter. The build picks up `site/theme.tsx` and `site/layout.tsx` from the project. An explicit installed theme module keeps precedence over the local theme file. The layout receives the active theme layout and the page's navigation, article, outline, header and footer.

`docs eject component` installs a local renderer registry in `site/renderers.tsx`. The initial Callout renderer delegates to the selected theme; edit it to take over that component and keep the rest of the theme. `docs eject site` installs `site/render-page.ts`, which owns the complete HTML string for each document. Its input contains the document, sibling documents, revision, assets, navigation and settings. Call `renderDefault()` to keep the Site shell while adding or replacing parts of it, or render the document with your own host. The build still publishes the same Reader inputs, route inventory and Markdown targets.

Installed packages can offer editable TypeScript, JavaScript or CSS under `site/` through a `docsSdkRegistry` entry in their package manifest.

```json
{
  "docsSdkRegistry": {
    "accent": { "source": "styles/accent.css", "target": "site/style.css" }
  }
}
```

Run `docs eject accent --package my-docs-assets` to review it. Package source is read as text during preview and apply. Review executable source before building your project. After changing the installed package version, preview again to see the old and new bytes and pins. Local edits are preserved by refusing an overwrite. To roll back an untouched resource, restore the previous package version, preview and apply it. For an edited file, use your project's version history to reconcile changes.

To use a checked-out registry, save its manifest and source files inside your project. The JSON manifest uses the same `name`, `version` and `docsSdkRegistry` fields as the npm package. Paths in its entries are relative to the manifest directory. Run `docs add source accent --registry vendor/brand/registry.json` to inspect the candidate, then repeat with `--apply <review>`. Commit the registry revision alongside the installed source to reproduce it.

## Start with a preset

A preset is a versioned Extension. Add it to `presets` in `docs.config.ts` to use the source and recommended page template together. Each adapter remains independently importable.

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"
import { knowledgeBase, changelog } from "@docs-sdk-dev/core/presets"
import { componentLibrary, sdkReference } from "@docs-sdk-dev/typescript"
import { apiReferencePreset } from "@docs-sdk-dev/openapi"

export default defineConfig({
  presets: [
    knowledgeBase({ pattern: "articles/**/*.md" }),
    changelog({ pattern: "releases/*.md" }),
    componentLibrary({ entry: "src/components/index.ts" }),
    sdkReference({ entry: "src/api.ts", exports: ["ClientOptions"] }),
    apiReferencePreset("openapi.json"),
  ],
})
```

Use `documentation({ pattern: "handbook/**/*.md" })` from `@docs-sdk-dev/core/presets` for a guide outside the normal pages directory. The three Markdown presets publish the author's prose under the requested scope. Component and SDK presets derive pages from the public TypeScript exports. The OpenAPI preset derives operation pages from the supplied specification. For projects with an explicit `docs.inputs.json`, include the external files those adapters read.

An explicit project collection or provider with the same ID takes precedence over a preset recommendation. Conflicting recommendations without an explicit choice produce a diagnostic. Use `selectExtension(preset, ["collections"])` to retain named capabilities, or remove the preset from the configuration. Pin the installed adapter version in your package manager when updating the underlying implementation.

Use `defineTokens` for named visual presets and `defineTheme` for layouts, renderers and profiles. Older token presets passed to `defineTheme` in Site config and older Solid modules importing `defineSolidTheme` continue to work.
