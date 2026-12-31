# @docs-sdk-dev/node

## 0.21.4

### Patch Changes

- Updated dependencies [c1c1096]
  - @docs-sdk-dev/web@0.21.4
  - @docs-sdk-dev/core@0.21.4
  - @docs-sdk-dev/linker@0.21.4
  - @docs-sdk-dev/reader@0.21.4

## 0.21.3

### Patch Changes

- Updated dependencies [eab57a2]
  - @docs-sdk-dev/web@0.21.3
  - @docs-sdk-dev/core@0.21.3
  - @docs-sdk-dev/linker@0.21.3
  - @docs-sdk-dev/reader@0.21.3

## 0.21.2

### Patch Changes

- 33e1447: Keep native file trees usable while a preview loads and distinguish empty folders from files. Add an optional `share` page action for copying public page links. Code annotators can now attach overlapping `notes` to ranges without changing copied text or hiding diagnostics.
- Updated dependencies [33e1447]
  - @docs-sdk-dev/core@0.21.2
  - @docs-sdk-dev/web@0.21.2
  - @docs-sdk-dev/linker@0.21.2
  - @docs-sdk-dev/reader@0.21.2

## 0.21.1

### Patch Changes

- 72bab69: Open nested file lists with the keyboard even without JavaScript. Folder disclosures respect `defaultOpen`, and file and folder icons follow the directory hierarchy. Link cards place descriptions below their titles and stack in narrow containers. Markdown exports retain the full file tree, links and descriptions.
- Updated dependencies [72bab69]
  - @docs-sdk-dev/core@0.21.1
  - @docs-sdk-dev/web@0.21.1
  - @docs-sdk-dev/linker@0.21.1
  - @docs-sdk-dev/reader@0.21.1

## 0.21.0

### Patch Changes

- Updated dependencies [8d5c402]
  - @docs-sdk-dev/core@0.21.0
  - @docs-sdk-dev/web@0.21.0
  - @docs-sdk-dev/linker@0.21.0
  - @docs-sdk-dev/reader@0.21.0

## 0.20.2

### Patch Changes

- Updated dependencies
  - @docs-sdk-dev/web@0.20.2
  - @docs-sdk-dev/core@0.20.2
  - @docs-sdk-dev/linker@0.20.2
  - @docs-sdk-dev/reader@0.20.2

## 0.20.1

### Patch Changes

- Updated dependencies
  - @docs-sdk-dev/web@0.20.1
  - @docs-sdk-dev/core@0.20.1
  - @docs-sdk-dev/linker@0.20.1
  - @docs-sdk-dev/reader@0.20.1

## 0.20.0

### Patch Changes

- @docs-sdk-dev/core@0.20.0
  - @docs-sdk-dev/linker@0.20.0
  - @docs-sdk-dev/reader@0.20.0
  - @docs-sdk-dev/web@0.20.0

## 0.19.0

### Minor Changes

- 62c4299: Customize the Reference theme on Solid and React sites with grouped modules, symbol counts, branded navigation, guide and change pages, and an optional symbol search index. Readers can switch modules on mobile and keep their place in long API pages. Mixed sites with `referenceScopes` now show a Guides and API switcher for editions with both kinds of content. Choose a classic or Islands frame with referenceStyle. The guideSidebar option controls a guide-only directory that appears automatically for multiple guides. Both sections share the Islands tables and search dialog. SectionSearch can opt into suggestions with searchOnEmpty.

### Patch Changes

- Updated dependencies [62c4299]
  - @docs-sdk-dev/core@0.19.0
  - @docs-sdk-dev/web@0.19.0
  - @docs-sdk-dev/linker@0.19.0
  - @docs-sdk-dev/reader@0.19.0

## 0.18.0

### Minor Changes

- e97d727: Browse API documentation in a three-column Reference layout on Solid and React Sites. Set `site.theme.preset` to `"reference"` or select document scopes with `site.theme.referenceScopes`. The filterable index uses the article's existing anchors, follows scrolling and collapses on narrow screens.

  Site preview now closes idle browser preconnections on shutdown so that Node 22 can finish serving a preview without waiting for a request that may never arrive.

