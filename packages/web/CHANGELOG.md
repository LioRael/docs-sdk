# @docs-sdk-dev/web

## 0.21.4

### Patch Changes

- c1c1096: Use copy buttons, reading progress, feedback submissions and overlapping text annotations outside a documentation site. Import individual behaviors from the Web package without loading a renderer or theme.
- @docs-sdk-dev/core@0.21.4
  - @docs-sdk-dev/reader@0.21.4

## 0.21.3

### Patch Changes

- eab57a2: Stabilize the handoff from prerendered examples to live previews in WebKit. Distinguish selected tabs, keyboard focus and idle toolbar actions, and balance section links in narrow mobile menus.
- @docs-sdk-dev/core@0.21.3
  - @docs-sdk-dev/reader@0.21.3

## 0.21.2

### Patch Changes

- 33e1447: Keep native file trees usable while a preview loads and distinguish empty folders from files. Add an optional `share` page action for copying public page links. Code annotators can now attach overlapping `notes` to ranges without changing copied text or hiding diagnostics.
- Updated dependencies [33e1447]
  - @docs-sdk-dev/core@0.21.2
  - @docs-sdk-dev/reader@0.21.2

## 0.21.1

### Patch Changes

- 72bab69: Open nested file lists with the keyboard even without JavaScript. Folder disclosures respect `defaultOpen`, and file and folder icons follow the directory hierarchy. Link cards place descriptions below their titles and stack in narrow containers. Markdown exports retain the full file tree, links and descriptions.
- Updated dependencies [72bab69]
  - @docs-sdk-dev/core@0.21.1
  - @docs-sdk-dev/reader@0.21.1

## 0.21.0

### Minor Changes

- 8d5c402: Resume reading in an embedded pane with an optional storage key. Retry a failed reference preview or feedback submission in place, and optionally lock a successful answer. Use the dev flag on PackageInstall to add development dependencies. Generated commands copy without a trailing newline, and CodeGroup shows each filename once.

### Patch Changes

- Updated dependencies [8d5c402]
  - @docs-sdk-dev/core@0.21.0
  - @docs-sdk-dev/reader@0.21.0

## 0.20.2

### Patch Changes

- Align switches and compact numeric fields at the end of each Props row. Use consistent muted labels, type and spacing across the Islands preview controls.
- @docs-sdk-dev/core@0.20.2
  - @docs-sdk-dev/reader@0.20.2

## 0.20.1

### Patch Changes

- Keep compact example previews evenly padded before and after activation. Align the preview and source tabs with toolbar actions and line up switches with other property controls in the Islands theme.
- @docs-sdk-dev/core@0.20.1
  - @docs-sdk-dev/reader@0.20.1

## 0.20.0

### Patch Changes

- @docs-sdk-dev/core@0.20.0
  - @docs-sdk-dev/reader@0.20.0

## 0.19.0

### Minor Changes

- 62c4299: Customize the Reference theme on Solid and React sites with grouped modules, symbol counts, branded navigation, guide and change pages, and an optional symbol search index. Readers can switch modules on mobile and keep their place in long API pages. Mixed sites with `referenceScopes` now show a Guides and API switcher for editions with both kinds of content. Choose a classic or Islands frame with referenceStyle. The guideSidebar option controls a guide-only directory that appears automatically for multiple guides. Both sections share the Islands tables and search dialog. SectionSearch can opt into suggestions with searchOnEmpty.

### Patch Changes

- Updated dependencies [62c4299]
  - @docs-sdk-dev/core@0.19.0
  - @docs-sdk-dev/reader@0.19.0

## 0.18.0

### Minor Changes

