# @docs-sdk-dev/site

## 0.21.4

### Patch Changes

- Updated dependencies [c1c1096]
  - @docs-sdk-dev/web@0.21.4
  - @docs-sdk-dev/node@0.21.4
  - @docs-sdk-dev/react@0.21.4
  - @docs-sdk-dev/solid@0.21.4
  - @docs-sdk-dev/core@0.21.4
  - @docs-sdk-dev/reader@0.21.4
  - @docs-sdk-dev/typescript@0.21.4

## 0.21.3

### Patch Changes

- eab57a2: Stabilize the handoff from prerendered examples to live previews in WebKit. Distinguish selected tabs, keyboard focus and idle toolbar actions, and balance section links in narrow mobile menus.
- Updated dependencies [eab57a2]
  - @docs-sdk-dev/web@0.21.3
  - @docs-sdk-dev/node@0.21.3
  - @docs-sdk-dev/react@0.21.3
  - @docs-sdk-dev/solid@0.21.3
  - @docs-sdk-dev/core@0.21.3
  - @docs-sdk-dev/reader@0.21.3
  - @docs-sdk-dev/typescript@0.21.3

## 0.21.2

### Patch Changes

- 33e1447: Keep native file trees usable while a preview loads and distinguish empty folders from files. Add an optional `share` page action for copying public page links. Code annotators can now attach overlapping `notes` to ranges without changing copied text or hiding diagnostics.
- Updated dependencies [33e1447]
  - @docs-sdk-dev/core@0.21.2
  - @docs-sdk-dev/node@0.21.2
  - @docs-sdk-dev/web@0.21.2
  - @docs-sdk-dev/solid@0.21.2
  - @docs-sdk-dev/react@0.21.2
  - @docs-sdk-dev/typescript@0.21.2
  - @docs-sdk-dev/reader@0.21.2

## 0.21.1

### Patch Changes

- 72bab69: Open nested file lists with the keyboard even without JavaScript. Folder disclosures respect `defaultOpen`, and file and folder icons follow the directory hierarchy. Link cards place descriptions below their titles and stack in narrow containers. Markdown exports retain the full file tree, links and descriptions.
- Updated dependencies [72bab69]
  - @docs-sdk-dev/core@0.21.1
  - @docs-sdk-dev/web@0.21.1
  - @docs-sdk-dev/node@0.21.1
  - @docs-sdk-dev/react@0.21.1
  - @docs-sdk-dev/solid@0.21.1
  - @docs-sdk-dev/typescript@0.21.1
  - @docs-sdk-dev/reader@0.21.1

## 0.21.0

### Patch Changes

- 8d5c402: Resume reading in an embedded pane with an optional storage key. Retry a failed reference preview or feedback submission in place, and optionally lock a successful answer. Use the dev flag on PackageInstall to add development dependencies. Generated commands copy without a trailing newline, and CodeGroup shows each filename once.
- Updated dependencies [8d5c402]
  - @docs-sdk-dev/core@0.21.0
  - @docs-sdk-dev/web@0.21.0
  - @docs-sdk-dev/solid@0.21.0
  - @docs-sdk-dev/react@0.21.0
  - @docs-sdk-dev/node@0.21.0
  - @docs-sdk-dev/typescript@0.21.0
  - @docs-sdk-dev/reader@0.21.0

## 0.20.2

### Patch Changes

- Updated dependencies
  - @docs-sdk-dev/web@0.20.2
  - @docs-sdk-dev/node@0.20.2
  - @docs-sdk-dev/react@0.20.2
  - @docs-sdk-dev/solid@0.20.2
  - @docs-sdk-dev/core@0.20.2
  - @docs-sdk-dev/reader@0.20.2
  - @docs-sdk-dev/typescript@0.20.2

## 0.20.1

### Patch Changes

- Updated dependencies
  - @docs-sdk-dev/web@0.20.1
  - @docs-sdk-dev/node@0.20.1
  - @docs-sdk-dev/react@0.20.1
  - @docs-sdk-dev/solid@0.20.1
  - @docs-sdk-dev/core@0.20.1
  - @docs-sdk-dev/reader@0.20.1
  - @docs-sdk-dev/typescript@0.20.1

## 0.20.0

### Patch Changes

- @docs-sdk-dev/core@0.20.0
  - @docs-sdk-dev/node@0.20.0
  - @docs-sdk-dev/react@0.20.0
  - @docs-sdk-dev/reader@0.20.0
  - @docs-sdk-dev/solid@0.20.0
  - @docs-sdk-dev/typescript@0.20.0
  - @docs-sdk-dev/web@0.20.0

## 0.19.0

### Minor Changes

- 62c4299: Customize the Reference theme on Solid and React sites with grouped modules, symbol counts, branded navigation, guide and change pages, and an optional symbol search index. Readers can switch modules on mobile and keep their place in long API pages. Mixed sites with `referenceScopes` now show a Guides and API switcher for editions with both kinds of content. Choose a classic or Islands frame with referenceStyle. The guideSidebar option controls a guide-only directory that appears automatically for multiple guides. Both sections share the Islands tables and search dialog. SectionSearch can opt into suggestions with searchOnEmpty.

### Patch Changes

- Updated dependencies [62c4299]
  - @docs-sdk-dev/core@0.19.0
  - @docs-sdk-dev/node@0.19.0
  - @docs-sdk-dev/web@0.19.0
  - @docs-sdk-dev/react@0.19.0
  - @docs-sdk-dev/solid@0.19.0
  - @docs-sdk-dev/typescript@0.19.0
  - @docs-sdk-dev/reader@0.19.0

## 0.18.0

### Minor Changes