### Patch Changes

- 6fc982b: Run `docs autopilot` to review changes in tracked code, documentation, examples, translations and search feedback. Preview checked edits with their source evidence, apply them by review ID, and undo them while the inputs still match. Optional local commands and model endpoints can propose edits when explicitly requested.
- 6fc982b: Run `docs studio` to open your local site with Studio in the DevTools toolbar. Projects with the private inline editor enter Edit mode on an authored page. Preview unsaved edits at desktop, tablet and phone widths, compare with the saved page, or keep the preview beside the editor. The panel follows the language of English and Simplified Chinese pages. Source previews show the diff while project checks run. Archiving checks links and keeps a restorable copy.

  Recover drafts in the same browser and resolve conflicting edits before saving. Use Page settings to change metadata, layout and supported MDX components in context. Edit existing links, dimension selectors and navigation views from their on-page menus.

  Review affected passages, examples and API references directly on the page. Check translations together and confirm each one independently. Use `docs autopilot references` and `docs autopilot acknowledge` to inspect or undo local decisions. Studio can suggest a draft note for a newly added optional parameter. Inspect checked proposals before applying or reverting them.

- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [e97d727]
- Updated dependencies [6fc982b]
  - @docs-sdk-dev/core@0.18.0
  - @docs-sdk-dev/web@0.18.0
  - @docs-sdk-dev/linker@0.18.0
  - @docs-sdk-dev/reader@0.18.0

## 0.17.0

### Patch Changes

- Updated dependencies [27bbdd4]
- Updated dependencies [c382b92]
- Updated dependencies [5d24b86]
- Updated dependencies [568c625]
  - @docs-sdk-dev/core@0.17.0
  - @docs-sdk-dev/reader@0.17.0
  - @docs-sdk-dev/web@0.17.0
  - @docs-sdk-dev/linker@0.17.0

## 0.16.1

### Patch Changes

- Updated dependencies [b51385e]
  - @docs-sdk-dev/web@0.16.1
  - @docs-sdk-dev/core@0.16.1
  - @docs-sdk-dev/linker@0.16.1
  - @docs-sdk-dev/reader@0.16.1

## 0.16.0

### Minor Changes

- 49b1eba: Keep component behavior and visual styling separate. Standalone document components no longer set the visual layout of the tab indicator or embedded panel. Use Site's `site.theme.cssMode: "none"` to render the same document and keep its controls without loading the SDK's visual theme, including styles for lazily enhanced widgets. The default Islands theme remains enabled for ordinary sites.

### Patch Changes

- Updated dependencies [49b1eba]
- Updated dependencies [49b1eba]
  - @docs-sdk-dev/core@0.16.0
  - @docs-sdk-dev/web@0.16.0
  - @docs-sdk-dev/linker@0.16.0
  - @docs-sdk-dev/reader@0.16.0

## 0.15.1

### Patch Changes

- Updated dependencies [73117ec]
  - @docs-sdk-dev/web@0.15.1
  - @docs-sdk-dev/core@0.15.1
  - @docs-sdk-dev/linker@0.15.1
  - @docs-sdk-dev/reader@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies
  - @docs-sdk-dev/core@0.15.0
  - @docs-sdk-dev/reader@0.15.0
  - @docs-sdk-dev/web@0.15.0
  - @docs-sdk-dev/linker@0.15.0

## 0.14.0

### Patch Changes

- @docs-sdk-dev/core@0.14.0
  - @docs-sdk-dev/linker@0.14.0
  - @docs-sdk-dev/reader@0.14.0
  - @docs-sdk-dev/web@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [ecaf4f3]
  - @docs-sdk-dev/web@0.13.2
  - @docs-sdk-dev/core@0.13.2
  - @docs-sdk-dev/linker@0.13.2
  - @docs-sdk-dev/reader@0.13.2

## 0.13.1

### Patch Changes

