# @docs-sdk-dev/solid

## 0.21.4

### Patch Changes

- Updated dependencies [c1c1096]
  - @docs-sdk-dev/web@0.21.4
  - @docs-sdk-dev/core@0.21.4
  - @docs-sdk-dev/reader@0.21.4
  - @docs-sdk-dev/typescript@0.21.4

## 0.21.3

### Patch Changes

- Updated dependencies [eab57a2]
  - @docs-sdk-dev/web@0.21.3
  - @docs-sdk-dev/core@0.21.3
  - @docs-sdk-dev/reader@0.21.3
  - @docs-sdk-dev/typescript@0.21.3

## 0.21.2

### Patch Changes

- 33e1447: Keep native file trees usable while a preview loads and distinguish empty folders from files. Add an optional `share` page action for copying public page links. Code annotators can now attach overlapping `notes` to ranges without changing copied text or hiding diagnostics.
- Updated dependencies [33e1447]
  - @docs-sdk-dev/core@0.21.2
  - @docs-sdk-dev/web@0.21.2
  - @docs-sdk-dev/typescript@0.21.2
  - @docs-sdk-dev/reader@0.21.2

## 0.21.1

### Patch Changes

- Updated dependencies [72bab69]
  - @docs-sdk-dev/core@0.21.1
  - @docs-sdk-dev/web@0.21.1
  - @docs-sdk-dev/typescript@0.21.1
  - @docs-sdk-dev/reader@0.21.1

## 0.21.0

### Minor Changes

- 8d5c402: Resume reading in an embedded pane with an optional storage key. Retry a failed reference preview or feedback submission in place, and optionally lock a successful answer. Use the dev flag on PackageInstall to add development dependencies. Generated commands copy without a trailing newline, and CodeGroup shows each filename once.

### Patch Changes

- Updated dependencies [8d5c402]
  - @docs-sdk-dev/core@0.21.0
  - @docs-sdk-dev/web@0.21.0
  - @docs-sdk-dev/typescript@0.21.0
  - @docs-sdk-dev/reader@0.21.0

## 0.20.2

### Patch Changes

- Updated dependencies
  - @docs-sdk-dev/web@0.20.2
  - @docs-sdk-dev/core@0.20.2
  - @docs-sdk-dev/reader@0.20.2
  - @docs-sdk-dev/typescript@0.20.2

## 0.20.1

### Patch Changes

- Updated dependencies
  - @docs-sdk-dev/web@0.20.1
  - @docs-sdk-dev/core@0.20.1
  - @docs-sdk-dev/reader@0.20.1
  - @docs-sdk-dev/typescript@0.20.1

## 0.20.0

### Patch Changes

- @docs-sdk-dev/core@0.20.0
  - @docs-sdk-dev/reader@0.20.0
  - @docs-sdk-dev/typescript@0.20.0
  - @docs-sdk-dev/web@0.20.0

## 0.19.0

### Minor Changes

- 62c4299: Customize the Reference theme on Solid and React sites with grouped modules, symbol counts, branded navigation, guide and change pages, and an optional symbol search index. Readers can switch modules on mobile and keep their place in long API pages. Mixed sites with `referenceScopes` now show a Guides and API switcher for editions with both kinds of content. Choose a classic or Islands frame with referenceStyle. The guideSidebar option controls a guide-only directory that appears automatically for multiple guides. Both sections share the Islands tables and search dialog. SectionSearch can opt into suggestions with searchOnEmpty.

### Patch Changes

- Updated dependencies [62c4299]
  - @docs-sdk-dev/core@0.19.0
  - @docs-sdk-dev/web@0.19.0
  - @docs-sdk-dev/typescript@0.19.0
  - @docs-sdk-dev/reader@0.19.0

## 0.18.0

### Minor Changes

- 6fc982b: Match a local project to a guide with `docs connect --adapt` or `ProjectGuidePicker`. Use `@docs-sdk-dev/core/adaptive` to check installed versions, handle ambiguous selectors and offer package-manager-specific commands for your own guides.
- 6fc982b: Build multi-page Markdown tutorials with live previews, per-step feedback, opt-in local progress and downloads for `docs verify-guide`. Use `docsStarterManifest` to match a downloadable project to the CLI release. Activated islands can replace code examples even when their copy icons use SVG masks.
- e97d727: Browse API documentation in a three-column Reference layout on Solid and React Sites. Set `site.theme.preset` to `"reference"` or select document scopes with `site.theme.referenceScopes`. The filterable index uses the article's existing anchors, follows scrolling and collapses on narrow screens.

  Site preview now closes idle browser preconnections on shutdown so that Node 22 can finish serving a preview without waiting for a request that may never arrive.

