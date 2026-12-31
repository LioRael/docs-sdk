# @docs-sdk-dev/react

## 0.21.4

### Patch Changes

- Updated dependencies [c1c1096]
  - @docs-sdk-dev/web@0.21.4
  - @docs-sdk-dev/core@0.21.4
  - @docs-sdk-dev/reader@0.21.4

## 0.21.3

### Patch Changes

- Updated dependencies [eab57a2]
  - @docs-sdk-dev/web@0.21.3
  - @docs-sdk-dev/core@0.21.3
  - @docs-sdk-dev/reader@0.21.3

## 0.21.2

### Patch Changes

- 33e1447: Keep native file trees usable while a preview loads and distinguish empty folders from files. Add an optional `share` page action for copying public page links. Code annotators can now attach overlapping `notes` to ranges without changing copied text or hiding diagnostics.
- Updated dependencies [33e1447]
  - @docs-sdk-dev/core@0.21.2
  - @docs-sdk-dev/web@0.21.2
  - @docs-sdk-dev/reader@0.21.2

## 0.21.1

### Patch Changes

- Updated dependencies [72bab69]
  - @docs-sdk-dev/core@0.21.1
  - @docs-sdk-dev/web@0.21.1
  - @docs-sdk-dev/reader@0.21.1

## 0.21.0

### Minor Changes

- 8d5c402: Resume reading in an embedded pane with an optional storage key. Retry a failed reference preview or feedback submission in place, and optionally lock a successful answer. Use the dev flag on PackageInstall to add development dependencies. Generated commands copy without a trailing newline, and CodeGroup shows each filename once.

### Patch Changes

- Updated dependencies [8d5c402]
  - @docs-sdk-dev/core@0.21.0
  - @docs-sdk-dev/web@0.21.0
  - @docs-sdk-dev/reader@0.21.0

## 0.20.2

### Patch Changes

- Updated dependencies
  - @docs-sdk-dev/web@0.20.2
  - @docs-sdk-dev/core@0.20.2
  - @docs-sdk-dev/reader@0.20.2

## 0.20.1

### Patch Changes

- Updated dependencies
  - @docs-sdk-dev/web@0.20.1
  - @docs-sdk-dev/core@0.20.1
  - @docs-sdk-dev/reader@0.20.1

## 0.20.0

### Patch Changes

- @docs-sdk-dev/core@0.20.0
  - @docs-sdk-dev/reader@0.20.0
  - @docs-sdk-dev/web@0.20.0

## 0.19.0

### Minor Changes

- 62c4299: Customize the Reference theme on Solid and React sites with grouped modules, symbol counts, branded navigation, guide and change pages, and an optional symbol search index. Readers can switch modules on mobile and keep their place in long API pages. Mixed sites with `referenceScopes` now show a Guides and API switcher for editions with both kinds of content. Choose a classic or Islands frame with referenceStyle. The guideSidebar option controls a guide-only directory that appears automatically for multiple guides. Both sections share the Islands tables and search dialog. SectionSearch can opt into suggestions with searchOnEmpty.

### Patch Changes

- Updated dependencies [62c4299]
  - @docs-sdk-dev/core@0.19.0
  - @docs-sdk-dev/web@0.19.0
  - @docs-sdk-dev/reader@0.19.0

## 0.18.0

### Minor Changes

- e97d727: Browse API documentation in a three-column Reference layout on Solid and React Sites. Set `site.theme.preset` to `"reference"` or select document scopes with `site.theme.referenceScopes`. The filterable index uses the article's existing anchors, follows scrolling and collapses on narrow screens.

  Site preview now closes idle browser preconnections on shutdown so that Node 22 can finish serving a preview without waiting for a request that may never arrive.

### Patch Changes

- 6fc982b: Search once when an input method commits text in Solid and React. The search controls wait for composition to finish and ignore the duplicate input event that can follow a commit. Explicit refreshes still run.
- 6fc982b: Keep columns readable in Markdown tables with four or more columns. Wide tables scroll within a keyboard-accessible region in React and Next.js as well as Solid.
- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [e97d727]
- Updated dependencies [6fc982b]
  - @docs-sdk-dev/core@0.18.0
  - @docs-sdk-dev/web@0.18.0
  - @docs-sdk-dev/reader@0.18.0

## 0.17.0

### Minor Changes