- 6fc982b: Match a local project to a guide with `docs connect --adapt` or `ProjectGuidePicker`. Use `@docs-sdk-dev/core/adaptive` to check installed versions, handle ambiguous selectors and offer package-manager-specific commands for your own guides.
- 6fc982b: Build multi-page Markdown tutorials with live previews, per-step feedback, opt-in local progress and downloads for `docs verify-guide`. Use `docsStarterManifest` to match a downloadable project to the CLI release. Activated islands can replace code examples even when their copy icons use SVG masks.
- e97d727: Browse API documentation in a three-column Reference layout on Solid and React Sites. Set `site.theme.preset` to `"reference"` or select document scopes with `site.theme.referenceScopes`. The filterable index uses the article's existing anchors, follows scrolling and collapses on narrow screens.

  Site preview now closes idle browser preconnections on shutdown so that Node 22 can finish serving a preview without waiting for a request that may never arrive.

### Patch Changes

- 6fc982b: Search once when an input method commits text in Solid and React. The search controls wait for composition to finish and ignore the duplicate input event that can follow a commit. Explicit refreshes still run.
- 6fc982b: Keep columns readable in Markdown tables with four or more columns. Wide tables scroll within a keyboard-accessible region in React and Next.js as well as Solid.
- 6fc982b: Style edition lists, file trees and response headers with the site theme. Static disclosures keep their native keyboard controls without JavaScript.
- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [e97d727]
  - @docs-sdk-dev/core@0.18.0
  - @docs-sdk-dev/reader@0.18.0

## 0.17.0

### Minor Changes

- 568c625: Add a hand-drawn Sketch theme for Islands. Compose `sketchTheme()` from `@docs-sdk-dev/solid/sketch` or `@docs-sdk-dev/react/sketch` and import its `sketch.css` to get cotton paper in light mode, warm charcoal in dark mode, Caveat headings, ink outlines, highlighter marks and 28 original oil-pastel icons that navigation items can name. The theme also restyles content components, popups, the outline and the Mark, Poster and Index home layouts. Next hosts pass `sketchTokens` to `resolveTheme` in their layout to get the paper colors.

### Patch Changes

- c382b92: Keep the visually hidden header and optional markers of a type table inside the Islands article pane. A page with a type table no longer makes the whole window scroll past the islands.
- 5d24b86: Fix three layout issues in the stock Islands skin. Markdown pages with `layout: home` in the React Site and Next now use the full width instead of leaving an empty outline column. When a banner is shown, the docked header now sits inside the sidebar panel below it in the Solid Site, React Site and Next. The banner stylesheet names the layout below it, and the docked header follows that edge. The floating Ask AI button now stays above a visible footer, so it no longer covers the appearance switcher.
- Updated dependencies [27bbdd4]
  - @docs-sdk-dev/reader@0.17.0
  - @docs-sdk-dev/core@0.17.0

## 0.16.1

### Patch Changes

- b51385e: Enable the shared Islands outline hover marker in standalone React and Next.js documents as well as in Site. The marker initializes from the first outline hover without opening a selector and honors reduced motion and isolated regions.
- @docs-sdk-dev/core@0.16.1
  - @docs-sdk-dev/reader@0.16.1

## 0.16.0

### Minor Changes

- 49b1eba: Keep component behavior and visual styling separate. Standalone document components no longer set the visual layout of the tab indicator or embedded panel. Use Site's `site.theme.cssMode: "none"` to render the same document and keep its controls without loading the SDK's visual theme, including styles for lazily enhanced widgets. The default Islands theme remains enabled for ordinary sites.

### Patch Changes

- 49b1eba: Prevent an extra current-heading background when the Islands outline is already drawing the visible range. The shared range gradient and active text color remain.
- Updated dependencies [49b1eba]
  - @docs-sdk-dev/core@0.16.0
  - @docs-sdk-dev/reader@0.16.0

## 0.15.1

### Patch Changes

- 73117ec: Match the Islands selector popup placement and sliding option highlight in React and Next to the standalone site. Long or scrollable lists and reduced-motion users keep the non-animated highlight.
- @docs-sdk-dev/core@0.15.1
  - @docs-sdk-dev/reader@0.15.1

## 0.15.0

### Patch Changes

- Let Include inherit the surrounding document dimensions or override individual axes for one nested reference. Compose Markdown, fenced code, Includes, and interactive components inside Tabs, Accordions, and Callouts.

  Align React and Solid Site dimension controls, reclaim space for empty setup controls, and keep the React/Next Islands frame inset evenly at both viewport edges.