- Updated dependencies
  - @docs-sdk-dev/core@0.13.1
  - @docs-sdk-dev/web@0.13.1
  - @docs-sdk-dev/linker@0.13.1
  - @docs-sdk-dev/reader@0.13.1

## 0.13.0

### Patch Changes

- @docs-sdk-dev/core@0.13.0
  - @docs-sdk-dev/linker@0.13.0
  - @docs-sdk-dev/reader@0.13.0
  - @docs-sdk-dev/web@0.13.0

## 0.12.2

### Patch Changes

- @docs-sdk-dev/core@0.12.2
  - @docs-sdk-dev/linker@0.12.2
  - @docs-sdk-dev/reader@0.12.2
  - @docs-sdk-dev/web@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [aa7e426]
- Updated dependencies
  - @docs-sdk-dev/core@0.12.1
  - @docs-sdk-dev/web@0.12.1
  - @docs-sdk-dev/linker@0.12.1
  - @docs-sdk-dev/reader@0.12.1

## 0.12.0

### Minor Changes

- 0b88018: Show related links, properties and source details through document presentation items. Declare `links` in frontmatter to get compact link buttons under the title. Move, reorder, restyle or hide any item by its stable ID with `presentation.items` in a page, `_meta.json`, a template or `site.theme.presentation`, and register custom renderers in a theme. Moving an item changes only the Web layout: Markdown, Reader and agent output keep the content. The Islands outline column now shows its table of contents, supplemental items and page actions in that order, and the `outline.after` slot sits before the actions. Skill pages show their references and source beside the outline. Add `configurationDocs()` and `environmentDocs()` presets that publish reference pages from a JSON Schema or a `.env.example` file without reading real environment files.

### Patch Changes

- 8baa438: Keep exact named API retrieval on the matching heading, including on publications without individual heading files. Reuse the parsed local manifest only while its bytes are unchanged in long-lived sessions.
- Updated dependencies [0b88018]
  - @docs-sdk-dev/reader@0.12.0
  - @docs-sdk-dev/core@0.12.0
  - @docs-sdk-dev/web@0.12.0
  - @docs-sdk-dev/linker@0.12.0

## 0.11.0

### Minor Changes

- aa1b0e9: Compose navigation from named views, publish framework editions of component references, embed preview workspaces and read design tokens from CSS and trusted modules. Use `site.theme.palette: "green"` to select the original Islands colors. React Site users should list global reading preferences in `site.theme.chrome.selectors`.
- 1ddfc28: Support the optional local authoring integration in Site without loading it in production or requiring it at installation. The editor remains private and is not included in this npm release.
- 9575a70: Share region planning and preview controls across React Site and Solid Site. Register custom navigation actions through the theme, document typed Vue and Svelte entry points alongside React and Solid, and import grouped design tokens with local references.

  Pass the components option through docs init for either Site renderer.

- b4b3422: Publish standard Agent Skills with `skillDocs()` from `@docs-sdk-dev/core/presets`. Each `SKILL.md` becomes a page with its install command, original instructions, references and source, local or pinned from a Git source. Skill text is displayed literally. `docs diagnostics` now also reports warnings from Sources that only Collections read.

### Patch Changes

- Updated dependencies [aa1b0e9]
- Updated dependencies [1ddfc28]
- Updated dependencies [9575a70]
- Updated dependencies [b4b3422]
- Updated dependencies [19973a4]
  - @docs-sdk-dev/core@0.11.0
  - @docs-sdk-dev/web@0.11.0
  - @docs-sdk-dev/linker@0.11.0
  - @docs-sdk-dev/reader@0.11.0

## 0.10.0

### Minor Changes

- 33e67b0: Compose Islands navigation from named views, reading choices, links and theme components. Use a palette or a brand color to derive both appearances. Sites using the products preset can list their preference controls in `site.theme.chrome.selectors`.

  Publish a component catalog from public exports with `componentDocs`, or generate token references and downloadable assets with `designSystemDocs`. Configure live examples with preview layouts, isolated styles, shared controls and local framework choices.

### Patch Changes