### Patch Changes

- 6fc982b: Search once when an input method commits text in Solid and React. The search controls wait for composition to finish and ignore the duplicate input event that can follow a commit. Explicit refreshes still run.
- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [e97d727]
- Updated dependencies [6fc982b]
  - @docs-sdk-dev/core@0.18.0
  - @docs-sdk-dev/web@0.18.0
  - @docs-sdk-dev/typescript@0.18.0
  - @docs-sdk-dev/reader@0.18.0

## 0.17.0

### Minor Changes

- 568c625: Add a hand-drawn Sketch theme for Islands. Compose `sketchTheme()` from `@docs-sdk-dev/solid/sketch` or `@docs-sdk-dev/react/sketch` and import its `sketch.css` to get cotton paper in light mode, warm charcoal in dark mode, Caveat headings, ink outlines, highlighter marks and 28 original oil-pastel icons that navigation items can name. The theme also restyles content components, popups, the outline and the Mark, Poster and Index home layouts. Next hosts pass `sketchTokens` to `resolveTheme` in their layout to get the paper colors.

### Patch Changes

- Updated dependencies [27bbdd4]
- Updated dependencies [c382b92]
- Updated dependencies [5d24b86]
- Updated dependencies [568c625]
  - @docs-sdk-dev/reader@0.17.0
  - @docs-sdk-dev/core@0.17.0
  - @docs-sdk-dev/web@0.17.0
  - @docs-sdk-dev/typescript@0.17.0

## 0.16.1

### Patch Changes

- Updated dependencies [b51385e]
  - @docs-sdk-dev/web@0.16.1
  - @docs-sdk-dev/core@0.16.1
  - @docs-sdk-dev/reader@0.16.1
  - @docs-sdk-dev/typescript@0.16.1

## 0.16.0

### Minor Changes

- 49b1eba: Keep component behavior and visual styling separate. Standalone document components no longer set the visual layout of the tab indicator or embedded panel. Use Site's `site.theme.cssMode: "none"` to render the same document and keep its controls without loading the SDK's visual theme, including styles for lazily enhanced widgets. The default Islands theme remains enabled for ordinary sites.

### Patch Changes

- Updated dependencies [49b1eba]
- Updated dependencies [49b1eba]
  - @docs-sdk-dev/core@0.16.0
  - @docs-sdk-dev/web@0.16.0
  - @docs-sdk-dev/typescript@0.16.0
  - @docs-sdk-dev/reader@0.16.0

## 0.15.1

### Patch Changes

- Updated dependencies [73117ec]
  - @docs-sdk-dev/web@0.15.1
  - @docs-sdk-dev/core@0.15.1
  - @docs-sdk-dev/reader@0.15.1
  - @docs-sdk-dev/typescript@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies
  - @docs-sdk-dev/core@0.15.0
  - @docs-sdk-dev/reader@0.15.0
  - @docs-sdk-dev/web@0.15.0
  - @docs-sdk-dev/typescript@0.15.0

## 0.14.0

### Patch Changes

- @docs-sdk-dev/core@0.14.0
  - @docs-sdk-dev/reader@0.14.0
  - @docs-sdk-dev/typescript@0.14.0
  - @docs-sdk-dev/web@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [ecaf4f3]
  - @docs-sdk-dev/web@0.13.2
  - @docs-sdk-dev/core@0.13.2
  - @docs-sdk-dev/reader@0.13.2
  - @docs-sdk-dev/typescript@0.13.2

## 0.13.1

### Patch Changes

- Keep documentation controls and rendered examples from inheriting unrelated theme styles. Islands page actions and outline states now use the correct theme treatment. Example previews remain isolated by default; set `preview: { theme: "inherit" }` for trusted examples that should use the active documentation theme.
- Updated dependencies
  - @docs-sdk-dev/core@0.13.1
  - @docs-sdk-dev/web@0.13.1
  - @docs-sdk-dev/typescript@0.13.1
  - @docs-sdk-dev/reader@0.13.1

## 0.13.0

### Patch Changes

- @docs-sdk-dev/core@0.13.0
  - @docs-sdk-dev/reader@0.13.0
  - @docs-sdk-dev/typescript@0.13.0
  - @docs-sdk-dev/web@0.13.0

## 0.12.2

### Patch Changes