- 6fc982b: Run `docs studio` to open your local site with Studio in the DevTools toolbar. Projects with the private inline editor enter Edit mode on an authored page. Preview unsaved edits at desktop, tablet and phone widths, compare with the saved page, or keep the preview beside the editor. The panel follows the language of English and Simplified Chinese pages. Source previews show the diff while project checks run. Archiving checks links and keeps a restorable copy.

  Recover drafts in the same browser and resolve conflicting edits before saving. Use Page settings to change metadata, layout and supported MDX components in context. Edit existing links, dimension selectors and navigation views from their on-page menus.

  Review affected passages, examples and API references directly on the page. Check translations together and confirm each one independently. Use `docs autopilot references` and `docs autopilot acknowledge` to inspect or undo local decisions. Studio can suggest a draft note for a newly added optional parameter. Inspect checked proposals before applying or reverting them.

- e97d727: Browse API documentation in a three-column Reference layout on Solid and React Sites. Set `site.theme.preset` to `"reference"` or select document scopes with `site.theme.referenceScopes`. The filterable index uses the article's existing anchors, follows scrolling and collapses on narrow screens.

  Site preview now closes idle browser preconnections on shutdown so that Node 22 can finish serving a preview without waiting for a request that may never arrive.

### Patch Changes

- c349d09: Keep the highlighted headings visible in long page outlines while reading and when opening the compact outline.
- c4a2d06: Prevent a flash of unstyled content in WebKit when navigating between pages that use different stylesheets, including when returning to a previous page with caching disabled.
- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [6fc982b]
- Updated dependencies [e97d727]
- Updated dependencies [6fc982b]
  - @docs-sdk-dev/core@0.18.0
  - @docs-sdk-dev/web@0.18.0
  - @docs-sdk-dev/solid@0.18.0
  - @docs-sdk-dev/react@0.18.0
  - @docs-sdk-dev/node@0.18.0
  - @docs-sdk-dev/typescript@0.18.0
  - @docs-sdk-dev/reader@0.18.0

## 0.17.0

### Patch Changes

- Updated dependencies [27bbdd4]
- Updated dependencies [c382b92]
- Updated dependencies [5d24b86]
- Updated dependencies [568c625]
- Updated dependencies [8a09eff]
  - @docs-sdk-dev/core@0.17.0
  - @docs-sdk-dev/reader@0.17.0
  - @docs-sdk-dev/web@0.17.0
  - @docs-sdk-dev/typescript@0.17.0
  - @docs-sdk-dev/node@0.17.0
  - @docs-sdk-dev/react@0.17.0
  - @docs-sdk-dev/solid@0.17.0

## 0.16.1

### Patch Changes

- Updated dependencies [b51385e]
  - @docs-sdk-dev/react@0.16.1
  - @docs-sdk-dev/web@0.16.1
  - @docs-sdk-dev/node@0.16.1
  - @docs-sdk-dev/solid@0.16.1
  - @docs-sdk-dev/core@0.16.1
  - @docs-sdk-dev/reader@0.16.1
  - @docs-sdk-dev/typescript@0.16.1

## 0.16.0

### Minor Changes

- 49b1eba: Keep component behavior and visual styling separate. Standalone document components no longer set the visual layout of the tab indicator or embedded panel. Use Site's `site.theme.cssMode: "none"` to render the same document and keep its controls without loading the SDK's visual theme, including styles for lazily enhanced widgets. The default Islands theme remains enabled for ordinary sites.

### Patch Changes

- 49b1eba: Prevent an extra current-heading background when the Islands outline is already drawing the visible range. The shared range gradient and active text color remain.
- Updated dependencies [49b1eba]
- Updated dependencies [49b1eba]
  - @docs-sdk-dev/core@0.16.0
  - @docs-sdk-dev/node@0.16.0
  - @docs-sdk-dev/react@0.16.0
  - @docs-sdk-dev/solid@0.16.0
  - @docs-sdk-dev/web@0.16.0
  - @docs-sdk-dev/typescript@0.16.0
  - @docs-sdk-dev/reader@0.16.0

## 0.15.1

### Patch Changes

- 73117ec: Match the Islands selector popup placement and sliding option highlight in React and Next to the standalone site. Long or scrollable lists and reduced-motion users keep the non-animated highlight.
- Honor the same sidebar publication modes in React Site and Solid Site. Configure all, section, window, or auto; omission preserves the existing Next embed defaults.
- Updated dependencies [73117ec]
- Updated dependencies [3251c14]
- Updated dependencies
  - @docs-sdk-dev/react@0.15.1
  - @docs-sdk-dev/web@0.15.1
  - @docs-sdk-dev/node@0.15.1
  - @docs-sdk-dev/solid@0.15.1
  - @docs-sdk-dev/core@0.15.1
  - @docs-sdk-dev/reader@0.15.1
  - @docs-sdk-dev/typescript@0.15.1

## 0.15.0

### Patch Changes

- Let Include inherit the surrounding document dimensions or override individual axes for one nested reference. Compose Markdown, fenced code, Includes, and interactive components inside Tabs, Accordions, and Callouts.

  Align React and Solid Site dimension controls, reclaim space for empty setup controls, and keep the React/Next Islands frame inset evenly at both viewport edges.

- Updated dependencies
  - @docs-sdk-dev/core@0.15.0
  - @docs-sdk-dev/reader@0.15.0
  - @docs-sdk-dev/web@0.15.0
  - @docs-sdk-dev/node@0.15.0
  - @docs-sdk-dev/react@0.15.0
  - @docs-sdk-dev/solid@0.15.0
  - @docs-sdk-dev/typescript@0.15.0

## 0.14.0

### Patch Changes

- Updated dependencies
  - @docs-sdk-dev/react@0.14.0
  - @docs-sdk-dev/core@0.14.0
  - @docs-sdk-dev/node@0.14.0
  - @docs-sdk-dev/reader@0.14.0
  - @docs-sdk-dev/solid@0.14.0
  - @docs-sdk-dev/typescript@0.14.0
  - @docs-sdk-dev/web@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [ecaf4f3]
  - @docs-sdk-dev/web@0.13.2
  - @docs-sdk-dev/node@0.13.2
  - @docs-sdk-dev/react@0.13.2
  - @docs-sdk-dev/solid@0.13.2
  - @docs-sdk-dev/core@0.13.2
  - @docs-sdk-dev/reader@0.13.2
  - @docs-sdk-dev/typescript@0.13.2