- Updated dependencies
  - @docs-sdk-dev/core@0.15.0
  - @docs-sdk-dev/reader@0.15.0

## 0.14.0

### Patch Changes

- @docs-sdk-dev/core@0.14.0
  - @docs-sdk-dev/reader@0.14.0

## 0.13.2

### Patch Changes

- ecaf4f3: Restore Islands sidebar and footer styling in scoped React and Next.js documentation shells without leaking styles into the host page or component previews.
- @docs-sdk-dev/core@0.13.2
  - @docs-sdk-dev/reader@0.13.2

## 0.13.1

### Patch Changes

- Keep documentation controls and rendered examples from inheriting unrelated theme styles. Islands page actions and outline states now use the correct theme treatment. Example previews remain isolated by default; set `preview: { theme: "inherit" }` for trusted examples that should use the active documentation theme.
- Updated dependencies
  - @docs-sdk-dev/core@0.13.1
  - @docs-sdk-dev/reader@0.13.1

## 0.13.0

### Patch Changes

- @docs-sdk-dev/core@0.13.0
  - @docs-sdk-dev/reader@0.13.0

## 0.12.2

### Patch Changes

- @docs-sdk-dev/core@0.12.2
  - @docs-sdk-dev/reader@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [aa7e426]
- Updated dependencies
  - @docs-sdk-dev/core@0.12.1
  - @docs-sdk-dev/reader@0.12.1

## 0.12.0

### Minor Changes

- 0b88018: Show related links, properties and source details through document presentation items. Declare `links` in frontmatter to get compact link buttons under the title. Move, reorder, restyle or hide any item by its stable ID with `presentation.items` in a page, `_meta.json`, a template or `site.theme.presentation`, and register custom renderers in a theme. Moving an item changes only the Web layout: Markdown, Reader and agent output keep the content. The Islands outline column now shows its table of contents, supplemental items and page actions in that order, and the `outline.after` slot sits before the actions. Skill pages show their references and source beside the outline. Add `configurationDocs()` and `environmentDocs()` presets that publish reference pages from a JSON Schema or a `.env.example` file without reading real environment files.

### Patch Changes

- Updated dependencies [0b88018]
  - @docs-sdk-dev/reader@0.12.0
  - @docs-sdk-dev/core@0.12.0

## 0.11.0

### Minor Changes

- aa1b0e9: Compose navigation from named views, publish framework editions of component references, embed preview workspaces and read design tokens from CSS and trusted modules. Use `site.theme.palette: "green"` to select the original Islands colors. React Site users should list global reading preferences in `site.theme.chrome.selectors`.
- 9575a70: Share region planning and preview controls across React Site and Solid Site. Register custom navigation actions through the theme, document typed Vue and Svelte entry points alongside React and Solid, and import grouped design tokens with local references.

  Pass the components option through docs init for either Site renderer.

### Patch Changes

- 1ddfc28: Support the optional local authoring integration in Site without loading it in production or requiring it at installation. The editor remains private and is not included in this npm release.
- Updated dependencies [aa1b0e9]
- Updated dependencies [1ddfc28]
- Updated dependencies [9575a70]
- Updated dependencies [b4b3422]
- Updated dependencies [19973a4]
  - @docs-sdk-dev/core@0.11.0
  - @docs-sdk-dev/reader@0.11.0

## 0.10.0

### Minor Changes

- 33e67b0: Compose Islands navigation from named views, reading choices, links and theme components. Use a palette or a brand color to derive both appearances. Sites using the products preset can list their preference controls in `site.theme.chrome.selectors`.

  Publish a component catalog from public exports with `componentDocs`, or generate token references and downloadable assets with `designSystemDocs`. Configure live examples with preview layouts, isolated styles, shared controls and local framework choices.

### Patch Changes

- Updated dependencies [33e67b0]
  - @docs-sdk-dev/core@0.10.0
  - @docs-sdk-dev/reader@0.10.0

## 0.9.0

### Patch Changes