- @docs-sdk-dev/core@0.12.2
  - @docs-sdk-dev/reader@0.12.2
  - @docs-sdk-dev/typescript@0.12.2
  - @docs-sdk-dev/web@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [aa7e426]
- Updated dependencies
  - @docs-sdk-dev/core@0.12.1
  - @docs-sdk-dev/typescript@0.12.1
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
  - @docs-sdk-dev/typescript@0.12.0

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
  - @docs-sdk-dev/typescript@0.11.0
  - @docs-sdk-dev/web@0.11.0
  - @docs-sdk-dev/reader@0.11.0

## 0.10.0

### Minor Changes

- 33e67b0: Compose Islands navigation from named views, reading choices, links and theme components. Use a palette or a brand color to derive both appearances. Sites using the products preset can list their preference controls in `site.theme.chrome.selectors`.

  Publish a component catalog from public exports with `componentDocs`, or generate token references and downloadable assets with `designSystemDocs`. Configure live examples with preview layouts, isolated styles, shared controls and local framework choices.

### Patch Changes

- fadfc34: Keep navigation in place in the default Solid Site when a theme customizes the document-aware header and mobile drawer selectors. The built-in navigation regions update these slots without rebuilding the page shell. Shell slots still need `staticRegion` when their output is stable across pages.

  Activate TwoSlash through the Site Extension catalog with `docs add twoslash`. The legacy Solid theme entry remains available for existing sites.

- Updated dependencies [33e67b0]
- Updated dependencies [830cda9]
  - @docs-sdk-dev/core@0.10.0
  - @docs-sdk-dev/web@0.10.0
  - @docs-sdk-dev/typescript@0.10.0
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
  - @docs-sdk-dev/typescript@0.9.0

## 0.8.1

### Patch Changes

- Updated dependencies [7869d51]
  - @docs-sdk-dev/web@0.8.1
  - @docs-sdk-dev/core@0.8.1
  - @docs-sdk-dev/reader@0.8.1
  - @docs-sdk-dev/typescript@0.8.1

## 0.8.0

### Minor Changes

- 1d455b8: Compose Site navigation and edition controls in theme slots. Named header and sidebar views appear in their declared regions. The default theme leaves undeclared navigation and edition controls empty. The sidebar and products presets provide opt-in layouts for authored sites.

### Patch Changes

- 1d455b8: Use the native Dimension picker with the shared theme styling for documents with multiple same-language versions. Show language switches for available translations of the current version, with navigable links before hydration. Solid Dimension pickers accept a leading element, popup styling and an initial open state.
- Updated dependencies [1d455b8]
  - @docs-sdk-dev/core@0.8.0
  - @docs-sdk-dev/web@0.8.0
  - @docs-sdk-dev/typescript@0.8.0
  - @docs-sdk-dev/reader@0.8.0

## 0.7.1

### Patch Changes

- 2003ce5: Align Callout icons and titles, normalize body spacing, and distinguish variants with icons while keeping the existing neutral theme surface.
- Updated dependencies [2003ce5]
  - @docs-sdk-dev/core@0.7.1
  - @docs-sdk-dev/web@0.7.1
  - @docs-sdk-dev/typescript@0.7.1
  - @docs-sdk-dev/reader@0.7.1

## 0.7.0

### Patch Changes

- Updated dependencies [8828dcc]
- Updated dependencies [4f1136d]
- Updated dependencies [81c3f6a]
  - @docs-sdk-dev/core@0.7.0
  - @docs-sdk-dev/web@0.7.0
  - @docs-sdk-dev/typescript@0.7.0
  - @docs-sdk-dev/reader@0.7.0

## 0.6.0

### Minor Changes

- Import `Callout` from `@docs-sdk-dev/solid/content/callout` to render a native Solid callout without loading the full content part bundle.

### Patch Changes

- Updated dependencies
- Updated dependencies [9b896bd]
- Updated dependencies [e059914]
  - @docs-sdk-dev/core@0.6.0
  - @docs-sdk-dev/web@0.6.0
  - @docs-sdk-dev/reader@0.6.0
  - @docs-sdk-dev/typescript@0.6.0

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
  - @docs-sdk-dev/typescript@0.5.0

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
- 5aa76e8: Consume pinned documentation independently of the Site and compiler, resolve public exports and third-party guides against installed software, and review upgrade evidence. Docs MCP now exposes Context and Check by default. Start it with `--advanced` to retain full operation discovery.
- 9b63393: Add opt-in documentation event contracts and shared web behavior bindings. Review semantic impact and contract evidence against a retained, pinned publication with `docs review`.
- 7405205: Add composable React document and content parts with dedicated server and client entry points. Share reading, feedback, semantic outline, navigation, search, dimensions and theme behaviors across native Web hosts. Next.js request views expose a filtered server runtime, and the React starter serves published resource assets. Verify the framework contract with independently installed Solid, React and Next.js packages.
- 208ba42: Publish selected documentation targets, consume named navigation and semantic outlines through Reader, and build host-specific Solid experiences with typed server renderers and explicit island activation. Register portable content, facts, examples and validated operations through project configuration.

  Import complete Markdown exports from hosted legacy pages with `legacyPages` and `projectionFormat: "document"`. Relative links resolve against the original page URL, and published evidence tracks both source revisions.

  Register scope-aware native previews with portable Markdown and exact source views. Custom hosts can choose native hydration, manual activation, a shadow root or a separately hosted preview with a scoped context channel.