## 0.13.1

### Patch Changes

- Keep documentation controls and rendered examples from inheriting unrelated theme styles. Islands page actions and outline states now use the correct theme treatment. Example previews remain isolated by default; set `preview: { theme: "inherit" }` for trusted examples that should use the active documentation theme.
- Updated dependencies
  - @docs-sdk-dev/core@0.13.1
  - @docs-sdk-dev/react@0.13.1
  - @docs-sdk-dev/solid@0.13.1
  - @docs-sdk-dev/web@0.13.1
  - @docs-sdk-dev/node@0.13.1
  - @docs-sdk-dev/typescript@0.13.1
  - @docs-sdk-dev/reader@0.13.1

## 0.13.0

### Minor Changes

- 4e63a13: Choose Mark, Poster or Index for a new Islands homepage with `--landing`. Customize the content, links, artwork and sizing in the generated page. Existing screenshot layouts continue to work without changes.

### Patch Changes

- @docs-sdk-dev/core@0.13.0
  - @docs-sdk-dev/node@0.13.0
  - @docs-sdk-dev/react@0.13.0
  - @docs-sdk-dev/reader@0.13.0
  - @docs-sdk-dev/solid@0.13.0
  - @docs-sdk-dev/typescript@0.13.0
  - @docs-sdk-dev/web@0.13.0

## 0.12.2

### Patch Changes

- @docs-sdk-dev/core@0.12.2
  - @docs-sdk-dev/node@0.12.2
  - @docs-sdk-dev/react@0.12.2
  - @docs-sdk-dev/reader@0.12.2
  - @docs-sdk-dev/solid@0.12.2
  - @docs-sdk-dev/typescript@0.12.2
  - @docs-sdk-dev/web@0.12.2

## 0.12.1

### Patch Changes

- Reuse Markdown projections across page compilers, keep equivalent heading and search evidence instead of parsing sections twice, and serialize each semantic entity's data once.
- Updated dependencies [aa7e426]
- Updated dependencies
  - @docs-sdk-dev/core@0.12.1
  - @docs-sdk-dev/node@0.12.1
  - @docs-sdk-dev/react@0.12.1
  - @docs-sdk-dev/solid@0.12.1
  - @docs-sdk-dev/typescript@0.12.1
  - @docs-sdk-dev/web@0.12.1
  - @docs-sdk-dev/reader@0.12.1

## 0.12.0

### Minor Changes

- 0b88018: Show related links, properties and source details through document presentation items. Declare `links` in frontmatter to get compact link buttons under the title. Move, reorder, restyle or hide any item by its stable ID with `presentation.items` in a page, `_meta.json`, a template or `site.theme.presentation`, and register custom renderers in a theme. Moving an item changes only the Web layout: Markdown, Reader and agent output keep the content. The Islands outline column now shows its table of contents, supplemental items and page actions in that order, and the `outline.after` slot sits before the actions. Skill pages show their references and source beside the outline. Add `configurationDocs()` and `environmentDocs()` presets that publish reference pages from a JSON Schema or a `.env.example` file without reading real environment files.

### Patch Changes

- Updated dependencies [8baa438]
- Updated dependencies [0b88018]
  - @docs-sdk-dev/node@0.12.0
  - @docs-sdk-dev/reader@0.12.0
  - @docs-sdk-dev/core@0.12.0
  - @docs-sdk-dev/web@0.12.0
  - @docs-sdk-dev/solid@0.12.0
  - @docs-sdk-dev/react@0.12.0
  - @docs-sdk-dev/typescript@0.12.0

## 0.11.0

### Minor Changes

- aa1b0e9: Compose navigation from named views, publish framework editions of component references, embed preview workspaces and read design tokens from CSS and trusted modules. Use `site.theme.palette: "green"` to select the original Islands colors. React Site users should list global reading preferences in `site.theme.chrome.selectors`.
- 1ddfc28: Support the optional local authoring integration in Site without loading it in production or requiring it at installation. The editor remains private and is not included in this npm release.
- 9575a70: Share region planning and preview controls across React Site and Solid Site. Register custom navigation actions through the theme, document typed Vue and Svelte entry points alongside React and Solid, and import grouped design tokens with local references.

  Pass the components option through docs init for either Site renderer.

- 19973a4: Use Slate as the default palette for the Islands theme. Projects can still select a palette, set brand colors, or override individual tokens. The official Docs SDK site keeps its green theme.

### Patch Changes

- Updated dependencies [aa1b0e9]
- Updated dependencies [1ddfc28]
- Updated dependencies [9575a70]
- Updated dependencies [b4b3422]
- Updated dependencies [19973a4]
  - @docs-sdk-dev/core@0.11.0
  - @docs-sdk-dev/solid@0.11.0
  - @docs-sdk-dev/react@0.11.0
  - @docs-sdk-dev/typescript@0.11.0
  - @docs-sdk-dev/node@0.11.0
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
- Updated dependencies [fadfc34]
  - @docs-sdk-dev/core@0.10.0
  - @docs-sdk-dev/node@0.10.0
  - @docs-sdk-dev/web@0.10.0
  - @docs-sdk-dev/solid@0.10.0
  - @docs-sdk-dev/react@0.10.0
  - @docs-sdk-dev/typescript@0.10.0
  - @docs-sdk-dev/reader@0.10.0

## 0.9.0

### Patch Changes

- 8ddf986: Use the exported `ManifestDocument` type to avoid repeating document declarations. Reduce memory use during semantic indexing and syntax highlighting, and check cached Site inputs in bounded batches.

  Reuse link destinations when updating navigation, load search controls while the dialog opens, and preserve collection vocabulary when searching a subset of the index.