- 8a09eff: `DocsPage` now writes the `tokens` of the theme passed to it, so a composed theme with brand colors changes React and Next.js pages without editing the root layout. Keep `themeTokenStyles(resolveTheme())` in the layout for the defaults. Pass host settings as `themeConfig` to keep them above the theme's tokens, or `themeConfig={false}` when the layout already writes the theme's tokens. The Next.js starter no longer passes theme tokens to its layout.
- 568c625: Add a hand-drawn Sketch theme for Islands. Compose `sketchTheme()` from `@docs-sdk-dev/solid/sketch` or `@docs-sdk-dev/react/sketch` and import its `sketch.css` to get cotton paper in light mode, warm charcoal in dark mode, Caveat headings, ink outlines, highlighter marks and 28 original oil-pastel icons that navigation items can name. The theme also restyles content components, popups, the outline and the Mark, Poster and Index home layouts. Next hosts pass `sketchTokens` to `resolveTheme` in their layout to get the paper colors.

### Patch Changes

- Updated dependencies [c382b92]
- Updated dependencies [5d24b86]
- Updated dependencies [568c625]
- Updated dependencies [27bbdd4]
  - @docs-sdk-dev/reader@0.17.0
  - @docs-sdk-dev/web@0.17.0
  - @docs-sdk-dev/core@0.17.0

## 0.16.1

### Patch Changes

- b51385e: Enable the shared Islands outline hover marker in standalone React and Next.js documents as well as in Site. The marker initializes from the first outline hover without opening a selector and honors reduced motion and isolated regions.
- Updated dependencies [b51385e]
  - @docs-sdk-dev/web@0.16.1
  - @docs-sdk-dev/core@0.16.1
  - @docs-sdk-dev/reader@0.16.1

## 0.16.0

### Minor Changes

- 49b1eba: Keep component behavior and visual styling separate. Standalone document components no longer set the visual layout of the tab indicator or embedded panel. Use Site's `site.theme.cssMode: "none"` to render the same document and keep its controls without loading the SDK's visual theme, including styles for lazily enhanced widgets. The default Islands theme remains enabled for ordinary sites.

### Patch Changes

- Updated dependencies [49b1eba]
- Updated dependencies [49b1eba]
  - @docs-sdk-dev/core@0.16.0
  - @docs-sdk-dev/web@0.16.0
  - @docs-sdk-dev/reader@0.16.0

## 0.15.1

### Patch Changes

- 73117ec: Match the Islands selector popup placement and sliding option highlight in React and Next to the standalone site. Long or scrollable lists and reduced-motion users keep the non-animated highlight.
- 3251c14: Render Markdown home hero titles, descriptions, and actions in React and Next.js, matching Docs Site.
- Honor the same sidebar publication modes in React Site and Solid Site. Configure all, section, window, or auto; omission preserves the existing Next embed defaults.
- Updated dependencies [73117ec]
  - @docs-sdk-dev/web@0.15.1
  - @docs-sdk-dev/core@0.15.1
  - @docs-sdk-dev/reader@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies
  - @docs-sdk-dev/core@0.15.0
  - @docs-sdk-dev/reader@0.15.0
  - @docs-sdk-dev/web@0.15.0

## 0.14.0

### Minor Changes

- Add an opt-in native Islands appearance selector for React and Next hosts. Set `appearance="outline"` on `DocsPage` to show a System, Light, and Dark dropdown in the right rail, with an article-end fallback on narrower screens and a navigation drawer control on mobile. Existing footer controls and default startup bundles are unchanged.

### Patch Changes

- @docs-sdk-dev/core@0.14.0
  - @docs-sdk-dev/reader@0.14.0
  - @docs-sdk-dev/web@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [ecaf4f3]
  - @docs-sdk-dev/web@0.13.2
  - @docs-sdk-dev/core@0.13.2
  - @docs-sdk-dev/reader@0.13.2

## 0.13.1

### Patch Changes

- Keep documentation controls and rendered examples from inheriting unrelated theme styles. Islands page actions and outline states now use the correct theme treatment. Example previews remain isolated by default; set `preview: { theme: "inherit" }` for trusted examples that should use the active documentation theme.
- Updated dependencies
  - @docs-sdk-dev/core@0.13.1
  - @docs-sdk-dev/web@0.13.1
  - @docs-sdk-dev/reader@0.13.1

## 0.13.0

### Patch Changes