- fa2873d: Keep large code listings readable and linkable in static HTML. Expand offscreen syntax colors as the reader approaches each block, while preserving the original text for copying.
- 52907ec: Keep the desktop landing preview within its available grid space and stabilize Islands tab labels during hover transitions.
- cb838aa: Speed up page discovery, navigation ordering, search indexing and TypeScript reference extraction. Builds reuse Markdown projections across pages while keeping relative links specific to each dynamic route.

  Keep navigation text stable while Inter loads on devices with a local copy. Plain Islands sites omit unused Geist font files.

  Reduce the published manifest, code highlighting markup and browser label payloads. The Site package ships compact Workbench and DevTools clients without their duplicate build inputs.

- 53a27e7: Keep explanatory Markdown out of native component preview frames that have a rendered first frame. Preserve the static component preview, portable Markdown, and fallbacks for previews that require activation.
- fa2873d: Apply default reading choices consistently in search and retrieval evaluation. Skip profile and compatibility combinations that cannot be published before counting the page's context limit. Reject unavailable resource choices while keeping remembered preferences when switching a parent dimension.
- fa2873d: Keep sidebar section links in place when wider fallback fonts are used. Long section lists still scroll horizontally.
- Updated dependencies [8ddf986]
- Updated dependencies [73bc643]
- Updated dependencies [727f242]
- Updated dependencies [cb838aa]
- Updated dependencies [7d36b03]
- Updated dependencies [fa2873d]
  - @docs-sdk-dev/reader@0.9.0
  - @docs-sdk-dev/core@0.9.0

## 0.8.1

### Patch Changes

- 7869d51: Keep Site edition switching free of stale status messages and position static edition menus next to their triggers. Let sites opt into edition entry links from shared pages.

  Keep the product menu out of single-product navigation, group adjacent sidebar links, and collapse inactive return-to-top actions in the default theme.

- @docs-sdk-dev/core@0.8.1
  - @docs-sdk-dev/reader@0.8.1

## 0.8.0

### Minor Changes

- 1d455b8: Compose Site navigation and edition controls in theme slots. Named header and sidebar views appear in their declared regions. The default theme leaves undeclared navigation and edition controls empty. The sidebar and products presets provide opt-in layouts for authored sites.

### Patch Changes

- Updated dependencies [1d455b8]
  - @docs-sdk-dev/core@0.8.0
  - @docs-sdk-dev/reader@0.8.0

## 0.7.1

### Patch Changes

- 2003ce5: Align Callout icons and titles, normalize body spacing, and distinguish variants with icons while keeping the existing neutral theme surface.
- Updated dependencies [2003ce5]
  - @docs-sdk-dev/core@0.7.1
  - @docs-sdk-dev/reader@0.7.1

## 0.7.0

### Patch Changes

- 81c3f6a: Restore saved dimension grouping before the first paint, keep the sidebar links in place as controls initialize, and keep row dividers visible on hover. Give Reading Settings the same trigger, popup surface, and motion as the color mode selector while retaining its grouped form.
- Updated dependencies [8828dcc]
- Updated dependencies [4f1136d]
  - @docs-sdk-dev/core@0.7.0
  - @docs-sdk-dev/reader@0.7.0

## 0.6.0

### Patch Changes

- Use a shared card for static publications when one is available, and render built-in automatic Open Graph images on demand on the Node Site host. If your static deployment needs a generated card for each page, set `mode: "static"` in the image generation descriptor.

  Reuse identical heading slices and shared syntax colors in static output. Custom code palettes continue to use their own colors.

- 9b896bd: Collapse unused sidebar rows in the default Site theme and hide the redundant header link for a single section. On smaller screens, find Open as Markdown in the collapsible page outline, even when the page has no headings.
- Updated dependencies
- Updated dependencies [e059914]
  - @docs-sdk-dev/core@0.6.0
  - @docs-sdk-dev/reader@0.6.0

## 0.5.0

### Minor Changes