- e524a93: Add `imageZoomTheme` from `@docs-sdk-dev/solid/image-zoom`, an opt-in plugin that lets readers open content images enlarged in a dialog with the pointer or keyboard. Focus returns to the image when it closes. Images inside links keep their link, and pages without JavaScript are unchanged.
- a767060: MDX pages can use project components declared with `defineComponent` in `docs.config.ts`. Each component takes literal props checked against its declaration and has a required Markdown projection. Published Markdown, search, `llms-full.txt` and agents read that projection. An optional Solid `web` module replaces the projection on the site as an island, once it is near the viewport. Readers without JavaScript keep the projection. Editing a projection recompiles the pages that use it, including in `docs dev`.
- 76c559b: Share document and interaction infrastructure across native hosts. Site owns its Solid build and servers, and CLI owns the `docs` executable. Install CLI alongside Site to keep using `docs` or the compatibility `docs-site` command. Existing Site Solid adapter exports forward to Site. The new React and Next.js starters use the same compiler, configuration and Reader contracts.
- 002e0ec: API reference pages get a web-only Try it panel when an operation has an absolute http(s) server. Readers fill in parameters, credentials and the JSON or text body, send the request from their browser and see the status, headers and body. Credentials stay in memory. Markdown, search and agent output are unchanged; the Overview records an `info` projection loss. Turn it off with `apiReference({ tryIt: false })`. Template fragments can carry a web-only `widget` that the Site mounts by name.
- da7af3b: Page actions are available as an opt-in theme plugin. Compose `pageActionsTheme` from `@docs-sdk-dev/solid/page-actions` into a project theme, and import its stylesheet. Each page then offers Copy page, which copies the published Markdown, and Open in ChatGPT or Claude, which asks the assistant to read it from the site's URL. The default theme offers none. Enabled actions appear below the article title by default. Set `placement: "outline"` to add them to the default Site theme’s existing desktop outline actions. Pages with access rules offer no actions. A theme that overrides only `ArticleHeader` now keeps soft navigation. Native hosts can use `pageActions` and `copyPageMarkdown` from `@docs-sdk-dev/web/page-actions`.
- b9cb60c: Start a project with `docs init`, serve a directory of Markdown, and compose documentation, knowledge base, changelog, component, SDK and API presets. Preview registry resources and copy theme, layout, component renderers or page rendering into project-owned sources. Run an isolated build and evaluate its captured output while a development server remains active.

  Publish a changelog and RSS from immutable Git history, and opt into a dedicated experimental WebMCP tool page with static Markdown links.

  Development builds reuse verified deterministic source extractions across snapshots. TypeScript components and OpenAPI participate with data-only options. Custom source adapters can declare the same tracked-input contract.

  Registered computed value references support portable JSON arguments across Markdown, MDX, native content and typed templates. Published dependency receipts retain parameterized and nested reads.

  Site config and Solid theme modules share full theme composition through `defineTheme`. Use `defineTokens` for visual presets. Existing token and Solid theme call sites remain compatible.

  Edition and preference axes can be declared together using `defineDimensions`. Published preferences use the existing Reader policy without multiplying document identities.
  Publish documentation from locked Notion, Sanity and Contentful response snapshots with optional source adapters. Preserve upstream records as semantic facts and read generated articles offline.

