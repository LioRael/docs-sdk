# @docs-sdk-dev/core

## 0.21.4

### Patch Changes

- @docs-sdk-dev/reader@0.21.4

## 0.21.3

### Patch Changes

- @docs-sdk-dev/reader@0.21.3

## 0.21.2

### Patch Changes

- 33e1447: Keep native file trees usable while a preview loads and distinguish empty folders from files. Add an optional `share` page action for copying public page links. Code annotators can now attach overlapping `notes` to ranges without changing copied text or hiding diagnostics.
- @docs-sdk-dev/reader@0.21.2

## 0.21.1

### Patch Changes

- 72bab69: Open nested file lists with the keyboard even without JavaScript. Folder disclosures respect `defaultOpen`, and file and folder icons follow the directory hierarchy. Link cards place descriptions below their titles and stack in narrow containers. Markdown exports retain the full file tree, links and descriptions.
- @docs-sdk-dev/reader@0.21.1

## 0.21.0

### Minor Changes

- 8d5c402: Resume reading in an embedded pane with an optional storage key. Retry a failed reference preview or feedback submission in place, and optionally lock a successful answer. Use the dev flag on PackageInstall to add development dependencies. Generated commands copy without a trailing newline, and CodeGroup shows each filename once.

### Patch Changes

- @docs-sdk-dev/reader@0.21.0

## 0.20.2

### Patch Changes

- @docs-sdk-dev/reader@0.20.2

## 0.20.1

### Patch Changes

- @docs-sdk-dev/reader@0.20.1

## 0.20.0

### Patch Changes

- @docs-sdk-dev/reader@0.20.0

## 0.19.0

### Minor Changes

- 62c4299: Customize the Reference theme on Solid and React sites with grouped modules, symbol counts, branded navigation, guide and change pages, and an optional symbol search index. Readers can switch modules on mobile and keep their place in long API pages. Mixed sites with `referenceScopes` now show a Guides and API switcher for editions with both kinds of content. Choose a classic or Islands frame with referenceStyle. The guideSidebar option controls a guide-only directory that appears automatically for multiple guides. Both sections share the Islands tables and search dialog. SectionSearch can opt into suggestions with searchOnEmpty.

### Patch Changes

- @docs-sdk-dev/reader@0.19.0

## 0.18.0

### Minor Changes

- 6fc982b: Match a local project to a guide with `docs connect --adapt` or `ProjectGuidePicker`. Use `@docs-sdk-dev/core/adaptive` to check installed versions, handle ambiguous selectors and offer package-manager-specific commands for your own guides.
- 6fc982b: Build multi-page Markdown tutorials with live previews, per-step feedback, opt-in local progress and downloads for `docs verify-guide`. Use `docsStarterManifest` to match a downloadable project to the CLI release. Activated islands can replace code examples even when their copy icons use SVG masks.
- e97d727: Browse API documentation in a three-column Reference layout on Solid and React Sites. Set `site.theme.preset` to `"reference"` or select document scopes with `site.theme.referenceScopes`. The filterable index uses the article's existing anchors, follows scrolling and collapses on narrow screens.

  Site preview now closes idle browser preconnections on shutdown so that Node 22 can finish serving a preview without waiting for a request that may never arrive.

### Patch Changes

- 6fc982b: Run `docs studio` to open your local site with Studio in the DevTools toolbar. Projects with the private inline editor enter Edit mode on an authored page. Preview unsaved edits at desktop, tablet and phone widths, compare with the saved page, or keep the preview beside the editor. The panel follows the language of English and Simplified Chinese pages. Source previews show the diff while project checks run. Archiving checks links and keeps a restorable copy.

  Recover drafts in the same browser and resolve conflicting edits before saving. Use Page settings to change metadata, layout and supported MDX components in context. Edit existing links, dimension selectors and navigation views from their on-page menus.

  Review affected passages, examples and API references directly on the page. Check translations together and confirm each one independently. Use `docs autopilot references` and `docs autopilot acknowledge` to inspect or undo local decisions. Studio can suggest a draft note for a newly added optional parameter. Inspect checked proposals before applying or reverting them.

- @docs-sdk-dev/reader@0.18.0

## 0.17.0

### Minor Changes

- 27bbdd4: Render bound `Value` references as explicit inline code, including values in included content.

### Patch Changes

- @docs-sdk-dev/reader@0.17.0

## 0.16.1

### Patch Changes

- @docs-sdk-dev/reader@0.16.1

## 0.16.0

### Minor Changes

- 49b1eba: Keep component behavior and visual styling separate. Standalone document components no longer set the visual layout of the tab indicator or embedded panel. Use Site's `site.theme.cssMode: "none"` to render the same document and keep its controls without loading the SDK's visual theme, including styles for lazily enhanced widgets. The default Islands theme remains enabled for ordinary sites.

### Patch Changes

- @docs-sdk-dev/reader@0.16.0

## 0.15.1

### Patch Changes

- @docs-sdk-dev/reader@0.15.1

## 0.15.0

### Minor Changes

- Let Include inherit the surrounding document dimensions or override individual axes for one nested reference. Compose Markdown, fenced code, Includes, and interactive components inside Tabs, Accordions, and Callouts.

  Align React and Solid Site dimension controls, reclaim space for empty setup controls, and keep the React/Next Islands frame inset evenly at both viewport edges.

### Patch Changes

- Updated dependencies
  - @docs-sdk-dev/reader@0.15.0

## 0.14.0

### Patch Changes

- @docs-sdk-dev/reader@0.14.0

## 0.13.2

### Patch Changes

- @docs-sdk-dev/reader@0.13.2

## 0.13.1

### Patch Changes

- Keep documentation controls and rendered examples from inheriting unrelated theme styles. Islands page actions and outline states now use the correct theme treatment. Example previews remain isolated by default; set `preview: { theme: "inherit" }` for trusted examples that should use the active documentation theme.
- @docs-sdk-dev/reader@0.13.1

## 0.13.0

### Patch Changes

- @docs-sdk-dev/reader@0.13.0

## 0.12.2

### Patch Changes

- @docs-sdk-dev/reader@0.12.2

## 0.12.1

### Patch Changes

- aa7e426: Type the unused input side of Standard Schema and portable schema parameters as `unknown` instead of `any`. Every schema accepted before is still accepted, and `InputOf` and `OutputOf` infer the same types.
- Reuse Markdown projections across page compilers, keep equivalent heading and search evidence instead of parsing sections twice, and serialize each semantic entity's data once.
- @docs-sdk-dev/reader@0.12.1