- 9d3c2cf: Compose documents with typed Props, isolated State, reactive bindings, and explicit session snapshots. Pinned package exports can opt in to document composition and use controls registered by the consumer. Use `DocumentProp` for fragment and document input declarations and `Arguments` for their values.
- 769aaf6: Add directory and page navigation files, template section companions, captured code regions, and relative media and downloads. Generate project types at the same path across documentation hosts and expose a composable, opt-in Page Actions component for Solid and React.

  Support request-authorized conditional reading projections across HTML, Markdown and Agent outputs. Load code line styling only where it is used.

  Customize the generated React and Next.js hosts from `site/theme.mjs`. Use `docs guide` for the installed CLI's commands and install the official Skills from the repository.

### Patch Changes

- Updated dependencies [9d3c2cf]
- Updated dependencies [769aaf6]
- Updated dependencies [da274f9]
  - @docs-sdk-dev/reader@0.5.0
  - @docs-sdk-dev/core@0.5.0

## 0.4.0

### Minor Changes

- 3601088: Add `askAiTheme` from `@docs-sdk-dev/solid/ask-ai`, an opt-in plugin with an Ask AI button and dialog, and `createAskHandler` from `@docs-sdk-dev/reader/ask`, a provider-neutral `Request`/`Response` handler that finds the sections that match a question in the publication's search index, passes their Markdown to your model function, and returns the answer with links to its sources. The default theme is unchanged.
- 0504138: Add `bannerTheme` from `@docs-sdk-dev/solid/banner`, an opt-in announcement above the header. Readers can dismiss it, and it stays hidden until its `id` changes. The message takes one text or one per language. `composeThemes` combines theme plugins: renderers merge, and a later plugin wraps an earlier one's region. A region marked with `staticRegion` keeps soft navigation.
- 487e201: **Breaking changes.** Track content derivations through any edition dimension or explicit document and entity references. Use `docs derivations` to find missing and out-of-date editions and acknowledge reviewed inputs. Migrate previously recorded translation revisions from a retained publication to `docs.derivations.json`.

  Themes use `showMetadata` or explicit field selections to display custom metadata. Custom values stay available in manifest and Reader queries, and structured page actions and layout options move to the presentation model.

  Source adapters that supply a native document body declare generated fact evidence under `PageInput.contentDependencies`. The document-level `derivedFrom` field declares tracked revision dependencies.

- 7fe6e16: Persist Context and Dimension choices with a shared runtime across Site, Solid, React, Next.js, and custom hosts. Add scoped preferences, extensible synchronous and asynchronous storage, browser and cookie adapters, version migration, expiration, reset and optional cross-tab synchronization. Preserve edition resolution, URL intent, and Access boundaries.
- c425b90: Discover named Navigation Views from `*.navigation.ts` modules. Use `nav.directory()` to compose published pages and their folder ordering into a named view. Use `fromNavigation()` to publish reading preference values from stable navigation group IDs.

  The default theme resolves English, French and Simplified Chinese labels from the page's language. Override individual keys in `site/labels/<locale>.json`, register reusable packs through an Extension, or supply programmatic `site.labels`. Declare `role: "locale"` when the language edition dimension uses a name other than `locale`.

  The default React and Next.js page shells consume a published products view for product and section navigation, scoped page links, reading preferences and product search. Existing host layouts can use the shared Web navigation and search contracts directly.

- b26ad8f: **Breaking changes.** Declare producers with Source and collections with `from` in the default export of `docs.config.ts`. Use `@docs-sdk-dev/core/authoring` for documents and templates, `@docs-sdk-dev/core/sources` for producer adapters, and `@docs-sdk-dev/core/context` for Context grants and bindings. Activate Site theme layers through extensions. Published dimensions own finite reading choices and bound writes use the registered Dimension identity.

  Replace `docs inspect` with `docs explain` for documents and resources or `docs template inspect` for template bindings. Headless consumers use `@docs-sdk-dev/node/config` and `@docs-sdk-dev/node/git-source`. Source sessions and durable cache stores are available from `@docs-sdk-dev/node/sources`.