- c298bd5: A project component can render with React: set `framework: "react"` next to `web`. The site compiles that module, and the local modules it imports, with React's JSX runtime. It mounts the component as an island with `react-dom` from the project, passing the compiled children. React loads only on pages that use a React component. Component modules now also build from the captured project snapshot, as examples do.
- e7cf731: Remove the framework-solid compatibility workspace. Solid application hosts can replace `@docs-sdk-dev/framework-solid` with `@docs-sdk-dev/solid` in dependencies, JavaScript imports and stylesheet imports. The subpaths are the same.
- 3998d7c: Declare edition and preference dimensions at project, semantic scope or logical document level. Inspect sparse availability and fallback reasons in Reader, the CLI and MCP. Site controls and bound content use the same qualified selections.
- 76936cd: Mark matched query words in site search results with `<mark>`, using the ranking's rules (function words, camelCase parts, prefixes of four or more letters), through the new Core `matchedRanges`. Let readers narrow site search results by top-level section and by page `tags` frontmatter. The filters ride in the static index manifest, so they add no request, and sites without tags store none. `search.json`, `docs search` and `docs eval` are unchanged.
- 9a771a2: Share Solid page layouts between a static Site and an embedded application. Installed theme modules can place document regions, ship CSS and opt into a separate browser enhancement. Hosts can scope the same resolved theme tokens to an embedded panel.

  Export the default Site shell as `uiSdkTheme` and an opt-in responsive layout stylesheet for embedded applications.

- f11050e: Add `twoslashTheme` from `@docs-sdk-dev/solid/twoslash`, an opt-in plugin that shows TypeScript types in code blocks whose fence says `twoslash`. Twoslash checks each marked block at build time through `createTwoslashAnnotator` from `@docs-sdk-dev/typescript/twoslash`: readers see each identifier's type on hover, `// ^?` queries and declared `// @errors` under their line, and a block with an undeclared error fails the build with `DOCS_TWOSLASH`. Copying leaves the types out. Themes can supply other annotators through `annotateCode`. The default theme is unchanged.
- 2933ec2: Discover TypeScript and TSX documents alongside Markdown, MDX and structured JSON. Publish typed semantic content through the existing compiler and Reader. Render native Solid or React views, combine them with a canonical semantic body, and use server and client components in Next.js App Router. A View can also present an existing authored file while retaining its document identity and portable output.
- 4d9c955: Add `verifiedExamplesTheme` from `@docs-sdk-dev/solid/verified-examples`, an opt-in plugin. It shows a badge after each example whose recorded checks passed, naming the checks and the exact software versions. Its `show` option can also flag failed or stale checks. Builds pass each page's recorded example verification to themes, and an `ExampleStatus` theme hook renders after each example. The default theme shows nothing.
- 645b64c: A project component can render with Vue or Svelte: set `framework: "vue"` with a `.vue` single-file component, or `framework: "svelte"` with a Svelte 5 `.svelte` component. The site loads `@vitejs/plugin-vue` or `@sveltejs/vite-plugin-svelte` from the project only when a page uses such a component, and names the packages to install when they are missing. Islands receive the props and the compiled children, as the default slot in Vue and the `children` snippet in Svelte, and unmount on soft navigation. Each framework accepts only its own `web` files, and the web build cache records the installed compiler plugins. Sites without Vue or Svelte components ship no Vue or Svelte code.

### Patch Changes

- 8291930: Align the built-in example frame and controls with UI SDK. Choose a source file from the code toolbar and copy the active file. Use shared popup styles in the default theme and native host layouts.

  Match UI SDK documentation styling for cards, callouts, status badges, steps, file trees, and API and property references.