## 0.12.0

### Minor Changes

- 0b88018: Show related links, properties and source details through document presentation items. Declare `links` in frontmatter to get compact link buttons under the title. Move, reorder, restyle or hide any item by its stable ID with `presentation.items` in a page, `_meta.json`, a template or `site.theme.presentation`, and register custom renderers in a theme. Moving an item changes only the Web layout: Markdown, Reader and agent output keep the content. The Islands outline column now shows its table of contents, supplemental items and page actions in that order, and the `outline.after` slot sits before the actions. Skill pages show their references and source beside the outline. Add `configurationDocs()` and `environmentDocs()` presets that publish reference pages from a JSON Schema or a `.env.example` file without reading real environment files.

### Patch Changes

- Updated dependencies [0b88018]
  - @docs-sdk-dev/reader@0.12.0

## 0.11.0

### Minor Changes

- aa1b0e9: Compose navigation from named views, publish framework editions of component references, embed preview workspaces and read design tokens from CSS and trusted modules. Use `site.theme.palette: "green"` to select the original Islands colors. React Site users should list global reading preferences in `site.theme.chrome.selectors`.
- 1ddfc28: Support the optional local authoring integration in Site without loading it in production or requiring it at installation. The editor remains private and is not included in this npm release.
- 9575a70: Share region planning and preview controls across React Site and Solid Site. Register custom navigation actions through the theme, document typed Vue and Svelte entry points alongside React and Solid, and import grouped design tokens with local references.

  Pass the components option through docs init for either Site renderer.

- b4b3422: Publish standard Agent Skills with `skillDocs()` from `@docs-sdk-dev/core/presets`. Each `SKILL.md` becomes a page with its install command, original instructions, references and source, local or pinned from a Git source. Skill text is displayed literally. `docs diagnostics` now also reports warnings from Sources that only Collections read.
- 19973a4: Use Slate as the default palette for the Islands theme. Projects can still select a palette, set brand colors, or override individual tokens. The official Docs SDK site keeps its green theme.

### Patch Changes

- @docs-sdk-dev/reader@0.11.0

## 0.10.0

### Minor Changes

- 33e67b0: Compose Islands navigation from named views, reading choices, links and theme components. Use a palette or a brand color to derive both appearances. Sites using the products preset can list their preference controls in `site.theme.chrome.selectors`.

  Publish a component catalog from public exports with `componentDocs`, or generate token references and downloadable assets with `designSystemDocs`. Configure live examples with preview layouts, isolated styles, shared controls and local framework choices.

### Patch Changes

- @docs-sdk-dev/reader@0.10.0

## 0.9.0

### Minor Changes

- 7d36b03: Match guides to a local project, compare installed documentation releases, look up diagnostic codes and review aggregate feedback. Verify trusted tutorials and shared interactions across framework examples. Release tarballs now expose a version-pinned setup guide.

  Set `CHOKIDAR_USEPOLLING=true` for environments that silently drop watch events.

### Patch Changes

- 8ddf986: Use the exported `ManifestDocument` type to avoid repeating document declarations. Reduce memory use during semantic indexing and syntax highlighting, and check cached Site inputs in bounded batches.

  Reuse link destinations when updating navigation, load search controls while the dialog opens, and preserve collection vocabulary when searching a subset of the index.

- 727f242: Speed up the first page in SSR development by compiling requested routes and their dependencies on demand. Reuse TypeScript declaration extraction across restarts and defer code highlighting until render. Requesting a whole-site index or saving an edit still runs a full build.
- cb838aa: Speed up page discovery, navigation ordering, search indexing and TypeScript reference extraction. Builds reuse Markdown projections across pages while keeping relative links specific to each dynamic route.

  Keep navigation text stable while Inter loads on devices with a local copy. Plain Islands sites omit unused Geist font files.

  Reduce the published manifest, code highlighting markup and browser label payloads. The Site package ships compact Workbench and DevTools clients without their duplicate build inputs.

- Updated dependencies [8ddf986]
- Updated dependencies [73bc643]
- Updated dependencies [cb838aa]
- Updated dependencies [fa2873d]
  - @docs-sdk-dev/reader@0.9.0

## 0.8.1

### Patch Changes

- @docs-sdk-dev/reader@0.8.1

## 0.8.0

### Minor Changes

- 1d455b8: Compose Site navigation and edition controls in theme slots. Named header and sidebar views appear in their declared regions. The default theme leaves undeclared navigation and edition controls empty. The sidebar and products presets provide opt-in layouts for authored sites.

### Patch Changes

- @docs-sdk-dev/reader@0.8.0

## 0.7.1

### Patch Changes

- 2003ce5: Align Callout icons and titles, normalize body spacing, and distinguish variants with icons while keeping the existing neutral theme surface.
- @docs-sdk-dev/reader@0.7.1

## 0.7.0

### Patch Changes

- 8828dcc: Allow a project to opt in to a native parser for plain Markdown builds. Reuse heading and search evidence when reopening a verified compiled-page cache, and reduce static search and code-highlight markup without changing rendered content.
- 4f1136d: Preserve the result of a documentation operation when recording its audit log fails.
- @docs-sdk-dev/reader@0.7.0

## 0.6.0

### Minor Changes

- Use a shared card for static publications when one is available, and render built-in automatic Open Graph images on demand on the Node Site host. If your static deployment needs a generated card for each page, set `mode: "static"` in the image generation descriptor.

  Reuse identical heading slices and shared syntax colors in static output. Custom code palettes continue to use their own colors.

- e059914: Remove `defineView` from `@docs-sdk-dev/core/authoring` and `@docs-sdk-dev/reader/collection`. Use `defineSourceView` to query Source records and `defineDocumentView` to place a query over published documents. Compose document bodies with an Include in an authored document, or pass a `ContentView` from `@docs-sdk-dev/reader` to `docs.compose(view)`. Headless hosts that supply records under a source name use `defineQueryView` from `@docs-sdk-dev/reader/collection`.

  Remove the legacy `provider` value reference, `value.provider(...)` and `values.providers`. Register trusted calculations in `values.computed` and read them with `{{compute.name}}` or `value.compute(name)`. The trusted computation type is now `ValueComputation`.

### Patch Changes

- Updated dependencies [e059914]
  - @docs-sdk-dev/reader@0.6.0

## 0.5.0

### Minor Changes