- fa2873d: Keep large code listings readable and linkable in static HTML. Expand offscreen syntax colors as the reader approaches each block, while preserving the original text for copying.
- fa2873d: Serve the same contextual Markdown on Node, Vercel and Cloudflare for page URLs with reading preferences. Return a 404 for unavailable projections and include the site base path in the documentation API’s Markdown URLs.
- 727f242: Speed up the first page in SSR development by compiling requested routes and their dependencies on demand. Reuse TypeScript declaration extraction across restarts and defer code highlighting until render. Requesting a whole-site index or saving an edit still runs a full build.
- 52907ec: Keep the desktop landing preview within its available grid space and stabilize Islands tab labels during hover transitions.
- fa2873d: Load the header and reading preference popup code on interaction while keeping the current selection, keyboard focus and server-rendered navigation available.
- cb838aa: Speed up page discovery, navigation ordering, search indexing and TypeScript reference extraction. Builds reuse Markdown projections across pages while keeping relative links specific to each dynamic route.

  Keep navigation text stable while Inter loads on devices with a local copy. Plain Islands sites omit unused Geist font files.

  Reduce the published manifest, code highlighting markup and browser label payloads. The Site package ships compact Workbench and DevTools clients without their duplicate build inputs.

- 53a27e7: Keep explanatory Markdown out of native component preview frames that have a rendered first frame. Preserve the static component preview, portable Markdown, and fallbacks for previews that require activation.
- fa2873d: Keep the selected reading preferences when switching languages. Avoid duplicate sidebar pickers for document preferences bound to inline tabs. Close mobile navigation when keyboard focus moves into the article so focused links stay visible.
- fa2873d: Ship a versioned English and Simplified Chinese guide index in `@docs-sdk-dev/site/docs/index.md` so readers and agents can look up authoring, editions, search, navigation and appearance offline.
- Updated dependencies [8ddf986]
- Updated dependencies [fa2873d]
- Updated dependencies [fa2873d]
- Updated dependencies [73bc643]
- Updated dependencies [fa2873d]
- Updated dependencies [727f242]
- Updated dependencies [52907ec]
- Updated dependencies [cb838aa]
- Updated dependencies [53a27e7]
- Updated dependencies [fa2873d]
- Updated dependencies [7d36b03]
- Updated dependencies [fa2873d]
- Updated dependencies [fa2873d]
  - @docs-sdk-dev/reader@0.9.0
  - @docs-sdk-dev/core@0.9.0
  - @docs-sdk-dev/solid@0.9.0
  - @docs-sdk-dev/react@0.9.0
  - @docs-sdk-dev/web@0.9.0
  - @docs-sdk-dev/node@0.9.0
  - @docs-sdk-dev/typescript@0.9.0

## 0.8.1

### Patch Changes

- 7869d51: Keep Site edition switching free of stale status messages and position static edition menus next to their triggers. Let sites opt into edition entry links from shared pages.

  Keep the product menu out of single-product navigation, group adjacent sidebar links, and collapse inactive return-to-top actions in the default theme.

- Updated dependencies [7869d51]
  - @docs-sdk-dev/web@0.8.1
  - @docs-sdk-dev/node@0.8.1
  - @docs-sdk-dev/react@0.8.1
  - @docs-sdk-dev/solid@0.8.1
  - @docs-sdk-dev/core@0.8.1
  - @docs-sdk-dev/reader@0.8.1
  - @docs-sdk-dev/typescript@0.8.1

## 0.8.0

### Minor Changes

- 1d455b8: Compose Site navigation and edition controls in theme slots. Named header and sidebar views appear in their declared regions. The default theme leaves undeclared navigation and edition controls empty. The sidebar and products presets provide opt-in layouts for authored sites.

### Patch Changes

- 1d455b8: Use the native Dimension picker with the shared theme styling for documents with multiple same-language versions. Show language switches for available translations of the current version, with navigable links before hydration. Solid Dimension pickers accept a leading element, popup styling and an initial open state.
- Updated dependencies [1d455b8]
- Updated dependencies [1d455b8]
  - @docs-sdk-dev/core@0.8.0
  - @docs-sdk-dev/node@0.8.0
  - @docs-sdk-dev/web@0.8.0
  - @docs-sdk-dev/solid@0.8.0
  - @docs-sdk-dev/react@0.8.0
  - @docs-sdk-dev/typescript@0.8.0
  - @docs-sdk-dev/reader@0.8.0

## 0.7.1

### Patch Changes

- Updated dependencies [2003ce5]
  - @docs-sdk-dev/core@0.7.1
  - @docs-sdk-dev/react@0.7.1
  - @docs-sdk-dev/solid@0.7.1
  - @docs-sdk-dev/web@0.7.1
  - @docs-sdk-dev/node@0.7.1
  - @docs-sdk-dev/typescript@0.7.1
  - @docs-sdk-dev/reader@0.7.1

## 0.7.0

### Minor Changes

- f099465: Add a configurable Islands landing hero with optional desktop and mobile previews. New standalone Sites include a customizable homepage; existing roots and application-host starters are unchanged.

  Desktop previews keep their aspect ratio and stay centered when the viewport limits their height. Set `entrance: true` to animate the visible panels on direct entry or reload above 760px. The entrance defaults to static and respects reduced motion.

### Patch Changes

- 5d83148: Let authors opt into token and content transitions for document context switches, navigation between pages that share a template, and preview updates. Package Install can animate commands across package managers, and Islands article tabs share a sliding hover indicator.
- b4e73de: Enable local Dimension and package-manager transitions and shared hover feedback by default. Keep structural document transitions opt-in, and respect reduced motion and site or page opt-outs.
- 8828dcc: Allow a project to opt in to a native parser for plain Markdown builds. Reuse heading and search evidence when reopening a verified compiled-page cache, and reduce static search and code-highlight markup without changing rendered content.
- 6c37d7e: Avoid encoding and decoding an internal HTTP response body when rendering static Solid Site pages. Preserve Solid Start's request context and leave request-time rendering unchanged.
- 81c3f6a: Restore saved dimension grouping before the first paint, keep the sidebar links in place as controls initialize, and keep row dividers visible on hover. Give Reading Settings the same trigger, popup surface, and motion as the color mode selector while retaining its grouped form.
- Updated dependencies [0b568a8]
- Updated dependencies [8828dcc]
- Updated dependencies [4f1136d]
- Updated dependencies [bf64356]
- Updated dependencies [81c3f6a]
  - @docs-sdk-dev/react@0.7.0
  - @docs-sdk-dev/core@0.7.0
  - @docs-sdk-dev/node@0.7.0
  - @docs-sdk-dev/web@0.7.0
  - @docs-sdk-dev/solid@0.7.0
  - @docs-sdk-dev/typescript@0.7.0
  - @docs-sdk-dev/reader@0.7.0