- @docs-sdk-dev/core@0.13.0
  - @docs-sdk-dev/reader@0.13.0
  - @docs-sdk-dev/web@0.13.0

## 0.12.2

### Patch Changes

- @docs-sdk-dev/core@0.12.2
  - @docs-sdk-dev/reader@0.12.2
  - @docs-sdk-dev/web@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [aa7e426]
- Updated dependencies
  - @docs-sdk-dev/core@0.12.1
  - @docs-sdk-dev/web@0.12.1
  - @docs-sdk-dev/reader@0.12.1

## 0.12.0

### Minor Changes

- 0b88018: Show related links, properties and source details through document presentation items. Declare `links` in frontmatter to get compact link buttons under the title. Move, reorder, restyle or hide any item by its stable ID with `presentation.items` in a page, `_meta.json`, a template or `site.theme.presentation`, and register custom renderers in a theme. Moving an item changes only the Web layout: Markdown, Reader and agent output keep the content. The Islands outline column now shows its table of contents, supplemental items and page actions in that order, and the `outline.after` slot sits before the actions. Skill pages show their references and source beside the outline. Add `configurationDocs()` and `environmentDocs()` presets that publish reference pages from a JSON Schema or a `.env.example` file without reading real environment files.

### Patch Changes

- Updated dependencies [0b88018]
  - @docs-sdk-dev/reader@0.12.0
  - @docs-sdk-dev/core@0.12.0
  - @docs-sdk-dev/web@0.12.0

## 0.11.0

### Minor Changes

- aa1b0e9: Compose navigation from named views, publish framework editions of component references, embed preview workspaces and read design tokens from CSS and trusted modules. Use `site.theme.palette: "green"` to select the original Islands colors. React Site users should list global reading preferences in `site.theme.chrome.selectors`.
- 9575a70: Share region planning and preview controls across React Site and Solid Site. Register custom navigation actions through the theme, document typed Vue and Svelte entry points alongside React and Solid, and import grouped design tokens with local references.

  Pass the components option through docs init for either Site renderer.

### Patch Changes

- Updated dependencies [aa1b0e9]
- Updated dependencies [1ddfc28]
- Updated dependencies [9575a70]
- Updated dependencies [b4b3422]
- Updated dependencies [19973a4]
  - @docs-sdk-dev/core@0.11.0
  - @docs-sdk-dev/web@0.11.0
  - @docs-sdk-dev/reader@0.11.0

## 0.10.0

### Minor Changes

- 33e67b0: Compose Islands navigation from named views, reading choices, links and theme components. Use a palette or a brand color to derive both appearances. Sites using the products preset can list their preference controls in `site.theme.chrome.selectors`.

  Publish a component catalog from public exports with `componentDocs`, or generate token references and downloadable assets with `designSystemDocs`. Configure live examples with preview layouts, isolated styles, shared controls and local framework choices.

### Patch Changes

- Updated dependencies [33e67b0]
  - @docs-sdk-dev/core@0.10.0
  - @docs-sdk-dev/web@0.10.0
  - @docs-sdk-dev/reader@0.10.0

## 0.9.0

### Patch Changes

- 8ddf986: Use the exported `ManifestDocument` type to avoid repeating document declarations. Reduce memory use during semantic indexing and syntax highlighting, and check cached Site inputs in bounded batches.

  Reuse link destinations when updating navigation, load search controls while the dialog opens, and preserve collection vocabulary when searching a subset of the index.

- 73bc643: Serve the selected Markdown variant on hybrid Vercel and Cloudflare deployments. Keep generated redirects when staging a Cloudflare deployment at the site root. Use `docs read --format markdown` to print just the requested page, section or heading. See all retrieval modes with `docs context --help`. Update the bundled host and Reader guides.
- Updated dependencies [8ddf986]
- Updated dependencies [fa2873d]
- Updated dependencies [73bc643]
- Updated dependencies [727f242]
- Updated dependencies [52907ec]
- Updated dependencies [cb838aa]
- Updated dependencies [53a27e7]
- Updated dependencies [7d36b03]
- Updated dependencies [fa2873d]
- Updated dependencies [fa2873d]
  - @docs-sdk-dev/reader@0.9.0
  - @docs-sdk-dev/core@0.9.0
  - @docs-sdk-dev/web@0.9.0

## 0.8.1

### Patch Changes

