# @docs-sdk-dev/reader

## 0.21.4

No changes in this release.

## 0.21.3

No changes in this release.

## 0.21.2

No changes in this release.

## 0.21.1

No changes in this release.

## 0.21.0

No changes in this release.

## 0.20.2

No changes in this release.

## 0.20.1

No changes in this release.

## 0.20.0

No changes in this release.

## 0.19.0

No changes in this release.

## 0.18.0

No changes in this release.

## 0.17.0

No changes in this release.

## 0.16.1

No changes in this release.

## 0.16.0

No changes in this release.

## 0.15.1

No changes in this release.

## 0.15.0

### Minor Changes

- Let Include inherit the surrounding document dimensions or override individual axes for one nested reference. Compose Markdown, fenced code, Includes, and interactive components inside Tabs, Accordions, and Callouts.

  Align React and Solid Site dimension controls, reclaim space for empty setup controls, and keep the React/Next Islands frame inset evenly at both viewport edges.

## 0.14.0

No changes in this release.

## 0.13.2

No changes in this release.

## 0.13.1

No changes in this release.

## 0.13.0

No changes in this release.

## 0.12.2

No changes in this release.

## 0.12.1

No changes in this release.

## 0.12.0

### Minor Changes

- 0b88018: Show related links, properties and source details through document presentation items. Declare `links` in frontmatter to get compact link buttons under the title. Move, reorder, restyle or hide any item by its stable ID with `presentation.items` in a page, `_meta.json`, a template or `site.theme.presentation`, and register custom renderers in a theme. Moving an item changes only the Web layout: Markdown, Reader and agent output keep the content. The Islands outline column now shows its table of contents, supplemental items and page actions in that order, and the `outline.after` slot sits before the actions. Skill pages show their references and source beside the outline. Add `configurationDocs()` and `environmentDocs()` presets that publish reference pages from a JSON Schema or a `.env.example` file without reading real environment files.

## 0.11.0

No changes in this release.

## 0.10.0

No changes in this release.

## 0.9.0

### Patch Changes

- 8ddf986: Use the exported `ManifestDocument` type to avoid repeating document declarations. Reduce memory use during semantic indexing and syntax highlighting, and check cached Site inputs in bounded batches.

  Reuse link destinations when updating navigation, load search controls while the dialog opens, and preserve collection vocabulary when searching a subset of the index.

- 73bc643: Serve the selected Markdown variant on hybrid Vercel and Cloudflare deployments. Keep generated redirects when staging a Cloudflare deployment at the site root. Use `docs read --format markdown` to print just the requested page, section or heading. See all retrieval modes with `docs context --help`. Update the bundled host and Reader guides.
- cb838aa: Speed up page discovery, navigation ordering, search indexing and TypeScript reference extraction. Builds reuse Markdown projections across pages while keeping relative links specific to each dynamic route.

  Keep navigation text stable while Inter loads on devices with a local copy. Plain Islands sites omit unused Geist font files.

  Reduce the published manifest, code highlighting markup and browser label payloads. The Site package ships compact Workbench and DevTools clients without their duplicate build inputs.

- fa2873d: Apply default reading choices consistently in search and retrieval evaluation. Skip profile and compatibility combinations that cannot be published before counting the page's context limit. Reject unavailable resource choices while keeping remembered preferences when switching a parent dimension.

## 0.8.1

No changes in this release.

## 0.8.0

No changes in this release.

## 0.7.1

No changes in this release.

## 0.7.0

No changes in this release.

## 0.6.0

### Minor Changes

- e059914: Remove `defineView` from `@docs-sdk-dev/core/authoring` and `@docs-sdk-dev/reader/collection`. Use `defineSourceView` to query Source records and `defineDocumentView` to place a query over published documents. Compose document bodies with an Include in an authored document, or pass a `ContentView` from `@docs-sdk-dev/reader` to `docs.compose(view)`. Headless hosts that supply records under a source name use `defineQueryView` from `@docs-sdk-dev/reader/collection`.

  Remove the legacy `provider` value reference, `value.provider(...)` and `values.providers`. Register trusted calculations in `values.computed` and read them with `{{compute.name}}` or `value.compute(name)`. The trusted computation type is now `ValueComputation`.

## 0.5.0

### Minor Changes

- 9d3c2cf: Compose documents with typed Props, isolated State, reactive bindings, and explicit session snapshots. Pinned package exports can opt in to document composition and use controls registered by the consumer. Use `DocumentProp` for fragment and document input declarations and `Arguments` for their values.
- 769aaf6: Add directory and page navigation files, template section companions, captured code regions, and relative media and downloads. Generate project types at the same path across documentation hosts and expose a composable, opt-in Page Actions component for Solid and React.

  Support request-authorized conditional reading projections across HTML, Markdown and Agent outputs. Load code line styling only where it is used.

  Customize the generated React and Next.js hosts from `site/theme.mjs`. Use `docs guide` for the installed CLI's commands and install the official Skills from the repository.

## 0.4.0

### Minor Changes

- 3601088: Add `askAiTheme` from `@docs-sdk-dev/solid/ask-ai`, an opt-in plugin with an Ask AI button and dialog, and `createAskHandler` from `@docs-sdk-dev/reader/ask`, a provider-neutral `Request`/`Response` handler that finds the sections that match a question in the publication's search index, passes their Markdown to your model function, and returns the answer with links to its sources. The default theme is unchanged.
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