## 0.6.0

### Patch Changes

- Use a shared card for static publications when one is available, and render built-in automatic Open Graph images on demand on the Node Site host. If your static deployment needs a generated card for each page, set `mode: "static"` in the image generation descriptor.

  Reuse identical heading slices and shared syntax colors in static output. Custom code palettes continue to use their own colors.

- 9b896bd: Collapse unused sidebar rows in the default Site theme and hide the redundant header link for a single section. On smaller screens, find Open as Markdown in the collapsible page outline, even when the page has no headings.
- Updated dependencies
- Updated dependencies [9b896bd]
- Updated dependencies [e059914]
- Updated dependencies
  - @docs-sdk-dev/core@0.6.0
  - @docs-sdk-dev/node@0.6.0
  - @docs-sdk-dev/web@0.6.0
  - @docs-sdk-dev/reader@0.6.0
  - @docs-sdk-dev/solid@0.6.0
  - @docs-sdk-dev/react@0.6.0
  - @docs-sdk-dev/typescript@0.6.0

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

- Keep existing Git metadata and staged files intact when initializing a project. Keep Solid-only client controls out of React Site bundles so a clean React starter builds without Solid installed.
- Updated dependencies [9d3c2cf]
- Updated dependencies [769aaf6]
- Updated dependencies [da274f9]
  - @docs-sdk-dev/reader@0.5.0
  - @docs-sdk-dev/core@0.5.0
  - @docs-sdk-dev/node@0.5.0
  - @docs-sdk-dev/web@0.5.0
  - @docs-sdk-dev/react@0.5.0
  - @docs-sdk-dev/solid@0.5.0
  - @docs-sdk-dev/typescript@0.5.0

## 0.4.0

### Minor Changes

- 3601088: Add `askAiTheme` from `@docs-sdk-dev/solid/ask-ai`, an opt-in plugin with an Ask AI button and dialog, and `createAskHandler` from `@docs-sdk-dev/reader/ask`, a provider-neutral `Request`/`Response` handler that finds the sections that match a question in the publication's search index, passes their Markdown to your model function, and returns the answer with links to its sources. The default theme is unchanged.
- 0504138: Add `bannerTheme` from `@docs-sdk-dev/solid/banner`, an opt-in announcement above the header. Readers can dismiss it, and it stays hidden until its `id` changes. The message takes one text or one per language. `composeThemes` combines theme plugins: renderers merge, and a later plugin wraps an earlier one's region. A region marked with `staticRegion` keeps soft navigation.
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
- 6182cce: `docs dev` updates open pages in place instead of reloading them. After a rebuild, a page whose HTML did not change stays as it is. A page that did change is swapped in through the Site's soft navigation and keeps its scroll position, focus and open accordions and disclosures; changed stylesheets are swapped without a flash, and the search index is read again. A page that cannot be updated in place, such as one with a new client script or without soft navigation, still reloads.
- bf8bbb3: Define documentation access policies with an existing host session. Publish public Docs Site pages statically and authorize protected content and assets at request time. Use the same authorized publication with Solid, React and Next.js.
- 8bb10e0: **Breaking changes.** Remove the Solid Site and Workbench forwarding APIs, the Core Reader entry points, and redundant theme constructors. Applications use the standalone Reader, the shared application and runtime contracts, and native framework document experiences. Rebuild publications created before heading offsets were indexed if consumers need heading-level excerpts.
- b3c7753: Edition URLs can lead with their values. The new, opt-in `urls` setting takes `editions: "values"` for `/fr/v2/cli/install/` or `/v2/cli/install/` (in `dimensions` order), `omitDefaults` to make the short URL of the default version and language canonical, and `redirectPairs` to redirect the previous pairs-style URLs after switching. Without `urls`, URLs are unchanged. Redirects, scope roots (including `/fr/cli/` and `/fr/`), links, the sitemap, switchers and search follow the new routes. The build rejects a value that would also read as a top-level section, a generated directory or another dimension's value, at the page that uses it. `docs migrate fumadocs` accepts Fumadocs i18n (`--locales`, `--default-locale`, `--i18n-parser`, `--hide-locale`). It writes locale editions and proposes the values style, so translated Fumadocs URLs keep working.
- 7405205: Add composable React document and content parts with dedicated server and client entry points. Share reading, feedback, semantic outline, navigation, search, dimensions and theme behaviors across native Web hosts. Next.js request views expose a filtered server runtime, and the React starter serves published resource assets. Verify the framework contract with independently installed Solid, React and Next.js packages.
- 488f94b: `frontmatter` in `docs.config.ts` checks every page's frontmatter against a Standard Schema, such as Zod, Valibot or ArkType. You can also give a function that picks a schema per page. A page that doesn't match fails with `DOCS_PAGE_INVALID` and the field's line. The validated fields Docs SDK doesn't read, schema defaults included, become the page's `meta`. Core exports `validateFrontmatter` for other hosts.
- 208ba42: Publish selected documentation targets, consume named navigation and semantic outlines through Reader, and build host-specific Solid experiences with typed server renderers and explicit island activation. Register portable content, facts, examples and validated operations through project configuration.

  Import complete Markdown exports from hosted legacy pages with `legacyPages` and `projectionFormat: "document"`. Relative links resolve against the original page URL, and published evidence tracks both source revisions.

  Register scope-aware native previews with portable Markdown and exact source views. Custom hosts can choose native hydration, manual activation, a shadow root or a separately hosted preview with a scoped context channel.