- Updated dependencies [7869d51]
  - @docs-sdk-dev/web@0.8.1
  - @docs-sdk-dev/core@0.8.1
  - @docs-sdk-dev/reader@0.8.1

## 0.8.0

### Patch Changes

- Updated dependencies [1d455b8]
  - @docs-sdk-dev/core@0.8.0
  - @docs-sdk-dev/web@0.8.0
  - @docs-sdk-dev/reader@0.8.0

## 0.7.1

### Patch Changes

- 2003ce5: Align Callout icons and titles, normalize body spacing, and distinguish variants with icons while keeping the existing neutral theme surface.
- Updated dependencies [2003ce5]
  - @docs-sdk-dev/core@0.7.1
  - @docs-sdk-dev/web@0.7.1
  - @docs-sdk-dev/reader@0.7.1

## 0.7.0

### Patch Changes

- 0b568a8: Prevent Markdown tables from producing React hydration warnings when rendered alongside enhanced content. Preserve authored spacing inside cells and code blocks.
- Updated dependencies [8828dcc]
- Updated dependencies [4f1136d]
- Updated dependencies [81c3f6a]
  - @docs-sdk-dev/core@0.7.0
  - @docs-sdk-dev/web@0.7.0
  - @docs-sdk-dev/reader@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies
- Updated dependencies [9b896bd]
- Updated dependencies [e059914]
  - @docs-sdk-dev/core@0.6.0
  - @docs-sdk-dev/web@0.6.0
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
  - @docs-sdk-dev/web@0.5.0

## 0.4.0

### Minor Changes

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
- dac66db: Schedule published island resources independently of module evaluation and activation. Components and examples can select a preload policy, and hosts can publish dependency plans and compatible server previews.
- 76c559b: Share document and interaction infrastructure across native hosts. Site owns its Solid build and servers, and CLI owns the `docs` executable. Install CLI alongside Site to keep using `docs` or the compatibility `docs-site` command. Existing Site Solid adapter exports forward to Site. The new React and Next.js starters use the same compiler, configuration and Reader contracts.
- 7f314e7: Resolve SEO metadata and social cards from public documentation across Site, React, and Next.js. Discover scoped metadata defaults and social images in content, opt into document-specific PNG generation, and publish consistent canonical URLs, language alternates, indexing decisions, sitemap, robots, and JSON-LD. Inspect resolved metadata and actual Open Graph previews during Site development.
- a145ebf: Discover documentation resources under `content/` and activate installed extensions through explicit `.extension.ts` files or reviewed Registry bindings. Compose inferred resources through typed imports. Build reusable TypeScript and CLI references, author templates with simpler sections and context bindings, and scaffold a site with the default configuration. Published package components activate on demand in the generated Solid Site, React and Next.js hosts.
- 218c4f1: Add the opt-in banner, page actions, image zoom and Ask AI plugins to React and Next hosts: `bannerTheme`, `pageActionsTheme`, `imageZoomTheme` and `askAiTheme` from `@docs-sdk-dev/react/banner`, `/page-actions`, `/image-zoom` and `/ask-ai`, with matching stylesheets. They take the Solid plugins' options and render the same markup. Their browser behavior and styles now live in `@docs-sdk-dev/web` (`mountBanner`, `mountImageZoom`, `mountAskAi` and the shared `banner.css`, `page-actions.css`, `image-zoom.css` and `ask-ai.css`), which the Solid plugins and Site assets now use too. `@docs-sdk-dev/react/theme` exports `composeThemes`. The default themes are unchanged.
- 152e620: Show verified example badges in React and Next hosts with `verifiedExamplesTheme` from `@docs-sdk-dev/react/verified-examples` and `@docs-sdk-dev/react/verified-examples.css`. A Web publication now records each example's verification on the artifact that shows it (`Artifact.exampleVerifications`), so React renders a theme's `ExampleStatus` after the example, as the Site does, without the semantic index. The badge text and styles now live in `@docs-sdk-dev/web/verified-examples`, which the Solid plugin uses too.
- 83600b5: Twoslash types now work in React and Next hosts, and keyboard readers can reach them.

  - Pass `annotateCode: createTwoslashAnnotator()` to Next's `buildPublication`, `buildNext` and `devNext`, or to `writeWebPublication`. The publication stores each `twoslash` block's types on its artifact as `codeAnnotations`, and the React renderer shows them without running TypeScript on the server. Import `@docs-sdk-dev/react/twoslash.css` for their styles.
  - Tab moves to the first typed identifier in a block, and the arrow keys, Home and End move between identifiers. The focused identifier shows its type and is described by the tooltip. The tooltip comes from `mountCodeTypes` in `@docs-sdk-dev/web/code-types`, shared by Site and React.
  - Annotated blocks keep their line numbers, and the lines that show a type or error under a code line leave the gutter empty.
  - The annotation types (`CodeAnnotations`, `CodeAnnotator`) now come from `@docs-sdk-dev/core`. `@docs-sdk-dev/web/code-block` still exports them, along with `annotatedCodeLines`. The Twoslash stylesheet moves to `@docs-sdk-dev/web/twoslash.css`, and `@docs-sdk-dev/solid/twoslash.css` imports it.