- 725bbef: Keep an embedded document's active outline link in sync when its scroll container resizes, content loads, or heading identifiers change.
- 9a695da: Reduce Docs Site startup downloads with smaller fonts, compact built-in CSS, and on-demand search controls. Keep the query, focus, and selection while the search controls load, and avoid fetching unused result documents for common queries.
- 6cd2667: Make example traces opt-in, place Reset in the preview toolbar, and keep inline property selectors and trace focus indicators inside their surfaces.
- Ship the runtime helpers required by the packaged ESM entries. Solid's SSR and browser source maps now trace directly to the authored TSX.
- 710a298: Install a product Skill for Docs Site, Docs Framework or Docs SDK. The Site Skill includes source-specific migration guidance. The website generates product and framework Quickstart prompts from shared Context and templates, and the creator includes project-level Agent guidance. Reader and framework packages ship scoped, version-matched manuals.
- 218c4f1: Add the opt-in banner, page actions, image zoom and Ask AI plugins to React and Next hosts: `bannerTheme`, `pageActionsTheme`, `imageZoomTheme` and `askAiTheme` from `@docs-sdk-dev/react/banner`, `/page-actions`, `/image-zoom` and `/ask-ai`, with matching stylesheets. They take the Solid plugins' options and render the same markup. Their browser behavior and styles now live in `@docs-sdk-dev/web` (`mountBanner`, `mountImageZoom`, `mountAskAi` and the shared `banner.css`, `page-actions.css`, `image-zoom.css` and `ask-ai.css`), which the Solid plugins and Site assets now use too. `@docs-sdk-dev/react/theme` exports `composeThemes`. The default themes are unchanged.
- 152e620: Show verified example badges in React and Next hosts with `verifiedExamplesTheme` from `@docs-sdk-dev/react/verified-examples` and `@docs-sdk-dev/react/verified-examples.css`. A Web publication now records each example's verification on the artifact that shows it (`Artifact.exampleVerifications`), so React renders a theme's `ExampleStatus` after the example, as the Site does, without the semantic index. The badge text and styles now live in `@docs-sdk-dev/web/verified-examples`, which the Solid plugin uses too.
- 56934a2: Pass the caller's abort signal to host search backends and stop an abandoned search before ranking or returning results.
- df06531: A section's own URL, such as `/components/`, now redirects to its first page in the default edition instead of returning 404. `scopeRootRedirects` in Core computes these redirects for other publishers. On the default theme, a page shorter than the screen no longer lets the sidebar cover the footer.
- ff39d12: Use the UI SDK documentation site’s square surfaces for cards, code blocks, property references and related controls. Share code frame styles between native components and authored content.
- 83600b5: Twoslash types now work in React and Next hosts, and keyboard readers can reach them.

  - Pass `annotateCode: createTwoslashAnnotator()` to Next's `buildPublication`, `buildNext` and `devNext`, or to `writeWebPublication`. The publication stores each `twoslash` block's types on its artifact as `codeAnnotations`, and the React renderer shows them without running TypeScript on the server. Import `@docs-sdk-dev/react/twoslash.css` for their styles.
  - Tab moves to the first typed identifier in a block, and the arrow keys, Home and End move between identifiers. The focused identifier shows its type and is described by the tooltip. The tooltip comes from `mountCodeTypes` in `@docs-sdk-dev/web/code-types`, shared by Site and React.
  - Annotated blocks keep their line numbers, and the lines that show a type or error under a code line leave the gutter empty.
  - The annotation types (`CodeAnnotations`, `CodeAnnotator`) now come from `@docs-sdk-dev/core`. `@docs-sdk-dev/web/code-block` still exports them, along with `annotatedCodeLines`. The Twoslash stylesheet moves to `@docs-sdk-dev/web/twoslash.css`, and `@docs-sdk-dev/solid/twoslash.css` imports it.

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
- Updated dependencies [883d920]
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
  - @docs-sdk-dev/typescript@0.4.0

## 0.3.0

### Minor Changes

- 891099b: Configure semantic tokens, presets, appearance, density and contrast through site.theme. Solid adds ArticleHeader and Pagination slots. Site CSS now extends the bundled theme. Set site.theme.cssMode to "replace" to retain the previous replacement behavior.

### Patch Changes