- 830cda9: Document and enforce an opt-in, per-instance request quota for the public Documentation API on Vercel. Keep large TypeScript module references navigable through focused topics with stable symbol identifiers.
- Updated dependencies [33e67b0]
  - @docs-sdk-dev/core@0.10.0
  - @docs-sdk-dev/web@0.10.0
  - @docs-sdk-dev/linker@0.10.0
  - @docs-sdk-dev/reader@0.10.0

## 0.9.0

### Patch Changes

- fa2873d: Choose Context excerpts around matching evidence and let callers request a single result. Remote MCP clients can pass a complete search or Context citation to `docs_read` to reopen the cited edition and heading with its publication pins intact. Remote readers revalidate unchanged inventories with HTTP ETags to avoid repeated downloads.
- 73bc643: Serve the selected Markdown variant on hybrid Vercel and Cloudflare deployments. Keep generated redirects when staging a Cloudflare deployment at the site root. Use `docs read --format markdown` to print just the requested page, section or heading. See all retrieval modes with `docs context --help`. Update the bundled host and Reader guides.
- fa2873d: Serve the same contextual Markdown on Node, Vercel and Cloudflare for page URLs with reading preferences. Return a 404 for unavailable projections and include the site base path in the documentation API’s Markdown URLs.
- 727f242: Speed up the first page in SSR development by compiling requested routes and their dependencies on demand. Reuse TypeScript declaration extraction across restarts and defer code highlighting until render. Requesting a whole-site index or saving an edit still runs a full build.
- cb838aa: Speed up page discovery, navigation ordering, search indexing and TypeScript reference extraction. Builds reuse Markdown projections across pages while keeping relative links specific to each dynamic route.

  Keep navigation text stable while Inter loads on devices with a local copy. Plain Islands sites omit unused Geist font files.

  Reduce the published manifest, code highlighting markup and browser label payloads. The Site package ships compact Workbench and DevTools clients without their duplicate build inputs.

- fa2873d: Keep project dimensions when generating authoring declarations for translated guides that combine page availability with document-specific reading preferences.
- 7d36b03: Match guides to a local project, compare installed documentation releases, look up diagnostic codes and review aggregate feedback. Verify trusted tutorials and shared interactions across framework examples. Release tarballs now expose a version-pinned setup guide.

  Set `CHOKIDAR_USEPOLLING=true` for environments that silently drop watch events.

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
  - @docs-sdk-dev/linker@0.9.0

## 0.8.1

### Patch Changes

- Updated dependencies [7869d51]
  - @docs-sdk-dev/web@0.8.1
  - @docs-sdk-dev/core@0.8.1
  - @docs-sdk-dev/linker@0.8.1
  - @docs-sdk-dev/reader@0.8.1

## 0.8.0

### Minor Changes

- 1d455b8: Compose Site navigation and edition controls in theme slots. Named header and sidebar views appear in their declared regions. The default theme leaves undeclared navigation and edition controls empty. The sidebar and products presets provide opt-in layouts for authored sites.

### Patch Changes

- Updated dependencies [1d455b8]
  - @docs-sdk-dev/core@0.8.0
  - @docs-sdk-dev/web@0.8.0
  - @docs-sdk-dev/linker@0.8.0
  - @docs-sdk-dev/reader@0.8.0

## 0.7.1

### Patch Changes

- Updated dependencies [2003ce5]
  - @docs-sdk-dev/core@0.7.1
  - @docs-sdk-dev/web@0.7.1
  - @docs-sdk-dev/linker@0.7.1
  - @docs-sdk-dev/reader@0.7.1

## 0.7.0

### Patch Changes

- 8828dcc: Allow a project to opt in to a native parser for plain Markdown builds. Reuse heading and search evidence when reopening a verified compiled-page cache, and reduce static search and code-highlight markup without changing rendered content.
- bf64356: Reuse one publication read for Next routing configuration and index document sections once when generating project declarations.
- Updated dependencies [8828dcc]
- Updated dependencies [4f1136d]
- Updated dependencies [81c3f6a]
  - @docs-sdk-dev/core@0.7.0
  - @docs-sdk-dev/web@0.7.0
  - @docs-sdk-dev/linker@0.7.0
  - @docs-sdk-dev/reader@0.7.0