- 8bb10e0: **Breaking changes.** Remove the Solid Site and Workbench forwarding APIs, the Core Reader entry points, and redundant theme constructors. Applications use the standalone Reader, the shared application and runtime contracts, and native framework document experiences. Rebuild publications created before heading offsets were indexed if consumers need heading-level excerpts.
- 5aa76e8: Consume pinned documentation independently of the Site and compiler, resolve public exports and third-party guides against installed software, and review upgrade evidence. Docs MCP now exposes Context and Check by default. Start it with `--advanced` to retain full operation discovery.
- 8518cbd: Read pinned documentation by identity and install location. Generate component pages from local TypeScript exports, override them with authored pages, and bind project templates to Markdown, MDX and native JSON. Publish named exports with `docs module publish`.

  Discover resource variants, review their transformation paths, verify sparse coverage and open the emitted variants from a pinned Reader. Resolve incomparable selectors with explicit priority. Compare a published agent skill with an installed copy before updating local references.

- 7405205: Add composable React document and content parts with dedicated server and client entry points. Share reading, feedback, semantic outline, navigation, search, dimensions and theme behaviors across native Web hosts. Next.js request views expose a filtered server runtime, and the React starter serves published resource assets. Verify the framework contract with independently installed Solid, React and Next.js packages.
- 208ba42: Publish selected documentation targets, consume named navigation and semantic outlines through Reader, and build host-specific Solid experiences with typed server renderers and explicit island activation. Register portable content, facts, examples and validated operations through project configuration.

  Import complete Markdown exports from hosted legacy pages with `legacyPages` and `projectionFormat: "document"`. Relative links resolve against the original page URL, and published evidence tracks both source revisions.

  Register scope-aware native previews with portable Markdown and exact source views. Custom hosts can choose native hydration, manual activation, a shadow root or a separately hosted preview with a scoped context channel.

- 16d31cb: Declare type, build and browser render checks on native documentation examples. Run the requested checks for trusted projects with `docs verify-examples --allow-execute`.
- bb7ee5c: Publish a product navigation view with product, section, and sidebar groups. The default Site theme renders the view as a UI SDK brand menu, section links and a scoped sidebar, with static link fallbacks. Site search can limit results to the active product. Navigation groups now support an optional localized description, available from the Reader's published placements.
- b9cb60c: Start a project with `docs init`, serve a directory of Markdown, and compose documentation, knowledge base, changelog, component, SDK and API presets. Preview registry resources and copy theme, layout, component renderers or page rendering into project-owned sources. Run an isolated build and evaluate its captured output while a development server remains active.

  Publish a changelog and RSS from immutable Git history, and opt into a dedicated experimental WebMCP tool page with static Markdown links.

  Development builds reuse verified deterministic source extractions across snapshots. TypeScript components and OpenAPI participate with data-only options. Custom source adapters can declare the same tracked-input contract.

  Registered computed value references support portable JSON arguments across Markdown, MDX, native content and typed templates. Published dependency receipts retain parameterized and nested reads.

  Site config and Solid theme modules share full theme composition through `defineTheme`. Use `defineTokens` for visual presets. Existing token and Solid theme call sites remain compatible.

  Edition and preference axes can be declared together using `defineDimensions`. Published preferences use the existing Reader policy without multiplying document identities.
  Publish documentation from locked Notion, Sanity and Contentful response snapshots with optional source adapters. Preserve upstream records as semantic facts and read generated articles offline.

- a145ebf: Discover documentation resources under `content/` and activate installed extensions through explicit `.extension.ts` files or reviewed Registry bindings. Compose inferred resources through typed imports. Build reusable TypeScript and CLI references, author templates with simpler sections and context bindings, and scaffold a site with the default configuration. Published package components activate on demand in the generated Solid Site, React and Next.js hosts.
- 3998d7c: Declare edition and preference dimensions at project, semantic scope or logical document level. Inspect sparse availability and fallback reasons in Reader, the CLI and MCP. Site controls and bound content use the same qualified selections.
- a9206cf: Source-backed Views can set a title for the generated document independently of the View ID and route.
- da42ce5: Publish grouped, edition-aware Source and Collection views, compose authored views by stable identity, and discover multi-file examples. Declare browser grants and resource dimensions from one project context. Review and replay versioned derivations across resources and templates. Use the registry CLI to preview and apply supported resources.
- 7a56c22: Share revision-pinned section citations across Reader, CLI, Site, MCP, and Ask AI. Enable a server-side public ranking adapter with local evidence, context filtering, cancellation, and native fallback. Publish revision-scoped public indexes with the optional Meilisearch adapter.
- 2933ec2: Discover TypeScript and TSX documents alongside Markdown, MDX and structured JSON. Publish typed semantic content through the existing compiler and Reader. Render native Solid or React views, combine them with a canonical semantic body, and use server and client components in Next.js App Router. A View can also present an existing authored file while retaining its document identity and portable output.

### Patch Changes

- cb9f487: Preserve nested Notion quotes and attachment order in captured documents. Nested audio and video retain their position as authorized links or policy-filtered captions, with located projection losses. Validate compute argument arrays as portable JSON before reading their elements, and report a located error for accessor-backed arrays or arrays with additional properties.
- 710a298: Install a product Skill for Docs Site, Docs Framework or Docs SDK. The Site Skill includes source-specific migration guidance. The website generates product and framework Quickstart prompts from shared Context and templates, and the creator includes project-level Agent guidance. Reader and framework packages ship scoped, version-matched manuals.
- 44a70e2: Render compatible registered Solid and React examples in the initial Site HTML and retain the authored fallback for browser-only previews. Use smaller Latin font subsets and keep the independently packed browser Reader under its 8 KiB gzip budget.