- 2933ec2: Discover TypeScript and TSX documents alongside Markdown, MDX and structured JSON. Publish typed semantic content through the existing compiler and Reader. Render native Solid or React views, combine them with a canonical semantic body, and use server and client components in Next.js App Router. A View can also present an existing authored file while retaining its document identity and portable output.

### Patch Changes

- 8291930: Align the built-in example frame and controls with UI SDK. Choose a source file from the code toolbar and copy the active file. Use shared popup styles in the default theme and native host layouts.

  Match UI SDK documentation styling for cards, callouts, status badges, steps, file trees, and API and property references.

- 65c8e5d: Remove the mobile “On this page” disclosure from the default Site and native React themes. The desktop page outline remains available.
- Ship the runtime helpers required by the packaged ESM entries. Solid's SSR and browser source maps now trace directly to the authored TSX.
- 710a298: Install a product Skill for Docs Site, Docs Framework or Docs SDK. The Site Skill includes source-specific migration guidance. The website generates product and framework Quickstart prompts from shared Context and templates, and the creator includes project-level Agent guidance. Reader and framework packages ship scoped, version-matched manuals.
- ff39d12: Use the UI SDK documentation site’s square surfaces for cards, code blocks, property references and related controls. Share code frame styles between native components and authored content.
- Updated dependencies [3601088]
- Updated dependencies [0504138]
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
- Updated dependencies [5e6a940]
- Updated dependencies [8518cbd]
- Updated dependencies [c11c7f8]
- Updated dependencies [7405205]
- Updated dependencies [488f94b]
- Updated dependencies [7acf443]
- Updated dependencies [208ba42]
- Updated dependencies [e524a93]
- Updated dependencies [8ab9656]
- Updated dependencies [dac66db]
- Updated dependencies [f1b0de7]
- Updated dependencies [a767060]
- Updated dependencies [ed46319]
- Updated dependencies [5cf352a]
- Updated dependencies [16d31cb]
- Updated dependencies [76c559b]
- Updated dependencies [3141ba0]
- Updated dependencies [cb9f487]
- Updated dependencies [5700f39]
- Updated dependencies [028de4f]
- Updated dependencies [002e0ec]
- Updated dependencies [6cd2667]
- Updated dependencies
- Updated dependencies [da7af3b]
- Updated dependencies [cbfc345]
- Updated dependencies [710a298]
- Updated dependencies [bb7ee5c]
- Updated dependencies [b9cb60c]
- Updated dependencies [7f314e7]
- Updated dependencies [a145ebf]
- Updated dependencies [e1c3213]
- Updated dependencies [c298bd5]
- Updated dependencies [218c4f1]
- Updated dependencies [152e620]
- Updated dependencies [df06531]
- Updated dependencies [3998d7c]
- Updated dependencies [76936cd]
- Updated dependencies [efa365a]
- Updated dependencies [ff39d12]
- Updated dependencies [9a771a2]
- Updated dependencies [44a70e2]
- Updated dependencies [44672a0]
- Updated dependencies [f081425]
- Updated dependencies [a9206cf]
- Updated dependencies [da42ce5]
- Updated dependencies [a2f0343]
- Updated dependencies [f11050e]
- Updated dependencies [83600b5]
- Updated dependencies [7a56c22]
- Updated dependencies [2933ec2]
- Updated dependencies [4d9c955]
- Updated dependencies [645b64c]
  - @docs-sdk-dev/reader@0.4.0
  - @docs-sdk-dev/web@0.4.0
  - @docs-sdk-dev/core@0.4.0