- 9d3c2cf: Compose documents with typed Props, isolated State, reactive bindings, and explicit session snapshots. Pinned package exports can opt in to document composition and use controls registered by the consumer. Use `DocumentProp` for fragment and document input declarations and `Arguments` for their values.
- 769aaf6: Add directory and page navigation files, template section companions, captured code regions, and relative media and downloads. Generate project types at the same path across documentation hosts and expose a composable, opt-in Page Actions component for Solid and React.

  Support request-authorized conditional reading projections across HTML, Markdown and Agent outputs. Load code line styling only where it is used.

  Customize the generated React and Next.js hosts from `site/theme.mjs`. Use `docs guide` for the installed CLI's commands and install the official Skills from the repository.

- da274f9: Publish parent-dependent directory routes and scoped values. Add parameterized relative includes, named theme slots, and request-scoped reading selection for Next.js. Review and apply editable files from a local shadcn registry using `docs add`.

  Remove Integration Recipes and intent resolution from Linker and the `docs context` command. Use named installed documentation exports for context, and continue to verify software and documentation locks independently.

  Use the official documentation and install product Skills with `npx skills@latest add LioRael/docs-sdk`. The CLI package no longer includes copies of the manuals or Skills. The installed `docs guide` command remains available for quick command reference.

### Patch Changes

- Updated dependencies [9d3c2cf]
- Updated dependencies [769aaf6]
  - @docs-sdk-dev/reader@0.5.0

## 0.4.0

### Minor Changes

- 2843c6e: Bind authored tab groups to granted context keys, render code from registered computations and copy the selected command or example source. Static readers receive the selected publication branch.
- 4bd98f2: Write directly under `content/`, share scoped defaults, and mix curated navigation with automatic pages. Preview and apply authoring changes with `docs new`, `docs move`, `docs rename` and `docs fix`. Inspect composition with `docs explain`, generate project declarations with `docs typegen --project`, and discover version-matched guidance with `docs skills`.
- 487e201: **Breaking changes.** Track content derivations through any edition dimension or explicit document and entity references. Use `docs derivations` to find missing and out-of-date editions and acknowledge reviewed inputs. Migrate previously recorded translation revisions from a retained publication to `docs.derivations.json`.

  Themes use `showMetadata` or explicit field selections to display custom metadata. Custom values stay available in manifest and Reader queries, and structured page actions and layout options move to the presentation model.

  Source adapters that supply a native document body declare generated fact evidence under `PageInput.contentDependencies`. The document-level `derivedFrom` field declares tracked revision dependencies.

- 7fe6e16: Persist Context and Dimension choices with a shared runtime across Site, Solid, React, Next.js, and custom hosts. Add scoped preferences, extensible synchronous and asynchronous storage, browser and cookie adapters, version migration, expiration, reset and optional cross-tab synchronization. Preserve edition resolution, URL intent, and Access boundaries.
- c425b90: Discover named Navigation Views from `*.navigation.ts` modules. Use `nav.directory()` to compose published pages and their folder ordering into a named view. Use `fromNavigation()` to publish reading preference values from stable navigation group IDs.

  The default theme resolves English, French and Simplified Chinese labels from the page's language. Override individual keys in `site/labels/<locale>.json`, register reusable packs through an Extension, or supply programmatic `site.labels`. Declare `role: "locale"` when the language edition dimension uses a name other than `locale`.

  The default React and Next.js page shells consume a published products view for product and section navigation, scoped page links, reading preferences and product search. Existing host layouts can use the shared Web navigation and search contracts directly.

- b26ad8f: **Breaking changes.** Declare producers with Source and collections with `from` in the default export of `docs.config.ts`. Use `@docs-sdk-dev/core/authoring` for documents and templates, `@docs-sdk-dev/core/sources` for producer adapters, and `@docs-sdk-dev/core/context` for Context grants and bindings. Activate Site theme layers through extensions. Published dimensions own finite reading choices and bound writes use the registered Dimension identity.

  Replace `docs inspect` with `docs explain` for documents and resources or `docs template inspect` for template bindings. Headless consumers use `@docs-sdk-dev/node/config` and `@docs-sdk-dev/node/git-source`. Source sessions and durable cache stores are available from `@docs-sdk-dev/node/sources`.