- 1465a9a: Share navigation, search, bound content and appearance behavior across the native hosts. React and Next.js gain published edition and mobile outline controls, customizable search and code parts, and on-demand OpenAPI request forms. The starter hosts support the same saved appearance preference as Site. Browser bundles can tree-shake unused Core compiler code, and Site loads the preference picker only where it is used.
- bf8bbb3: Define documentation access policies with an existing host session. Publish public Docs Site pages statically and authorize protected content and assets at request time. Use the same authorized publication with Solid, React and Next.js.
- 8bb10e0: **Breaking changes.** Remove the Solid Site and Workbench forwarding APIs, the Core Reader entry points, and redundant theme constructors. Applications use the standalone Reader, the shared application and runtime contracts, and native framework document experiences. Rebuild publications created before heading offsets were indexed if consumers need heading-level excerpts.
- 9b63393: Add opt-in documentation event contracts and shared web behavior bindings. Review semantic impact and contract evidence against a retained, pinned publication with `docs review`.
- 7405205: Add composable React document and content parts with dedicated server and client entry points. Share reading, feedback, semantic outline, navigation, search, dimensions and theme behaviors across native Web hosts. Next.js request views expose a filtered server runtime, and the React starter serves published resource assets. Verify the framework contract with independently installed Solid, React and Next.js packages.
- e524a93: Add `imageZoomTheme` from `@docs-sdk-dev/solid/image-zoom`, an opt-in plugin that lets readers open content images enlarged in a dialog with the pointer or keyboard. Focus returns to the image when it closes. Images inside links keep their link, and pages without JavaScript are unchanged.
- dac66db: Schedule published island resources independently of module evaluation and activation. Components and examples can select a preload policy, and hosts can publish dependency plans and compatible server previews.
- 76c559b: Share document and interaction infrastructure across native hosts. Site owns its Solid build and servers, and CLI owns the `docs` executable. Install CLI alongside Site to keep using `docs` or the compatibility `docs-site` command. Existing Site Solid adapter exports forward to Site. The new React and Next.js starters use the same compiler, configuration and Reader contracts.
- da7af3b: Page actions are available as an opt-in theme plugin. Compose `pageActionsTheme` from `@docs-sdk-dev/solid/page-actions` into a project theme, and import its stylesheet. Each page then offers Copy page, which copies the published Markdown, and Open in ChatGPT or Claude, which asks the assistant to read it from the site's URL. The default theme offers none. Enabled actions appear below the article title by default. Set `placement: "outline"` to add them to the default Site theme’s existing desktop outline actions. Pages with access rules offer no actions. A theme that overrides only `ArticleHeader` now keeps soft navigation. Native hosts can use `pageActions` and `copyPageMarkdown` from `@docs-sdk-dev/web/page-actions`.
- 7f314e7: Resolve SEO metadata and social cards from public documentation across Site, React, and Next.js. Discover scoped metadata defaults and social images in content, opt into document-specific PNG generation, and publish consistent canonical URLs, language alternates, indexing decisions, sitemap, robots, and JSON-LD. Inspect resolved metadata and actual Open Graph previews during Site development.
- a145ebf: Discover documentation resources under `content/` and activate installed extensions through explicit `.extension.ts` files or reviewed Registry bindings. Compose inferred resources through typed imports. Build reusable TypeScript and CLI references, author templates with simpler sections and context bindings, and scaffold a site with the default configuration. Published package components activate on demand in the generated Solid Site, React and Next.js hosts.
- 218c4f1: Add the opt-in banner, page actions, image zoom and Ask AI plugins to React and Next hosts: `bannerTheme`, `pageActionsTheme`, `imageZoomTheme` and `askAiTheme` from `@docs-sdk-dev/react/banner`, `/page-actions`, `/image-zoom` and `/ask-ai`, with matching stylesheets. They take the Solid plugins' options and render the same markup. Their browser behavior and styles now live in `@docs-sdk-dev/web` (`mountBanner`, `mountImageZoom`, `mountAskAi` and the shared `banner.css`, `page-actions.css`, `image-zoom.css` and `ask-ai.css`), which the Solid plugins and Site assets now use too. `@docs-sdk-dev/react/theme` exports `composeThemes`. The default themes are unchanged.
- 152e620: Show verified example badges in React and Next hosts with `verifiedExamplesTheme` from `@docs-sdk-dev/react/verified-examples` and `@docs-sdk-dev/react/verified-examples.css`. A Web publication now records each example's verification on the artifact that shows it (`Artifact.exampleVerifications`), so React renders a theme's `ExampleStatus` after the example, as the Site does, without the semantic index. The badge text and styles now live in `@docs-sdk-dev/web/verified-examples`, which the Solid plugin uses too.
- f11050e: Add `twoslashTheme` from `@docs-sdk-dev/solid/twoslash`, an opt-in plugin that shows TypeScript types in code blocks whose fence says `twoslash`. Twoslash checks each marked block at build time through `createTwoslashAnnotator` from `@docs-sdk-dev/typescript/twoslash`: readers see each identifier's type on hover, `// ^?` queries and declared `// @errors` under their line, and a block with an undeclared error fails the build with `DOCS_TWOSLASH`. Copying leaves the types out. Themes can supply other annotators through `annotateCode`. The default theme is unchanged.
- 83600b5: Twoslash types now work in React and Next hosts, and keyboard readers can reach them.

  - Pass `annotateCode: createTwoslashAnnotator()` to Next's `buildPublication`, `buildNext` and `devNext`, or to `writeWebPublication`. The publication stores each `twoslash` block's types on its artifact as `codeAnnotations`, and the React renderer shows them without running TypeScript on the server. Import `@docs-sdk-dev/react/twoslash.css` for their styles.
  - Tab moves to the first typed identifier in a block, and the arrow keys, Home and End move between identifiers. The focused identifier shows its type and is described by the tooltip. The tooltip comes from `mountCodeTypes` in `@docs-sdk-dev/web/code-types`, shared by Site and React.
  - Annotated blocks keep their line numbers, and the lines that show a type or error under a code line leave the gutter empty.
  - The annotation types (`CodeAnnotations`, `CodeAnnotator`) now come from `@docs-sdk-dev/core`. `@docs-sdk-dev/web/code-block` still exports them, along with `annotatedCodeLines`. The Twoslash stylesheet moves to `@docs-sdk-dev/web/twoslash.css`, and `@docs-sdk-dev/solid/twoslash.css` imports it.