## 0.6.0

### Patch Changes

- Use a shared card for static publications when one is available, and render built-in automatic Open Graph images on demand on the Node Site host. If your static deployment needs a generated card for each page, set `mode: "static"` in the image generation descriptor.

  Reuse identical heading slices and shared syntax colors in static output. Custom code palettes continue to use their own colors.

- e059914: Remove `defineView` from `@docs-sdk-dev/core/authoring` and `@docs-sdk-dev/reader/collection`. Use `defineSourceView` to query Source records and `defineDocumentView` to place a query over published documents. Compose document bodies with an Include in an authored document, or pass a `ContentView` from `@docs-sdk-dev/reader` to `docs.compose(view)`. Headless hosts that supply records under a source name use `defineQueryView` from `@docs-sdk-dev/reader/collection`.

  Remove the legacy `provider` value reference, `value.provider(...)` and `values.providers`. Register trusted calculations in `values.computed` and read them with `{{compute.name}}` or `value.compute(name)`. The trusted computation type is now `ValueComputation`.

- Updated dependencies
- Updated dependencies [9b896bd]
- Updated dependencies [e059914]
  - @docs-sdk-dev/core@0.6.0
  - @docs-sdk-dev/web@0.6.0
  - @docs-sdk-dev/reader@0.6.0
  - @docs-sdk-dev/linker@0.6.0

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
  - @docs-sdk-dev/linker@0.5.0

## 0.4.0

### Minor Changes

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

- 490b260: Stage and verify pinned deployments for static hosts, Node, Vercel and Cloudflare. Vercel and Cloudflare can negotiate Markdown for public page URLs. Resolve captured, generated and approved HTTPS media through the existing Source and Provider asset pipeline, including Notion attachments.
- bf8bbb3: Define documentation access policies with an existing host session. Publish public Docs Site pages statically and authorize protected content and assets at request time. Use the same authorized publication with Solid, React and Next.js.
- 9b63393: Add opt-in documentation event contracts and shared web behavior bindings. Review semantic impact and contract evidence against a retained, pinned publication with `docs review`.
- 7405205: Add composable React document and content parts with dedicated server and client entry points. Share reading, feedback, semantic outline, navigation, search, dimensions and theme behaviors across native Web hosts. Next.js request views expose a filtered server runtime, and the React starter serves published resource assets. Verify the framework contract with independently installed Solid, React and Next.js packages.
- 76c559b: Share document and interaction infrastructure across native hosts. Site owns its Solid build and servers, and CLI owns the `docs` executable. Install CLI alongside Site to keep using `docs` or the compatibility `docs-site` command. Existing Site Solid adapter exports forward to Site. The new React and Next.js starters use the same compiler, configuration and Reader contracts.
- 028de4f: Add Simplified Chinese guides to the official documentation and the bundled CLI manual. The default Site header uses UI SDK navigation menus for product and language links and supports an optional `site.githubUrl` for a GitHub link beside search. Keep the default-language entry links in navigation on pages without a locale.
- 7f314e7: Resolve SEO metadata and social cards from public documentation across Site, React, and Next.js. Discover scoped metadata defaults and social images in content, opt into document-specific PNG generation, and publish consistent canonical URLs, language alternates, indexing decisions, sitemap, robots, and JSON-LD. Inspect resolved metadata and actual Open Graph previews during Site development.
- a145ebf: Discover documentation resources under `content/` and activate installed extensions through explicit `.extension.ts` files or reviewed Registry bindings. Compose inferred resources through typed imports. Build reusable TypeScript and CLI references, author templates with simpler sections and context bindings, and scaffold a site with the default configuration. Published package components activate on demand in the generated Solid Site, React and Next.js hosts.
- 152e620: Show verified example badges in React and Next hosts with `verifiedExamplesTheme` from `@docs-sdk-dev/react/verified-examples` and `@docs-sdk-dev/react/verified-examples.css`. A Web publication now records each example's verification on the artifact that shows it (`Artifact.exampleVerifications`), so React renders a theme's `ExampleStatus` after the example, as the Site does, without the semantic index. The badge text and styles now live in `@docs-sdk-dev/web/verified-examples`, which the Solid plugin uses too.
- a9206cf: Source-backed Views can set a title for the generated document independently of the View ID and route.
- 83600b5: Twoslash types now work in React and Next hosts, and keyboard readers can reach them.

  - Pass `annotateCode: createTwoslashAnnotator()` to Next's `buildPublication`, `buildNext` and `devNext`, or to `writeWebPublication`. The publication stores each `twoslash` block's types on its artifact as `codeAnnotations`, and the React renderer shows them without running TypeScript on the server. Import `@docs-sdk-dev/react/twoslash.css` for their styles.
  - Tab moves to the first typed identifier in a block, and the arrow keys, Home and End move between identifiers. The focused identifier shows its type and is described by the tooltip. The tooltip comes from `mountCodeTypes` in `@docs-sdk-dev/web/code-types`, shared by Site and React.
  - Annotated blocks keep their line numbers, and the lines that show a type or error under a code line leave the gutter empty.
  - The annotation types (`CodeAnnotations`, `CodeAnnotator`) now come from `@docs-sdk-dev/core`. `@docs-sdk-dev/web/code-block` still exports them, along with `annotatedCodeLines`. The Twoslash stylesheet moves to `@docs-sdk-dev/web/twoslash.css`, and `@docs-sdk-dev/solid/twoslash.css` imports it.