- bf8bbb3: Define documentation access policies with an existing host session. Publish public Docs Site pages statically and authorize protected content and assets at request time. Use the same authorized publication with Solid, React and Next.js.
- 8bb10e0: **Breaking changes.** Remove the Solid Site and Workbench forwarding APIs, the Core Reader entry points, and redundant theme constructors. Applications use the standalone Reader, the shared application and runtime contracts, and native framework document experiences. Rebuild publications created before heading offsets were indexed if consumers need heading-level excerpts.
- b8ad126: `docs lsp` serves a language server for Markdown and MDX pages over stdio. While you type, it reports broken site links and fragments, relative file links, MDX without a text projection, component prop errors, frontmatter errors (including the project's `frontmatter` schema) and the page's contract findings. It completes routes, anchors, component names, component props and entity IDs in `references`, shows page, component and entity details on hover, and jumps to the linked page or the component's declaration. It compiles the unsaved page against the saved project, without a site build. `brokenLinks` takes a `check` option to read only some documents' links.
- 5aa76e8: Consume pinned documentation independently of the Site and compiler, resolve public exports and third-party guides against installed software, and review upgrade evidence. Docs MCP now exposes Context and Check by default. Start it with `--advanced` to retain full operation discovery.
- 9b63393: Add opt-in documentation event contracts and shared web behavior bindings. Review semantic impact and contract evidence against a retained, pinned publication with `docs review`.
- b3c7753: Edition URLs can lead with their values. The new, opt-in `urls` setting takes `editions: "values"` for `/fr/v2/cli/install/` or `/v2/cli/install/` (in `dimensions` order), `omitDefaults` to make the short URL of the default version and language canonical, and `redirectPairs` to redirect the previous pairs-style URLs after switching. Without `urls`, URLs are unchanged. Redirects, scope roots (including `/fr/cli/` and `/fr/`), links, the sitemap, switchers and search follow the new routes. The build rejects a value that would also read as a top-level section, a generated directory or another dimension's value, at the page that uses it. `docs migrate fumadocs` accepts Fumadocs i18n (`--locales`, `--default-locale`, `--i18n-parser`, `--hide-locale`). It writes locale editions and proposes the values style, so translated Fumadocs URLs keep working.
- 8518cbd: Read pinned documentation by identity and install location. Generate component pages from local TypeScript exports, override them with authored pages, and bind project templates to Markdown, MDX and native JSON. Publish named exports with `docs module publish`.

  Discover resource variants, review their transformation paths, verify sparse coverage and open the emitted variants from a pinned Reader. Resolve incomparable selectors with explicit priority. Compare a published agent skill with an installed copy before updating local references.

- 7405205: Add composable React document and content parts with dedicated server and client entry points. Share reading, feedback, semantic outline, navigation, search, dimensions and theme behaviors across native Web hosts. Next.js request views expose a filtered server runtime, and the React starter serves published resource assets. Verify the framework contract with independently installed Solid, React and Next.js packages.
- 488f94b: `frontmatter` in `docs.config.ts` checks every page's frontmatter against a Standard Schema, such as Zod, Valibot or ArkType. You can also give a function that picks a schema per page. A page that doesn't match fails with `DOCS_PAGE_INVALID` and the field's line. The validated fields Docs SDK doesn't read, schema defaults included, become the page's `meta`. Core exports `validateFrontmatter` for other hosts.
- 208ba42: Publish selected documentation targets, consume named navigation and semantic outlines through Reader, and build host-specific Solid experiences with typed server renderers and explicit island activation. Register portable content, facts, examples and validated operations through project configuration.

  Import complete Markdown exports from hosted legacy pages with `legacyPages` and `projectionFormat: "document"`. Relative links resolve against the original page URL, and published evidence tracks both source revisions.

  Register scope-aware native previews with portable Markdown and exact source views. Custom hosts can choose native hydration, manual activation, a shadow root or a separately hosted preview with a scoped context channel.

- 8ab9656: Render Site examples inline and expose preview and source tabs when example files are available. Declare source files with `defineExample({ files })`. Examples with declared controls can edit props alongside the live preview.
- dac66db: Schedule published island resources independently of module evaluation and activation. Components and examples can select a preload policy, and hosts can publish dependency plans and compatible server previews.
- f1b0de7: Builds publish `llms-full.txt`: every page's Markdown in navigation order, each after its URL and edition. `llms.txt` links it. `llmsFullText` in Core produces the same file for other publishers.
- a767060: MDX pages can use project components declared with `defineComponent` in `docs.config.ts`. Each component takes literal props checked against its declaration and has a required Markdown projection. Published Markdown, search, `llms-full.txt` and agents read that projection. An optional Solid `web` module replaces the projection on the site as an island, once it is near the viewport. Readers without JavaScript keep the projection. Editing a projection recompiles the pages that use it, including in `docs dev`.
- 5cf352a: Declare semantic blocks or Markdown projections on documentation examples, including discovered and contextual variants. Existing top-level Markdown fallbacks remain supported.
- 16d31cb: Declare type, build and browser render checks on native documentation examples. Run the requested checks for trusted projects with `docs verify-examples --allow-execute`.
- 5700f39: Publish authorized Notion page trees and data sources as native documents. Live sources recheck access on each build, and revision-pinned captures support offline builds. Direct document sources can supply an upstream revision and stable attachment bytes.
- 002e0ec: API reference pages get a web-only Try it panel when an operation has an absolute http(s) server. Readers fill in parameters, credentials and the JSON or text body, send the request from their browser and see the status, headers and body. Credentials stay in memory. Markdown, search and agent output are unchanged; the Overview records an `info` projection loss. Turn it off with `apiReference({ tryIt: false })`. Template fragments can carry a web-only `widget` that the Site mounts by name.
- bb7ee5c: Publish a product navigation view with product, section, and sidebar groups. The default Site theme renders the view as a UI SDK brand menu, section links and a scoped sidebar, with static link fallbacks. Site search can limit results to the active product. Navigation groups now support an optional localized description, available from the Reader's published placements.
- b9cb60c: Start a project with `docs init`, serve a directory of Markdown, and compose documentation, knowledge base, changelog, component, SDK and API presets. Preview registry resources and copy theme, layout, component renderers or page rendering into project-owned sources. Run an isolated build and evaluate its captured output while a development server remains active.

  Publish a changelog and RSS from immutable Git history, and opt into a dedicated experimental WebMCP tool page with static Markdown links.

  Development builds reuse verified deterministic source extractions across snapshots. TypeScript components and OpenAPI participate with data-only options. Custom source adapters can declare the same tracked-input contract.

  Registered computed value references support portable JSON arguments across Markdown, MDX, native content and typed templates. Published dependency receipts retain parameterized and nested reads.

  Site config and Solid theme modules share full theme composition through `defineTheme`. Use `defineTokens` for visual presets. Existing token and Solid theme call sites remain compatible.

  Edition and preference axes can be declared together using `defineDimensions`. Published preferences use the existing Reader policy without multiplying document identities.
  Publish documentation from locked Notion, Sanity and Contentful response snapshots with optional source adapters. Preserve upstream records as semantic facts and read generated articles offline.

- 7f314e7: Resolve SEO metadata and social cards from public documentation across Site, React, and Next.js. Discover scoped metadata defaults and social images in content, opt into document-specific PNG generation, and publish consistent canonical URLs, language alternates, indexing decisions, sitemap, robots, and JSON-LD. Inspect resolved metadata and actual Open Graph previews during Site development.
- a145ebf: Discover documentation resources under `content/` and activate installed extensions through explicit `.extension.ts` files or reviewed Registry bindings. Compose inferred resources through typed imports. Build reusable TypeScript and CLI references, author templates with simpler sections and context bindings, and scaffold a site with the default configuration. Published package components activate on demand in the generated Solid Site, React and Next.js hosts.
- c298bd5: A project component can render with React: set `framework: "react"` next to `web`. The site compiles that module, and the local modules it imports, with React's JSX runtime. It mounts the component as an island with `react-dom` from the project, passing the compiled children. React loads only on pages that use a React component. Component modules now also build from the captured project snapshot, as examples do.
- 152e620: Show verified example badges in React and Next hosts with `verifiedExamplesTheme` from `@docs-sdk-dev/react/verified-examples` and `@docs-sdk-dev/react/verified-examples.css`. A Web publication now records each example's verification on the artifact that shows it (`Artifact.exampleVerifications`), so React renders a theme's `ExampleStatus` after the example, as the Site does, without the semantic index. The badge text and styles now live in `@docs-sdk-dev/web/verified-examples`, which the Solid plugin uses too.
- 3998d7c: Declare edition and preference dimensions at project, semantic scope or logical document level. Inspect sparse availability and fallback reasons in Reader, the CLI and MCP. Site controls and bound content use the same qualified selections.
- 76936cd: Mark matched query words in site search results with `<mark>`, using the ranking's rules (function words, camelCase parts, prefixes of four or more letters), through the new Core `matchedRanges`. Let readers narrow site search results by top-level section and by page `tags` frontmatter. The filters ride in the static index manifest, so they add no request, and sites without tags store none. `search.json`, `docs search` and `docs eval` are unchanged.
- 9a771a2: Share Solid page layouts between a static Site and an embedded application. Installed theme modules can place document regions, ship CSS and opt into a separate browser enhancement. Hosts can scope the same resolved theme tokens to an embedded panel.

  Export the default Site shell as `uiSdkTheme` and an opt-in responsive layout stylesheet for embedded applications.

- f081425: Track fact and context reads in tabs and dynamic content callbacks, keep published examples synchronized with scoped choices, and honor cancellation and bounded retries during authorized HTTP source captures.

  Add semantic projections for code blocks, diffs, math, diagrams, playgrounds and API references. Resolve registry resource kinds, expose template restoration instructions and mutation permissions, support GitBook migration and GitHub Releases snapshots, and share the installed CLI through the optional Lenso entry point. Preserve incremental compilation when a guide quotes a semantic component in a code example.

  Allow a component source to select named properties from open or union TypeScript types, and reuse ordinary Markdown projections when unrelated component facts change.

- a9206cf: Source-backed Views can set a title for the generated document independently of the View ID and route.
- da42ce5: Publish grouped, edition-aware Source and Collection views, compose authored views by stable identity, and discover multi-file examples. Declare browser grants and resource dimensions from one project context. Review and replay versioned derivations across resources and templates. Use the registry CLI to preview and apply supported resources.
- 83600b5: Twoslash types now work in React and Next hosts, and keyboard readers can reach them.

  - Pass `annotateCode: createTwoslashAnnotator()` to Next's `buildPublication`, `buildNext` and `devNext`, or to `writeWebPublication`. The publication stores each `twoslash` block's types on its artifact as `codeAnnotations`, and the React renderer shows them without running TypeScript on the server. Import `@docs-sdk-dev/react/twoslash.css` for their styles.
  - Tab moves to the first typed identifier in a block, and the arrow keys, Home and End move between identifiers. The focused identifier shows its type and is described by the tooltip. The tooltip comes from `mountCodeTypes` in `@docs-sdk-dev/web/code-types`, shared by Site and React.
  - Annotated blocks keep their line numbers, and the lines that show a type or error under a code line leave the gutter empty.
  - The annotation types (`CodeAnnotations`, `CodeAnnotator`) now come from `@docs-sdk-dev/core`. `@docs-sdk-dev/web/code-block` still exports them, along with `annotatedCodeLines`. The Twoslash stylesheet moves to `@docs-sdk-dev/web/twoslash.css`, and `@docs-sdk-dev/solid/twoslash.css` imports it.

- 2933ec2: Discover TypeScript and TSX documents alongside Markdown, MDX and structured JSON. Publish typed semantic content through the existing compiler and Reader. Render native Solid or React views, combine them with a canonical semantic body, and use server and client components in Next.js App Router. A View can also present an existing authored file while retaining its document identity and portable output.
- 4d9c955: Add `verifiedExamplesTheme` from `@docs-sdk-dev/solid/verified-examples`, an opt-in plugin. It shows a badge after each example whose recorded checks passed, naming the checks and the exact software versions. Its `show` option can also flag failed or stale checks. Builds pass each page's recorded example verification to themes, and an `ExampleStatus` theme hook renders after each example. The default theme shows nothing.
- 645b64c: A project component can render with Vue or Svelte: set `framework: "vue"` with a `.vue` single-file component, or `framework: "svelte"` with a Svelte 5 `.svelte` component. The site loads `@vitejs/plugin-vue` or `@sveltejs/vite-plugin-svelte` from the project only when a page uses such a component, and names the packages to install when they are missing. Islands receive the props and the compiled children, as the default slot in Vue and the `children` snippet in Svelte, and unmount on soft navigation. Each framework accepts only its own `web` files, and the web build cache records the installed compiler plugins. Sites without Vue or Svelte components ship no Vue or Svelte code.

### Patch Changes

- 1465a9a: Share navigation, search, bound content and appearance behavior across the native hosts. React and Next.js gain published edition and mobile outline controls, customizable search and code parts, and on-demand OpenAPI request forms. The starter hosts support the same saved appearance preference as Site. Browser bundles can tree-shake unused Core compiler code, and Site loads the preference picker only where it is used.
- 8291930: Align the built-in example frame and controls with UI SDK. Choose a source file from the code toolbar and copy the active file. Use shared popup styles in the default theme and native host layouts.

  Match UI SDK documentation styling for cards, callouts, status badges, steps, file trees, and API and property references.

- 536dee8: Refine the default reading theme's navigation, search, code groups, and type tables. Keep keyboard focus on the new article during client navigation without drawing an outline around the entire article.
- c11c7f8: Reject non-finite numbers at operation schema boundaries so native callers get the same number contract as JSON callers.
- 7acf443: Keep the selected example source filename when a build profile also reads stylesheets or other inputs.
- 028de4f: Add Simplified Chinese guides to the official documentation and the bundled CLI manual. The default Site header uses UI SDK navigation menus for product and language links and supports an optional `site.githubUrl` for a GitHub link beside search. Keep the default-language entry links in navigation on pages without a locale.
- 6cd2667: Make example traces opt-in, place Reset in the preview toolbar, and keep inline property selectors and trace focus indicators inside their surfaces.
- Ship the runtime helpers required by the packaged ESM entries. Solid's SSR and browser source maps now trace directly to the authored TSX.
- 710a298: Install a product Skill for Docs Site, Docs Framework or Docs SDK. The Site Skill includes source-specific migration guidance. The website generates product and framework Quickstart prompts from shared Context and templates, and the creator includes project-level Agent guidance. Reader and framework packages ship scoped, version-matched manuals.
- df06531: A section's own URL, such as `/components/`, now redirects to its first page in the default edition instead of returning 404. `scopeRootRedirects` in Core computes these redirects for other publishers. On the default theme, a page shorter than the screen no longer lets the sidebar cover the footer.
- efa365a: Reduce repeated work in file impact reports and semantic diffs, especially when a change affects many sections of the same document.
- 44a70e2: Render compatible registered Solid and React examples in the initial Site HTML and retain the authored fallback for browser-only previews. Use smaller Latin font subsets and keep the independently packed browser Reader under its 8 KiB gzip budget.
- f11050e: Add `twoslashTheme` from `@docs-sdk-dev/solid/twoslash`, an opt-in plugin that shows TypeScript types in code blocks whose fence says `twoslash`. Twoslash checks each marked block at build time through `createTwoslashAnnotator` from `@docs-sdk-dev/typescript/twoslash`: readers see each identifier's type on hover, `// ^?` queries and declared `// @errors` under their line, and a block with an undeclared error fails the build with `DOCS_TWOSLASH`. Copying leaves the types out. Themes can supply other annotators through `annotateCode`. The default theme is unchanged.
- Updated dependencies [3601088]
- Updated dependencies [4bd98f2]
- Updated dependencies [487e201]
- Updated dependencies [7fe6e16]
- Updated dependencies [c425b90]
- Updated dependencies [b26ad8f]
- Updated dependencies [8bb10e0]
- Updated dependencies [5aa76e8]
- Updated dependencies [8518cbd]
- Updated dependencies [7405205]
- Updated dependencies [208ba42]
- Updated dependencies [16d31cb]
- Updated dependencies [cb9f487]
- Updated dependencies [710a298]
- Updated dependencies [bb7ee5c]
- Updated dependencies [b9cb60c]
- Updated dependencies [a145ebf]
- Updated dependencies [3998d7c]
- Updated dependencies [44a70e2]
- Updated dependencies [a9206cf]
- Updated dependencies [da42ce5]
- Updated dependencies [7a56c22]
- Updated dependencies [2933ec2]
  - @docs-sdk-dev/reader@0.4.0

## 0.3.0

### Minor Changes

- 5a45639: Publish dated Changelog entries to HTML and Markdown with the same release order and body.
- 548eb61: Discover published entities with the sharded Reader, CLI and read-only MCP. Subject prefix filtering limits shard reads and cursors pin the publication and query.
- cbdfba7: Expose document and verified publication reads through @docs-sdk-dev/core/document-reader. Split browser clients load the Markdown parser when reading a heading excerpt. The existing reader entry continues to export these APIs.
- 8f5256f: Inspect, preview and apply revision-pinned Markdown block edits through the CLI and MCP. Preserve page frontmatter and original source bytes around the reviewed block.
- 8c7c97b: Read a published semantic subject through the sharded Reader or attach its verified facts, variants, sources and relations as a JSON resource in an MCP client.
- caee211: Preview native JSON document upgrades to version 2 with durable top-level block addresses, retaining the original bytes of unaffected fields. Both file versions decode to the same portable tree.
- 82b4ab6: Support native audio and video blocks with titled HTTP(S) sources in composed content, HTML players and Markdown link exports.
- e965b1e: Project literal PackageInstall dependencies into npm, pnpm, Yarn and Bun commands in MDX guides.
- 99e9c6b: Verify paged Markdown reads against a retained publication inventory while retaining only the requested page in memory.
- 2ae7ad2: Support native inline annotations with versioned JSON attributes, host-defined projection and loss reporting for unknown names.
- e053846: Export sitemapXml from @docs-sdk-dev/core/sitemap for hosts that publish canonical URLs and locale alternates. The CLI uses the same serializer for documentation sites.
- 1331489: Read exact Markdown and native JSON source blocks through the CLI and MCP before preparing an edit. Bound each response by UTF-8 bytes and pin continuations to their source revision and selector.
- 39891c6: Review and migrate native inline annotation attributes alongside custom blocks using upgradeContentJson and upgradeContentBlocks. The existing block schema map remains supported.
- 37281db: Publish literal MDX Audio and Video components with native players and Markdown links. Accept site-owned media paths in portable content, validate local media files during publication, and preserve the links under a site mount.
- 96c5e76: Allow a custom block projection to select its permitted content origins before schema migration or projection. Slot overrides retain the origin that supplied them through composition and detachment.
- 891099b: Configure semantic tokens, presets, appearance, density and contrast through site.theme. Solid adds ArticleHeader and Pagination slots. Site CSS now extends the bundled theme. Set site.theme.cssMode to "replace" to retain the previous replacement behavior.
- a3d88d9: Opt into pinned edition links when tracing a fact through the reader, CLI or MCP.

### Patch Changes

- 8a4c159: Preserve authored accordion fragment IDs, check links to them, and reveal the linked answers when navigating a site. Match Fumadocs single-open behavior when the group omits its type.
- 8fc3021: Preserve authored Markdown heading positions when some headings have no rendered anchor. Readers can resolve named headings in the same section and stop at the next heading of equal or higher level. Existing manifests may omit the added position metadata.
- cd5cfcc: Record the published contract policy revision and run full changed-only checks when rule settings or exceptions change. Older baselines without a policy revision use the full check.
- 44ae069: Complete the Git source, rollback, migration and impact result schemas. File impact omits absent optional document metadata in serialized results.
- abe6130: Preserve located MDX projection losses on portable blocks through composition, structured JSON and detachment. Views report the reductions of the blocks they select.
- 0b6b73b: Keep the generated GFM footnote footer label out of the authored heading index. Published Markdown readers can select headings in sections with footnotes, and the HTML label keeps its accessibility reference.
- 1643cf6: Connect GFM footnote references and return links to the correct HTML targets. Qualify footnote labels in composed template fragments so the published HTML and Markdown preserve distinct notes even when the source fragments reuse a label.
- 89d1499: Expose the HTML and Markdown projection receipts and recorded losses for an exact document edition in a pinned publication.
- 06f69da: Group language alternates by document identity and exact non-locale dimensions, including custom host values that share the same display label.
- 2b9c2f0: Preserve absolute redirect targets when a publication reader uses a mount prefix.
- 118ddd6: Report public page and redirect paths, including their mount prefix, when comparing current and previous publications.
- a466831: Expose the SDK state each built-in operation may read through the CLI registry and MCP tool metadata. Custom operations may declare their own read scopes.
- bcd834b: Add an opt-in build cache for extracted search text and encoded semantic shards so independent CLI processes can reuse verified index data.
- 34ae7ec: Allow authorized publication exports to read their selected documents as a batch from one pinned release. The file store verifies the release manifest once per batch and bounds concurrent content reads.
- e432d18: Continue CLI and MCP search results with a cursor tied to the query, edition context, search index and published build. The existing ranking and result shape stay available to Core search consumers, with an optional result offset.
- b25af07: Project supported MDX components inside Markdown lists, quotations and footnotes. Report static reductions with their source lines in portable MDX reads and the published manifest.
- 55dd7e3: Add optional provider output and host-requirement declarations with runtime result checks and published receipts.
- 6171a23: Describe full publication comparisons and verification receipts in the operation registry and MCP tool schemas. Omit unavailable document titles and routes consistently in full and paginated semantic comparisons.
- 4b236fc: Publish and expose versioned delivery contracts for the HTML, Markdown, semantic and search projections.
- 3359961: Compare authored Markdown or structured drafts and review an edit session's pending change against its committed revision.
- a78d28a: Review a pinned external reference against an explicitly registered candidate publication. Compare the selected variant, facts, provenance and external reference pins while retaining the original consumer paths and unchecked roots.
- e9be9ea: Expose the scope breadcrumb path as a portable navigation primitive and reuse it in the Fumadocs theme.
- 94fa010: Keep a shared contract exception active in changed-only checks when another covered edition still violates the rule. Report stale exceptions only for changed targets.
- 70953b2: Allow templates to require an associated semantic entity type and loss-free web or Markdown projections. Expose the declaration through template inspection, and demonstrate the binding with the sample API collection.
- 37a85a4: Traverse published semantic shards breadth first without rewalking earlier steps. Concurrent traces now wait for shared dependency reads and preserve the facts and source evidence from those shards.
- 3e6c114: Expose an optional draft watch capability on the memory and file content stores with revision-coalesced, abortable observation.

## 0.2.0

### Minor Changes

- 5fff745: Inspect and edit Markdown blocks inside lists and quotations with reviewed source ranges and child paths. Preserve the surrounding source and reject edits that absorb or split adjacent blocks.
- 0b12cdf: Preserve headings, quotations, fenced code and tables as structured content inside Markdown list items. Native document and editor hosts can edit and project these blocks within the original procedure.

### Patch Changes

- 672633a: Record captured web dependencies and resolution candidates in the publication so impact reports can detect changes to theme and example inputs across builds.

## 0.1.0

### Minor Changes

- b9dc223: Record and verify the exact bytes of a static publication, including binary assets. Compare two verified publications with `docs verify --against`.
- ac981b1: Expose an atomic multi-document draft contract and its adapter conformance check. The in-memory implementation and private SQLite host commit all revisions together.
- c8113f4: Address authored top-level blocks by stable document-local ID in revision-checked edit sessions.
- 9eebce2: Allow a native custom block to supply a plain-text alternative for hosts without its projection. Resolved and detached projections retain source-attributed warnings.
- 7be89c8: Use locale-aware CJK word segmentation for Agent retrieval and static Site search, preserving original result labels.
- 3ea9382: Group collection records by one or more labels. Use groupCollectionItems to build multiple archives from one selection. Collection diffs detect additions and removals of group memberships.
- c46cee0: Query typed record editions with filtering, stable ordering, grouping and pagination. Compare page membership and revisions across snapshots.
- 652ccfb: Compose context-aware content views from Markdown, structured fragments and independent semantic facts. Track view dependencies, fact and evidence revisions, verify semantic shard reads and report relation changes. Persisting a template plan now requires write permission.
- 6b6e74b: Read and project structured nested lists, tasks and ordered steps while preserving source ranges and opaque fallback.
- 8e2516c: Support configuration-free Markdown sites and typed root configuration with automatic collection and provider discovery. Add Docs Site and headless Solid integration entry points, query-backed placements and UI SDK appearance and clipboard actions.
- d3eabc5: Let document views override named slots on their root content. Each placement tracks the dependencies of its selected blocks.
- 4676033: Edit Markdown source and native content trees with revision-aware commits, immutable in-memory previews, selected publications and rollback.
- ea6bdbb: Resolve compatible document editions and explain strict matches, navigation preferences and explicit fallback attempts.
- 73d0270: Resolve cross-project entity references against explicitly selected, verified publications with independent project namespaces.
- b338471: Persist draft revisions, selected publications and rollback history in a dedicated Node filesystem store. Memory and file consumers can share a PublicationStore contract.
- 27aef02: Compose fragment instances with named slot overrides and capture locally owned content with a source receipt.
- 58a859b: Discover and publish upstream Git documentation from an offline cache under project-owned scopes and editions.
- ca9ed9a: Pin and restore a local Git source, read verified cached content offline and retain upstream ownership in semantic provenance.
- d717d55: Resolve canonical document routes and published redirects through the portable reader.
- 24e0789: Discover and edit literal semantic MDX properties in revision-checked sessions and preview both Markdown and HTML without writing source.
- 38d0cd6: Expose locked Git files as captured provider inputs with binary reads and upstream provenance. Include the upstream commit in provider receipts and cache keys.
- 6a9a005: Preview custom block schema upgrades throughout native JSON with source locations and unchanged surrounding text.
- 79c42d9: Stream every verified artifact of a pinned publication to a host-owned offline store, including the original inventory receipt.
- 66aafa0: Declare and enforce permission to execute project-owned modules separately from operation effects in the SDK, CLI and MCP server.
- f6c101e: Allow hosts to supply a synchronous or asynchronous provider cache. Existing Maps remain supported. A SQLite example reuses OpenAPI assets and semantic relations between independent Node processes.
- aaed196: Open a document reader by publication digest and verify individual content and binary asset reads on demand. Share inventory decoding with complete-directory verification.
- c07f223: Preserve supported Markdown blockquotes as portable nested content. Native JSON posts can quote paragraphs, headings, lists, tables, code and other quotes. A Markdown quotation containing unsupported nodes retains its original source.
- f35ca59: Represent GFM strikethrough as a portable inline mark across Markdown, structured content and HTML.
- e7240b9: Represent authored hard line breaks as inline content. Native JSON and Markdown can preserve line breaks at the end of a paragraph, in headings and in table cells using an attribute-free br element.
- da8cc0a: Collect independent provider assets, verify their published bytes against receipts and report asset changes in documentation impact.
- 64f633c: Run independent content providers against captured source inputs, expose their read sets and diagnostics, and pass their facts to collections.
- 44e797f: Let providers contribute relations between independently owned entities, including generated document editions, with their own provenance and integrity checks.
- 4643467: Render semantic accordions as native HTML disclosures with keyboard interaction and single-open groups, while retaining all answers in Markdown.
- 4a6fe63: Parse and project portable GFM tables with typed cells, alignment, inline marks and source ranges.
- e60ae37: Bound semantic provenance traversal by distinct entities in the reader, CLI and MCP operation.
- aaff75a: Report transitive document consumers of changed facts and relations from both versions of the semantic graph.

### Patch Changes

- dfe0535: Preserve distinct adjacent structured lists when projecting a whole document or composing multiple fragments. Opaque Markdown blocks retain their source.
- 5d81dc2: Expose a release-pinned publication view with host-selected document access, scoped exports and content cache revisions.
- 2ef8f36: Capture declared project environment inputs for configuration factories, snapshot checks, impact analysis and generator cache invalidation.
- 78e3181: Preserve editable multiline code blocks, expose content and publication store conformance checks through Core's testing entry point, and let projects enforce their own semantic graph contracts. Review shared Markdown fragment edits and their page impact through the CLI or MCP before committing a pinned candidate.
- 6bae494: Pin cross-edition relations to exact target variants, expose existing translation origins, and query the source and target editions independently.
- a231a18: Reuse bounded Markdown projections across dev rebuilds and report reused and compiled fragments in build events.
- 97c9672: Discover atomic draft and publication support on host adapters and run the applicable conformance checks against disposable stores.
- 0da35b3: Use source offsets to rewrite Markdown link destinations and Card hrefs during Fumadocs migration. Preserve inline code, titles and surrounding syntax.
- 71ae6c5: Read semantic MDX as portable content with exact top-level source offsets, optional host aliases and located static projection records.
- c23a62b: Audit an independent fact inventory against host-owned page references and revision pins through either semantic reader.
- 123e693: Reuse unchanged semantic shard bytes and digests across development builds. Incoming and outgoing edges, evidence order and removed subjects are reflected in every new pointer.
- 5706c96: Correct search term weights and BM25 scores for API documentation containing `constructor`. Rebuild previously generated search artifacts to update their stored weights.
- ca6cf6c: Keep the Markdown compiler out of native JSON consumers’ browser bundles.
- 0a130b8: Compare evaluated provider facts, assets and site settings even when all captured files are unchanged. New publications include a site configuration digest. Older baselines report the unverified settings and recommend a full rebuild.
- 9310c61: Keep query-only Markdown links relative to the rendered page and validate their section anchors.
- 7720706: Report the source line of an unsupported native content version, invalid block, repeated block ID or invalid parameter declaration when decoding JSON.
- ea359a7: Preserve links to existing public files during Fumadocs migration, including extensionless downloads. Pin referenced asset bytes in the reviewed plan and retain query strings and fragments when rewriting relative asset URLs.
- db58dd9: Retain original URL query and fragment bytes, including Markdown escapes and MDX attribute character references, when retargeting migrated page paths.
- fb7c12b: Read strict native document JSON with original source ranges through the content-json entry point. Replace an addressed block against its reviewed source without reformatting adjacent content.
- 18141fe: Upgrade registered custom block schemas throughout a content tree, including slot defaults and nested instance overrides.
- c03a26a: Inspect locally authored native blocks with exact ranges and address nested source values by a revision-pinned position through CLI and MCP.
- 5273bce: Preview and apply edits to a nested native JSON value within an addressed block, preserving the surrounding source and stable block ID.
- 7103a73: Preserve explicit null SDK inputs, count Unicode characters for minimum string length, and validate JSON property ownership. Report invalid MCP argument containers as protocol errors.
- 209ec84: Record the complete root lockfile selection in publication snapshots, rendering cache keys and template plan preconditions. Cross-build impact reports added, changed and removed lockfiles for Bun, npm, pnpm and Yarn.
- ab601e0: Find registered publication consumers of a pinned semantic variant, including dependency paths and unresolved branches.
- 5b432e9: Publish pinned external references on semantic variants and traverse local and cross-project dependencies with verified reads and an explicit bound.
- 0759d75: Represent direct Markdown links and images as portable inline content, retaining titles, alt text and nested formatting.
- d4d9626: Allow providers to read original project bytes from a captured revision and publish binary assets with source receipts.
- 1db7205: Declare a complete provider input set, enforce it through the source reader, and reuse deterministic output across development builds.
- 1223961: Check Markdown links against the actual published headings, routes, redirects and content files. Invalidate cached fragment projections when link resolution inputs change.
- 0aa706b: Read multiline setext and quoted headings by anchor using the same Markdown block grammar as the compiler.
- 94cc560: Recognize Markdown image reference definitions as assets during migration, including definitions shared with a download link.
- 07975c7: Preserve the source edition's dimensions when a provider narrows a relation. Diagnose contradictory relation constraints and disjoint target editions.
- 5a7e252: Reuse visible Markdown text for unchanged sections during development rebuilds. Read each record's route, title, context and provenance from the current build.
- 65c5458: Edit one reviewed Markdown block in its original source, checking exact bytes and preserving neighboring parser boundaries.
- 78e3181: Use the same Markdown code-indexing policy for Site and Agent search. Check local images and reference-style media at their published routes, and update development server subscriptions when the monorepo snapshot selection changes.
- e90b8f5: Project labelled MDX code groups into static Markdown and progressively enhanced Site tabs. The installed authoring guide includes npm and Bun examples.
- a32128f: Reference an entity from portable content without expanding it, retaining context, pins and provenance while choosing a destination per placement.
- 6313c63: Read published semantic relations in bounded, revision-pinned pages through CLI and MCP. Core exposes the loader’s index revision and supports numeric maximums in operation schemas.
- 935fd14: Avoid scanning all previous filenames when checking semantic shard path collisions on large indexes.
- af1e42e: Progressively enhance semantic MDX Tabs with keyboard navigation while preserving the complete static HTML and Markdown editions.
- 1c00b27: Publish a static site under the pathname in site.url. Navigation, search, example chunks, redirects, Markdown artifacts and canonical URLs follow the deployment prefix.
- a713974: Bind typed scalar parameters per fragment or view instance, validate required values and defaults, and preserve resolved values during detachment.
- 8fbac4a: Publish a digest of the private source map and verify it before impact analysis and rollback. Existing manifests keep their original snapshot revision checks.
- f57a2c1: Check image links under /assets/ against the files the Web adapter actually emitted before publishing a site.
- 97a8995: Validate and migrate custom block attributes with an explicitly versioned schema, preserving authored source until the host commits an upgrade.

## 0.0.3

### Patch Changes

- Publish the Docs SDK packages from GitHub Actions using npm Trusted Publishing.