- 8a4c159: Preserve authored accordion fragment IDs, check links to them, and reveal the linked answers when navigating a site. Match Fumadocs single-open behavior when the group omits its type.
- 380b120: Allow sites to opt into automatic sidebar sizing. The full directory switches to windowed navigation above 100 distinct pages, counting editions together.
- 7aa1b54: Use captured dotenv files for Vite builds and cache lookups when a project snapshot supplies the build inputs. Replaying a snapshot keeps its environment even after the live dotenv files change.
- e536868: Preserve a custom navigation summary's inline content, accessible name and description when enhancing the mobile menu or a folder.
- e0ee3b8: Invalidate cached web bundles when a nested CSS import or a referenced stylesheet asset changes.
- 2899399: Build project stylesheets from captured source bytes, including nested imports and CSS asset URLs, and record their revisions for impact analysis.
- e9be9ea: Expose the scope breadcrumb path as a portable navigation primitive and reuse it in the Fumadocs theme.
- f107d7e: Publish theme stylesheets and their referenced assets with the static site, including sites deployed under a subpath.
- 37281db: Publish literal MDX Audio and Video components with native players and Markdown links. Accept site-owned media paths in portable content, validate local media files during publication, and preserve the links under a site mount.
- f629feb: Add a language filter to browser search on multilingual sites. Switching reruns the current query against the selected language’s index while preserving the other edition dimensions.
- ecfab36: Bound large sibling folder and section lists when using window navigation. Readers can still reach each section and folder through static links.
- Updated dependencies [8a4c159]
- Updated dependencies [8fc3021]
- Updated dependencies [cd5cfcc]
- Updated dependencies [5a45639]
- Updated dependencies [44ae069]
- Updated dependencies [abe6130]
- Updated dependencies [548eb61]
- Updated dependencies [cbdfba7]
- Updated dependencies [0b6b73b]
- Updated dependencies [1643cf6]
- Updated dependencies [89d1499]
- Updated dependencies [06f69da]
- Updated dependencies [8f5256f]
- Updated dependencies [8c7c97b]
- Updated dependencies [2b9c2f0]
- Updated dependencies [118ddd6]
- Updated dependencies [caee211]
- Updated dependencies [82b4ab6]
- Updated dependencies [a466831]
- Updated dependencies [e965b1e]
- Updated dependencies [bcd834b]
- Updated dependencies [99e9c6b]
- Updated dependencies [34ae7ec]
- Updated dependencies [e432d18]
- Updated dependencies [2ae7ad2]
- Updated dependencies [e053846]
- Updated dependencies [b25af07]
- Updated dependencies [55dd7e3]
- Updated dependencies [6171a23]
- Updated dependencies [4b236fc]
- Updated dependencies [1331489]
- Updated dependencies [3359961]
- Updated dependencies [39891c6]
- Updated dependencies [a78d28a]
- Updated dependencies [e9be9ea]
- Updated dependencies [94fa010]
- Updated dependencies [37281db]
- Updated dependencies [96c5e76]
- Updated dependencies [70953b2]
- Updated dependencies [891099b]
- Updated dependencies [a3d88d9]
- Updated dependencies [37a85a4]
- Updated dependencies [b4c5124]
- Updated dependencies [3e6c114]
  - @docs-sdk-dev/core@0.3.0
  - @docs-sdk-dev/typescript@0.3.0
  - @docs-sdk-dev/framework-solid@0.3.0

## 0.2.0

### Patch Changes

- 23cc22d: Build direct project asset imports from captured bytes. Preserve Vite's inline and no-inline choices in static themes and browser examples.
- 590baa2: Build project JavaScript and TypeScript theme and example modules from captured source text. Validate cached bundles against the captured module revisions and diagnose undeclared local module imports in scoped builds.
- fe18e24: Use project snapshot contents for JSON imports and raw text imports in static themes and browser examples. Document the supported imports in the installed guide.
- 92ad88f: Build explicit project URL imports from captured bytes. Publish emitted assets used by a server-rendered theme and retain project-relative asset names in the client manifest.
- 69c73cb: Resolve extensionless local theme and example imports from captured files in Vite extension order, including directory indexes. Invalidate cached bundles when a higher-priority file appears.
- 780fa5f: Resolve local JavaScript output names to the TypeScript inputs present in a captured project. Invalidate the web cache when an exact JavaScript file or a preferred TypeScript source appears. Preserve CommonJS exports from CTS modules in themes and examples.
- 0218d04: Resolve captured theme and example entry points and exact local imports from the snapshot after their source files move. Keep temporary staging paths out of the renderer identity.
- 672633a: Record captured web dependencies and resolution candidates in the publication so impact reports can detect changes to theme and example inputs across builds.
- 95bba61: Expose the optional UI SDK section search used by Docs Site and embedded Solid apps. Report legacy configuration during validation and allow explicit root definitions to override discovered collections and providers.
- Updated dependencies [672633a]
- Updated dependencies [5fff745]
- Updated dependencies [95bba61]
- Updated dependencies [0b12cdf]
  - @docs-sdk-dev/core@0.2.0
  - @docs-sdk-dev/framework-solid@0.2.0
  - @docs-sdk-dev/typescript@0.2.0

## 0.1.0

### Minor Changes

- 7be89c8: Use locale-aware CJK word segmentation for Agent retrieval and static Site search, preserving original result labels.
- 8e2516c: Support configuration-free Markdown sites and typed root configuration with automatic collection and provider discovery. Add Docs Site and headless Solid integration entry points, query-backed placements and UI SDK appearance and clipboard actions.
- e025bc4: Render Mermaid fences on diagram pages when the site's project supplies Mermaid. Preserve the authored source for Markdown, offline script failures and readers with JavaScript disabled.
- 4643467: Render semantic accordions as native HTML disclosures with keyboard interaction and single-open groups, while retaining all answers in Markdown.
- 4d56b57: Render display TeX fences as static MathML. Only sites containing math fences include the equation renderer in their server build.

### Patch Changes