- e524a93: Add `imageZoomTheme` from `@docs-sdk-dev/solid/image-zoom`, an opt-in plugin that lets readers open content images enlarged in a dialog with the pointer or keyboard. Focus returns to the image when it closes. Images inside links keep their link, and pages without JavaScript are unchanged.
- 8ab9656: Render Site examples inline and expose preview and source tabs when example files are available. Declare source files with `defineExample({ files })`. Examples with declared controls can edit props alongside the live preview.
- dac66db: Schedule published island resources independently of module evaluation and activation. Components and examples can select a preload policy, and hosts can publish dependency plans and compatible server previews.
- c20ed3a: `docs start` and `docs dev` answer a page route with its published Markdown when the request's `Accept` header names `text/markdown` at least as highly as HTML. The response names the Markdown file with `Content-Location`. Page responses vary on `Accept`, and browsers keep receiving HTML.
- a767060: MDX pages can use project components declared with `defineComponent` in `docs.config.ts`. Each component takes literal props checked against its declaration and has a required Markdown projection. Published Markdown, search, `llms-full.txt` and agents read that projection. An optional Solid `web` module replaces the projection on the site as an island, once it is near the viewport. Readers without JavaScript keep the projection. Editing a projection recompiles the pages that use it, including in `docs dev`.
- 76c559b: Share document and interaction infrastructure across native hosts. Site owns its Solid build and servers, and CLI owns the `docs` executable. Install CLI alongside Site to keep using `docs` or the compatibility `docs-site` command. Existing Site Solid adapter exports forward to Site. The new React and Next.js starters use the same compiler, configuration and Reader contracts.
- 028de4f: Add Simplified Chinese guides to the official documentation and the bundled CLI manual. The default Site header uses UI SDK navigation menus for product and language links and supports an optional `site.githubUrl` for a GitHub link beside search. Keep the default-language entry links in navigation on pages without a locale.
- da7af3b: Page actions are available as an opt-in theme plugin. Compose `pageActionsTheme` from `@docs-sdk-dev/solid/page-actions` into a project theme, and import its stylesheet. Each page then offers Copy page, which copies the published Markdown, and Open in ChatGPT or Claude, which asks the assistant to read it from the site's URL. The default theme offers none. Enabled actions appear below the article title by default. Set `placement: "outline"` to add them to the default Site theme’s existing desktop outline actions. Pages with access rules offer no actions. A theme that overrides only `ArticleHeader` now keeps soft navigation. Native hosts can use `pageActions` and `copyPageMarkdown` from `@docs-sdk-dev/web/page-actions`.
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
- 6c318fe: In a terminal, `docs build`, `validate` and `check` print readable text, and errors show their code, `file:line`, message and source line. Piped output stays JSON. `--json` and `--format json|text` choose explicitly, and `docs --help` lists the everyday commands.
- 9a771a2: Share Solid page layouts between a static Site and an embedded application. Installed theme modules can place document regions, ship CSS and opt into a separate browser enhancement. Hosts can scope the same resolved theme tokens to an embedded panel.

  Export the default Site shell as `uiSdkTheme` and an opt-in responsive layout stylesheet for embedded applications.