- 7a56c22: Share revision-pinned section citations across Reader, CLI, Site, MCP, and Ask AI. Enable a server-side public ranking adapter with local evidence, context filtering, cancellation, and native fallback. Publish revision-scoped public indexes with the optional Meilisearch adapter.
- 2933ec2: Discover TypeScript and TSX documents alongside Markdown, MDX and structured JSON. Publish typed semantic content through the existing compiler and Reader. Render native Solid or React views, combine them with a canonical semantic body, and use server and client components in Next.js App Router. A View can also present an existing authored file while retaining its document identity and portable output.
- 4d9c955: Add `verifiedExamplesTheme` from `@docs-sdk-dev/solid/verified-examples`, an opt-in plugin. It shows a badge after each example whose recorded checks passed, naming the checks and the exact software versions. Its `show` option can also flag failed or stale checks. Builds pass each page's recorded example verification to themes, and an `ExampleStatus` theme hook renders after each example. The default theme shows nothing.

### Patch Changes

- 883d920: Let generated package references include resolved SDK members, callable parameters, overload results, and documented defaults alongside emitted declarations.

  Hash large publication revisions incrementally while preserving the canonical revision format.

- 710a298: Install a product Skill for Docs Site, Docs Framework or Docs SDK. The Site Skill includes source-specific migration guidance. The website generates product and framework Quickstart prompts from shared Context and templates, and the creator includes project-level Agent guidance. Reader and framework packages ship scoped, version-matched manuals.
- c11c7f8: Resolve the direct imports of a shared source file once per native page discovery pass. Keep per-view provenance and source-boundary checks when traversing those resolved imports.
- dc4f550: Share the JSON command signatures between CLI dispatch, help and the CLI reference. Handle stdio MCP cancellation and pass its signal to local operations.
- 0620ba8: Index projected code fences when preparing a Site SSR publication so ordinary requests reuse their locations and text.
- 44672a0: Build browser enhancements from all compiled Site editions. Omit unused Island runtimes and feature entry points from the publication. Load the search dialog, appearance controls, mobile navigation enhancement and page transition code on interaction while keeping the static controls available.
- ec49cf0: Read text-only code blocks structurally for highlighting and Twoslash annotations. Preserve source offsets and display HTML character references as their decoded characters.
- 407f48c: Publish virtual module updates through Vite HMR. Use synchronous Node hooks for captured project inputs on compatible Node versions.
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
  - @docs-sdk-dev/linker@0.4.0