- 8588bd8: Let readers select light, dark or system appearance in the default site footer, retaining their choice across pages.
- db20b4c: Keep long documentation menus scrollable within the viewport so readers can reach later links without moving the article.
- af1e42e: Progressively enhance semantic MDX Tabs with keyboard navigation while preserving the complete static HTML and Markdown editions.
- 1c00b27: Publish a static site under the pathname in site.url. Navigation, search, example chunks, redirects, Markdown artifacts and canonical URLs follow the deployment prefix.
- b0937b0: Compose server-rendered document regions with a project-owned Solid theme, including default region content and the active navigation model.
- f05680f: Invalidate cached builds when the effective public Vite environment, Node runtime or bundled installed module bytes change.
- 3dc358a: Add an optional windowed Site sidebar for large folders. Static links keep every page reachable and bound the sibling links repeated on each page.
- Updated dependencies [dfe0535]
- Updated dependencies [b9dc223]
- Updated dependencies [ac981b1]
- Updated dependencies [5d81dc2]
- Updated dependencies [c8113f4]
- Updated dependencies [9eebce2]
- Updated dependencies [662314f]
- Updated dependencies [2ef8f36]
- Updated dependencies [7be89c8]
- Updated dependencies [3ea9382]
- Updated dependencies [c46cee0]
- Updated dependencies [78e3181]
- Updated dependencies [652ccfb]
- Updated dependencies [6b6e74b]
- Updated dependencies [6bae494]
- Updated dependencies [a231a18]
- Updated dependencies [97c9672]
- Updated dependencies [8e2516c]
- Updated dependencies [d3eabc5]
- Updated dependencies [4676033]
- Updated dependencies [ea6bdbb]
- Updated dependencies [73d0270]
- Updated dependencies [b338471]
- Updated dependencies [27aef02]
- Updated dependencies [0da35b3]
- Updated dependencies [58a859b]
- Updated dependencies [ca9ed9a]
- Updated dependencies [71ae6c5]
- Updated dependencies [c23a62b]
- Updated dependencies [123e693]
- Updated dependencies [5706c96]
- Updated dependencies [ca6cf6c]
- Updated dependencies [0a130b8]
- Updated dependencies [9310c61]
- Updated dependencies [7720706]
- Updated dependencies [d717d55]
- Updated dependencies [24e0789]
- Updated dependencies [ea359a7]
- Updated dependencies [db58dd9]
- Updated dependencies [38d0cd6]
- Updated dependencies [fb7c12b]
- Updated dependencies [6a9a005]
- Updated dependencies [18141fe]
- Updated dependencies [c03a26a]
- Updated dependencies [5273bce]
- Updated dependencies [79c42d9]
- Updated dependencies [7103a73]
- Updated dependencies [66aafa0]
- Updated dependencies [209ec84]
- Updated dependencies [f6c101e]
- Updated dependencies [ab601e0]
- Updated dependencies [5b432e9]
- Updated dependencies [aaed196]
- Updated dependencies [c07f223]
- Updated dependencies [f35ca59]
- Updated dependencies [e7240b9]
- Updated dependencies [0759d75]
- Updated dependencies [da8cc0a]
- Updated dependencies [d4d9626]
- Updated dependencies [1db7205]
- Updated dependencies [64f633c]
- Updated dependencies [44e797f]
- Updated dependencies [1223961]
- Updated dependencies [0aa706b]
- Updated dependencies [94cc560]
- Updated dependencies [07975c7]
- Updated dependencies [5a7e252]
- Updated dependencies [65c5458]
- Updated dependencies [78e3181]
- Updated dependencies [e90b8f5]
- Updated dependencies [4643467]
- Updated dependencies [a32128f]
- Updated dependencies [6313c63]
- Updated dependencies [935fd14]
- Updated dependencies [af1e42e]
- Updated dependencies [1c00b27]
- Updated dependencies [4a6fe63]
- Updated dependencies [e60ae37]
- Updated dependencies [aaff75a]
- Updated dependencies [a713974]
- Updated dependencies [334fcc9]
- Updated dependencies [c62143b]
- Updated dependencies [8fbac4a]
- Updated dependencies [f57a2c1]
- Updated dependencies [97a8995]
  - @docs-sdk-dev/core@0.1.0
  - @docs-sdk-dev/typescript@0.1.0
  - @docs-sdk-dev/framework-solid@0.1.0

## 0.0.3

### Patch Changes

- Publish the Docs SDK packages from GitHub Actions using npm Trusted Publishing.
- Updated dependencies
  - @docs-sdk-dev/core@0.0.3
  - @docs-sdk-dev/typescript@0.0.3