- ef04033: Enable theme plugins with project-owned entries in `site/plugins/`. The built-in Image Zoom, Page Actions, Twoslash and Ask AI layers supply their styles and are available through the Site registry. Local layers can declare dependencies and load browser enhancements only on pages that render them. The default Site sets the reading direction for right-to-left locales.
- 23c9830: Deploy a Docs Site with request-time rendering using `docs build --ssr` and `docs start`. The Node server uses the same routing, navigation, theme and compiled content as static deployments. The Quick Start and installed Skill cover both paths.
- f11050e: Add `twoslashTheme` from `@docs-sdk-dev/solid/twoslash`, an opt-in plugin that shows TypeScript types in code blocks whose fence says `twoslash`. Twoslash checks each marked block at build time through `createTwoslashAnnotator` from `@docs-sdk-dev/typescript/twoslash`: readers see each identifier's type on hover, `// ^?` queries and declared `// @errors` under their line, and a block with an undeclared error fails the build with `DOCS_TWOSLASH`. Copying leaves the types out. Themes can supply other annotators through `annotateCode`. The default theme is unchanged.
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
- 65c8e5d: Remove the mobile “On this page” disclosure from the default Site and native React themes. The desktop page outline remains available.
- 5e6a940: Highlight source files in example Code tabs using the site's syntax palette. Load highlighting only when readers open the source and preserve the original text when copying.
- 1e859cb: Reduce the default Site's render-blocking CSS by publishing the full Geist license alongside the font files.
- ed46319: Simplify the default theme's mobile header with icon controls for search, GitHub, and the menu. Move the product and language navigation into the mobile menu, with link destinations available when JavaScript is disabled.
- 3141ba0: Let documentation example previews grow with their content. Give live previews more room, place optional property controls below the example, and use an unframed source-file selector.
- 6cd2667: Make example traces opt-in, place Reset in the preview toolbar, and keep inline property selectors and trace focus indicators inside their surfaces.
- cbfc345: Add a collapsible Trace panel to editable Site examples. Switch between Props and Trace from the preview toolbar, and show recent prop edits, resets, and scoped UI SDK changes.
- 218c4f1: Add the opt-in banner, page actions, image zoom and Ask AI plugins to React and Next hosts: `bannerTheme`, `pageActionsTheme`, `imageZoomTheme` and `askAiTheme` from `@docs-sdk-dev/react/banner`, `/page-actions`, `/image-zoom` and `/ask-ai`, with matching stylesheets. They take the Solid plugins' options and render the same markup. Their browser behavior and styles now live in `@docs-sdk-dev/web` (`mountBanner`, `mountImageZoom`, `mountAskAi` and the shared `banner.css`, `page-actions.css`, `image-zoom.css` and `ask-ai.css`), which the Solid plugins and Site assets now use too. `@docs-sdk-dev/react/theme` exports `composeThemes`. The default themes are unchanged.
- ff39d12: Use the UI SDK documentation site’s square surfaces for cards, code blocks, property references and related controls. Share code frame styles between native components and authored content.
- 0620ba8: Index projected code fences when preparing a Site SSR publication so ordinary requests reuse their locations and text.
- 44a70e2: Render compatible registered Solid and React examples in the initial Site HTML and retain the authored fallback for browser-only previews. Use smaller Latin font subsets and keep the independently packed browser Reader under its 8 KiB gzip budget.
- 44672a0: Build browser enhancements from all compiled Site editions. Omit unused Island runtimes and feature entry points from the publication. Load the search dialog, appearance controls, mobile navigation enhancement and page transition code on interaction while keeping the static controls available.
- a2f0343: Load interactive examples alongside page chrome and keep the example frame in place while its preview loads. Render the search trigger on the first paint and keep the same input while search features load.
- ec49cf0: Read text-only code blocks structurally for highlighting and Twoslash annotations. Preserve source offsets and display HTML character references as their decoded characters.
- 54c8555: The Twoslash type tooltip shows again when the reader moves the pointer after scrolling, instead of waiting for the pointer to leave and re-enter the identifier.
- 7a56c22: Share revision-pinned section citations across Reader, CLI, Site, MCP, and Ask AI. Enable a server-side public ranking adapter with local evidence, context filtering, cancellation, and native fallback. Publish revision-scoped public indexes with the optional Meilisearch adapter.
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
- Updated dependencies [490b260]
- Updated dependencies [bf8bbb3]
- Updated dependencies [8bb10e0]
- Updated dependencies [b8ad126]
- Updated dependencies [5aa76e8]
- Updated dependencies [9b63393]
- Updated dependencies [b3c7753]
- Updated dependencies [725bbef]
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
- Updated dependencies [9a695da]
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
- Updated dependencies [e7cf731]
- Updated dependencies [c11c7f8]
- Updated dependencies [56934a2]
- Updated dependencies [df06531]
- Updated dependencies [3998d7c]
- Updated dependencies [76936cd]
- Updated dependencies [efa365a]
- Updated dependencies [dc4f550]
- Updated dependencies [ff39d12]
- Updated dependencies [9a771a2]
- Updated dependencies [0620ba8]
- Updated dependencies [44a70e2]
- Updated dependencies [44672a0]
- Updated dependencies [f081425]
- Updated dependencies [a9206cf]
- Updated dependencies [da42ce5]
- Updated dependencies [a2f0343]
- Updated dependencies [ec49cf0]
- Updated dependencies [f11050e]
- Updated dependencies [83600b5]
- Updated dependencies [7a56c22]
- Updated dependencies [2933ec2]
- Updated dependencies [407f48c]
- Updated dependencies [4d9c955]
- Updated dependencies [645b64c]
  - @docs-sdk-dev/reader@0.4.0
  - @docs-sdk-dev/solid@0.4.0
  - @docs-sdk-dev/web@0.4.0
  - @docs-sdk-dev/core@0.4.0
  - @docs-sdk-dev/node@0.4.0
  - @docs-sdk-dev/typescript@0.4.0

## 0.3.0

### Minor Changes

- 891099b: Configure semantic tokens, presets, appearance, density and contrast through site.theme. Solid adds ArticleHeader and Pagination slots. Site CSS now extends the bundled theme. Set site.theme.cssMode to "replace" to retain the previous replacement behavior.

### Patch Changes

- Updated dependencies [8a4c159]
- Updated dependencies [011d4c4]
- Updated dependencies [380b120]
- Updated dependencies [c8aaef3]
- Updated dependencies [7aa1b54]
- Updated dependencies [cd5cfcc]
- Updated dependencies [11d235b]
- Updated dependencies [f773d3c]
- Updated dependencies [5a45639]
- Updated dependencies [f3cd391]
- Updated dependencies [44ae069]
- Updated dependencies [abe6130]
- Updated dependencies [e536868]
- Updated dependencies [07c3a77]
- Updated dependencies [aa23a0d]
- Updated dependencies [5bb5d29]
- Updated dependencies [00cb029]
- Updated dependencies [548eb61]
- Updated dependencies [b74fd59]
- Updated dependencies [2722937]
- Updated dependencies [ab45875]
- Updated dependencies [772eb63]
- Updated dependencies [3483707]
- Updated dependencies [3f51dcd]
- Updated dependencies [c85075d]
- Updated dependencies [732803c]
- Updated dependencies [bb32404]
- Updated dependencies [a29b441]
- Updated dependencies [46387ac]
- Updated dependencies [5e07aa3]
- Updated dependencies [4b3a5bf]
- Updated dependencies [89d1499]
- Updated dependencies [906ce8d]
- Updated dependencies [8f5256f]
- Updated dependencies [8c7c97b]
- Updated dependencies [511d5c6]
- Updated dependencies [118ddd6]
- Updated dependencies [9ed2615]
- Updated dependencies [006a28e]
- Updated dependencies [e0ee3b8]
- Updated dependencies [a6c4c19]
- Updated dependencies [b294c68]
- Updated dependencies [600e0e5]
- Updated dependencies [a466831]
- Updated dependencies [e965b1e]
- Updated dependencies [b132685]
- Updated dependencies [0aff4e4]
- Updated dependencies [46a9bb9]
- Updated dependencies [5903898]
- Updated dependencies [2f25cd9]
- Updated dependencies [54a0c6e]
- Updated dependencies [bcd834b]
- Updated dependencies [dc43118]
- Updated dependencies [01686be]
- Updated dependencies [ffa59d6]
- Updated dependencies [99e9c6b]
- Updated dependencies [a5b2ebc]
- Updated dependencies [6344517]
- Updated dependencies [a089ed1]
- Updated dependencies [6294cda]
- Updated dependencies [34ae7ec]
- Updated dependencies [e432d18]
- Updated dependencies [e053846]
- Updated dependencies [b25af07]
- Updated dependencies [55dd7e3]
- Updated dependencies [b4f188a]
- Updated dependencies [f065497]
- Updated dependencies [6471e2d]
- Updated dependencies [a06eab1]
- Updated dependencies [6171a23]
- Updated dependencies [4b236fc]
- Updated dependencies [c168cd3]
- Updated dependencies [1331489]
- Updated dependencies [d1a9461]
- Updated dependencies [2899399]
- Updated dependencies [ae85344]
- Updated dependencies [0189f81]
- Updated dependencies [32b704b]
- Updated dependencies [ef22176]
- Updated dependencies [e9be9ea]
- Updated dependencies [f38329a]
- Updated dependencies [6fffda9]
- Updated dependencies [9eab86c]
- Updated dependencies [e4f05cd]
- Updated dependencies [4dc8bb3]
- Updated dependencies [f107d7e]
- Updated dependencies [37281db]
- Updated dependencies [f629feb]
- Updated dependencies [7a45c87]
- Updated dependencies [dbfcd58]
- Updated dependencies [7dc8095]
- Updated dependencies [e150237]
- Updated dependencies [70953b2]
- Updated dependencies [891099b]
- Updated dependencies [a3d88d9]
- Updated dependencies [7172935]
- Updated dependencies [db6c389]
- Updated dependencies [93bd650]
- Updated dependencies [7d7148c]
- Updated dependencies [258f880]
- Updated dependencies [a6c22df]
- Updated dependencies [3e6c114]
- Updated dependencies [f181c3f]
- Updated dependencies [ecfab36]
  - @docs-sdk-dev/solid@0.3.0
  - @docs-sdk-dev/cli@0.3.0