- 2933ec2: Discover TypeScript and TSX documents alongside Markdown, MDX and structured JSON. Publish typed semantic content through the existing compiler and Reader. Render native Solid or React views, combine them with a canonical semantic body, and use server and client components in Next.js App Router. A View can also present an existing authored file while retaining its document identity and portable output.
- 4d9c955: Add `verifiedExamplesTheme` from `@docs-sdk-dev/solid/verified-examples`, an opt-in plugin. It shows a badge after each example whose recorded checks passed, naming the checks and the exact software versions. Its `show` option can also flag failed or stale checks. Builds pass each page's recorded example verification to themes, and an `ExampleStatus` theme hook renders after each example. The default theme shows nothing.

### Patch Changes

- 8291930: Align the built-in example frame and controls with UI SDK. Choose a source file from the code toolbar and copy the active file. Use shared popup styles in the default theme and native host layouts.

  Match UI SDK documentation styling for cards, callouts, status badges, steps, file trees, and API and property references.

- 536dee8: Refine the default reading theme's navigation, search, code groups, and type tables. Keep keyboard focus on the new article during client navigation without drawing an outline around the entire article.
- 5e6a940: Highlight source files in example Code tabs using the site's syntax palette. Load highlighting only when readers open the source and preserve the original text when copying.
- 8ab9656: Render Site examples inline and expose preview and source tabs when example files are available. Declare source files with `defineExample({ files })`. Examples with declared controls can edit props alongside the live preview.
- ed46319: Simplify the default theme's mobile header with icon controls for search, GitHub, and the menu. Move the product and language navigation into the mobile menu, with link destinations available when JavaScript is disabled.
- 3141ba0: Let documentation example previews grow with their content. Give live previews more room, place optional property controls below the example, and use an unframed source-file selector.
- 028de4f: Add Simplified Chinese guides to the official documentation and the bundled CLI manual. The default Site header uses UI SDK navigation menus for product and language links and supports an optional `site.githubUrl` for a GitHub link beside search. Keep the default-language entry links in navigation on pages without a locale.
- 6cd2667: Make example traces opt-in, place Reset in the preview toolbar, and keep inline property selectors and trace focus indicators inside their surfaces.
- cbfc345: Add a collapsible Trace panel to editable Site examples. Switch between Props and Trace from the preview toolbar, and show recent prop edits, resets, and scoped UI SDK changes.
- 710a298: Install a product Skill for Docs Site, Docs Framework or Docs SDK. The Site Skill includes source-specific migration guidance. The website generates product and framework Quickstart prompts from shared Context and templates, and the creator includes project-level Agent guidance. Reader and framework packages ship scoped, version-matched manuals.
- e1c3213: Use UI SDK’s component example styles for native content tabs, accordions, and file trees. Apply the documentation toolbar tab style to authored tabs and code groups without adding a second selection indicator.
- ff39d12: Use the UI SDK documentation site’s square surfaces for cards, code blocks, property references and related controls. Share code frame styles between native components and authored content.
- 44a70e2: Render compatible registered Solid and React examples in the initial Site HTML and retain the authored fallback for browser-only previews. Use smaller Latin font subsets and keep the independently packed browser Reader under its 8 KiB gzip budget.
- 44672a0: Build browser enhancements from all compiled Site editions. Omit unused Island runtimes and feature entry points from the publication. Load the search dialog, appearance controls, mobile navigation enhancement and page transition code on interaction while keeping the static controls available.
- a2f0343: Load interactive examples alongside page chrome and keep the example frame in place while its preview loads. Render the search trigger on the first paint and keep the same input while search features load.
- Updated dependencies [3601088]
- Updated dependencies [2843c6e]
- Updated dependencies [4bd98f2]
- Updated dependencies [487e201]
- Updated dependencies [7fe6e16]
- Updated dependencies [c425b90]
- Updated dependencies [b26ad8f]
- Updated dependencies [1465a9a]
- Updated dependencies [8291930]
- Updated dependencies [536dee8]
- Updated dependencies [bf8bbb3]
- Updated dependencies [8bb10e0]
- Updated dependencies [b8ad126]
- Updated dependencies [5aa76e8]
- Updated dependencies [9b63393]
- Updated dependencies [b3c7753]
- Updated dependencies [8518cbd]
- Updated dependencies [c11c7f8]
- Updated dependencies [7405205]
- Updated dependencies [488f94b]
- Updated dependencies [7acf443]
- Updated dependencies [208ba42]
- Updated dependencies [8ab9656]
- Updated dependencies [dac66db]
- Updated dependencies [f1b0de7]
- Updated dependencies [a767060]
- Updated dependencies [5cf352a]
- Updated dependencies [16d31cb]
- Updated dependencies [cb9f487]
- Updated dependencies [5700f39]
- Updated dependencies [028de4f]
- Updated dependencies [002e0ec]
- Updated dependencies [6cd2667]
- Updated dependencies
- Updated dependencies [710a298]
- Updated dependencies [bb7ee5c]
- Updated dependencies [b9cb60c]
- Updated dependencies [7f314e7]
- Updated dependencies [a145ebf]
- Updated dependencies [c298bd5]
- Updated dependencies [152e620]
- Updated dependencies [df06531]
- Updated dependencies [3998d7c]
- Updated dependencies [76936cd]
- Updated dependencies [efa365a]
- Updated dependencies [9a771a2]
- Updated dependencies [44a70e2]
- Updated dependencies [f081425]
- Updated dependencies [a9206cf]
- Updated dependencies [da42ce5]
- Updated dependencies [f11050e]
- Updated dependencies [83600b5]
- Updated dependencies [7a56c22]
- Updated dependencies [2933ec2]
- Updated dependencies [4d9c955]
- Updated dependencies [645b64c]
  - @docs-sdk-dev/reader@0.4.0
  - @docs-sdk-dev/core@0.4.0