## 0.2.0

### Patch Changes

- Updated dependencies [23cc22d]
- Updated dependencies [590baa2]
- Updated dependencies [fe18e24]
- Updated dependencies [92ad88f]
- Updated dependencies [69c73cb]
- Updated dependencies [780fa5f]
- Updated dependencies [0218d04]
- Updated dependencies [672633a]
- Updated dependencies [5fff745]
- Updated dependencies [95bba61]
  - @docs-sdk-dev/solid@0.2.0
  - @docs-sdk-dev/cli@0.2.0

## 0.1.0

### Minor Changes

- 8e2516c: Support configuration-free Markdown sites and typed root configuration with automatic collection and provider discovery. Add Docs Site and headless Solid integration entry points, query-backed placements and UI SDK appearance and clipboard actions.

### Patch Changes

- Updated dependencies [dc3dfcd]
- Updated dependencies [8864f92]
- Updated dependencies [b9dc223]
- Updated dependencies [ac981b1]
- Updated dependencies [2ef8f36]
- Updated dependencies [4c4f205]
- Updated dependencies [7be89c8]
- Updated dependencies [18a9e83]
- Updated dependencies [78e3181]
- Updated dependencies [652ccfb]
- Updated dependencies [8520a7e]
- Updated dependencies [8588bd8]
- Updated dependencies [a231a18]
- Updated dependencies [8e2516c]
- Updated dependencies [d04e569]
- Updated dependencies [b338471]
- Updated dependencies [0da35b3]
- Updated dependencies [58a859b]
- Updated dependencies [cb54118]
- Updated dependencies [ca9ed9a]
- Updated dependencies [701153a]
- Updated dependencies [c3c3fe5]
- Updated dependencies [123e693]
- Updated dependencies [c477289]
- Updated dependencies [8b42277]
- Updated dependencies [7c767ff]
- Updated dependencies [0a130b8]
- Updated dependencies [e025bc4]
- Updated dependencies [9310c61]
- Updated dependencies [79718ed]
- Updated dependencies [faefe80]
- Updated dependencies [24e0789]
- Updated dependencies [ea359a7]
- Updated dependencies [db58dd9]
- Updated dependencies [38d0cd6]
- Updated dependencies [c03a26a]
- Updated dependencies [5273bce]
- Updated dependencies [7103a73]
- Updated dependencies [977f3d7]
- Updated dependencies [66aafa0]
- Updated dependencies [209ec84]
- Updated dependencies [b00524e]
- Updated dependencies [f6c101e]
- Updated dependencies [aaed196]
- Updated dependencies [cc87ae3]
- Updated dependencies [da8cc0a]
- Updated dependencies [d4d9626]
- Updated dependencies [1db7205]
- Updated dependencies [64f633c]
- Updated dependencies [44e797f]
- Updated dependencies [b8b92e6]
- Updated dependencies [1223961]
- Updated dependencies [5805383]
- Updated dependencies [94cc560]
- Updated dependencies [167d73e]
- Updated dependencies [c042e72]
- Updated dependencies [54ea7e6]
- Updated dependencies [bdf19fa]
- Updated dependencies [e0193f7]
- Updated dependencies [5a7e252]
- Updated dependencies [65c5458]
- Updated dependencies [d388b39]
- Updated dependencies [4027ed6]
- Updated dependencies [4ba9484]
- Updated dependencies [c8330bc]
- Updated dependencies [7865ed1]
- Updated dependencies [db20b4c]
- Updated dependencies [78e3181]
- Updated dependencies [e90b8f5]
- Updated dependencies [4643467]
- Updated dependencies [6313c63]
- Updated dependencies [af1e42e]
- Updated dependencies [1c00b27]
- Updated dependencies [4d56b57]
- Updated dependencies [b0937b0]
- Updated dependencies [4e46859]
- Updated dependencies [4882fe8]
- Updated dependencies [e60ae37]
- Updated dependencies [aaff75a]
- Updated dependencies [8fbac4a]
- Updated dependencies [8a59045]
- Updated dependencies [f57a2c1]
- Updated dependencies [f05680f]
- Updated dependencies [3dc358a]
  - @docs-sdk-dev/cli@0.1.0
  - @docs-sdk-dev/solid@0.1.0
