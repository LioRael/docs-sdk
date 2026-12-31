# create-docs-sdk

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

### Patch Changes

- 8a09eff: `DocsPage` now writes the `tokens` of the theme passed to it, so a composed theme with brand colors changes React and Next.js pages without editing the root layout. Keep `themeTokenStyles(resolveTheme())` in the layout for the defaults. Pass host settings as `themeConfig` to keep them above the theme's tokens, or `themeConfig={false}` when the layout already writes the theme's tokens. The Next.js starter no longer passes theme tokens to its layout.

## 0.16.1

No changes in this release.

## 0.16.0

No changes in this release.

## 0.15.1

No changes in this release.

## 0.15.0

No changes in this release.

## 0.14.0

No changes in this release.

## 0.13.2

No changes in this release.

## 0.13.1

### Patch Changes

- Keep documentation controls and rendered examples from inheriting unrelated theme styles. Islands page actions and outline states now use the correct theme treatment. Example previews remain isolated by default; set `preview: { theme: "inherit" }` for trusted examples that should use the active documentation theme.

## 0.13.0

### Minor Changes

- 4e63a13: Choose Mark, Poster or Index for a new Islands homepage with `--landing`. Customize the content, links, artwork and sizing in the generated page. Existing screenshot layouts continue to work without changes.

## 0.12.2

### Patch Changes

- 6f50da2: Use TypeScript 7.1.2 in new Docs Site and Docs Framework projects without changing the SDK’s classic compiler API dependencies.

## 0.12.1

### Patch Changes

- Precompress generated React documentation JavaScript with Brotli at build time, reducing startup transfer size without moving compression work onto server startup. Gzip and identity remain available.

## 0.12.0

No changes in this release.

## 0.11.0

No changes in this release.

## 0.10.0

### Minor Changes

- 33e67b0: Compose Islands navigation from named views, reading choices, links and theme components. Use a palette or a brand color to derive both appearances. Sites using the products preset can list their preference controls in `site.theme.chrome.selectors`.

  Publish a component catalog from public exports with `componentDocs`, or generate token references and downloadable assets with `designSystemDocs`. Configure live examples with preview layouts, isolated styles, shared controls and local framework choices.

## 0.9.0

### Patch Changes

- fa2873d: Honor reading preferences in the generated Next.js Markdown and Agent routes and keep local links under the configured base path. The React starter now serves explicit homepages first, falls back to a visible page when no homepage exists, and preserves external redirects. New Solid sites use the same Vite version as Site and the Solid plugin.

## 0.8.1

No changes in this release.

## 0.8.0

### Minor Changes

- 1d455b8: Compose Site navigation and edition controls in theme slots. Named header and sidebar views appear in their declared regions. The default theme leaves undeclared navigation and edition controls empty. The sidebar and products presets provide opt-in layouts for authored sites.

## 0.7.1

No changes in this release.

## 0.7.0

### Minor Changes

- f099465: Add a configurable Islands landing hero with optional desktop and mobile previews. New standalone Sites include a customizable homepage; existing roots and application-host starters are unchanged.

  Desktop previews keep their aspect ratio and stay centered when the viewport limits their height. Set `entrance: true` to animate the visible panels on direct entry or reload above 760px. The entrance defaults to static and respects reduced motion.

### Patch Changes

- 50d650c: Use the generated project's `dev` and `build` scripts in the quickstart instructions.
- bf64356: Reuse one publication read for Next routing configuration and index document sections once when generating project declarations.

## 0.6.0

### Patch Changes

- 66b0356: Use TypeScript 7.0.2 for type checking in newly created Docs Site and Docs Framework projects. This does not change the SDK packages’ compiler API dependencies.

## 0.5.0

### Patch Changes

- 12c8099: Introduce the official product-docs Skill for building, reviewing and maintaining product manuals. The CLI guide and Site starter point agents to the standalone Skill.
- Keep existing Git metadata and staged files intact when initializing a project. Keep Solid-only client controls out of React Site bundles so a clean React starter builds without Solid installed.
- 769aaf6: Add directory and page navigation files, template section companions, captured code regions, and relative media and downloads. Generate project types at the same path across documentation hosts and expose a composable, opt-in Page Actions component for Solid and React.

  Support request-authorized conditional reading projections across HTML, Markdown and Agent outputs. Load code line styling only where it is used.

  Customize the generated React and Next.js hosts from `site/theme.mjs`. Use `docs guide` for the installed CLI's commands and install the official Skills from the repository.

## 0.4.0

### Minor Changes

- 4bd98f2: Write directly under `content/`, share scoped defaults, and mix curated navigation with automatic pages. Preview and apply authoring changes with `docs new`, `docs move`, `docs rename` and `docs fix`. Inspect composition with `docs explain`, generate project declarations with `docs typegen --project`, and discover version-matched guidance with `docs skills`.
- c425b90: Discover named Navigation Views from `*.navigation.ts` modules. Use `nav.directory()` to compose published pages and their folder ordering into a named view. Use `fromNavigation()` to publish reading preference values from stable navigation group IDs.

  The default theme resolves English, French and Simplified Chinese labels from the page's language. Override individual keys in `site/labels/<locale>.json`, register reusable packs through an Extension, or supply programmatic `site.labels`. Declare `role: "locale"` when the language edition dimension uses a name other than `locale`.

  The default React and Next.js page shells consume a published products view for product and section navigation, scoped page links, reading preferences and product search. Existing host layouts can use the shared Web navigation and search contracts directly.

- b26ad8f: **Breaking changes.** Declare producers with Source and collections with `from` in the default export of `docs.config.ts`. Use `@docs-sdk-dev/core/authoring` for documents and templates, `@docs-sdk-dev/core/sources` for producer adapters, and `@docs-sdk-dev/core/context` for Context grants and bindings. Activate Site theme layers through extensions. Published dimensions own finite reading choices and bound writes use the registered Dimension identity.

  Replace `docs inspect` with `docs explain` for documents and resources or `docs template inspect` for template bindings. Headless consumers use `@docs-sdk-dev/node/config` and `@docs-sdk-dev/node/git-source`. Source sessions and durable cache stores are available from `@docs-sdk-dev/node/sources`.

- 7405205: Add composable React document and content parts with dedicated server and client entry points. Share reading, feedback, semantic outline, navigation, search, dimensions and theme behaviors across native Web hosts. Next.js request views expose a filtered server runtime, and the React starter serves published resource assets. Verify the framework contract with independently installed Solid, React and Next.js packages.
- 76c559b: Share document and interaction infrastructure across native hosts. Site owns its Solid build and servers, and CLI owns the `docs` executable. Install CLI alongside Site to keep using `docs` or the compatibility `docs-site` command. Existing Site Solid adapter exports forward to Site. The new React and Next.js starters use the same compiler, configuration and Reader contracts.
- 7f314e7: Resolve SEO metadata and social cards from public documentation across Site, React, and Next.js. Discover scoped metadata defaults and social images in content, opt into document-specific PNG generation, and publish consistent canonical URLs, language alternates, indexing decisions, sitemap, robots, and JSON-LD. Inspect resolved metadata and actual Open Graph previews during Site development.
- a145ebf: Discover documentation resources under `content/` and activate installed extensions through explicit `.extension.ts` files or reviewed Registry bindings. Compose inferred resources through typed imports. Build reusable TypeScript and CLI references, author templates with simpler sections and context bindings, and scaffold a site with the default configuration. Published package components activate on demand in the generated Solid Site, React and Next.js hosts.
- 23c9830: Deploy a Docs Site with request-time rendering using `docs build --ssr` and `docs start`. The Node server uses the same routing, navigation, theme and compiled content as static deployments. The Quick Start and installed Skill cover both paths.
- 2933ec2: Discover TypeScript and TSX documents alongside Markdown, MDX and structured JSON. Publish typed semantic content through the existing compiler and Reader. Render native Solid or React views, combine them with a canonical semantic body, and use server and client components in Next.js App Router. A View can also present an existing authored file while retaining its document identity and portable output.

### Patch Changes

- 1465a9a: Share navigation, search, bound content and appearance behavior across the native hosts. React and Next.js gain published edition and mobile outline controls, customizable search and code parts, and on-demand OpenAPI request forms. The starter hosts support the same saved appearance preference as Site. Browser bundles can tree-shake unused Core compiler code, and Site loads the preference picker only where it is used.
- d2196b1: Update open pages in place after `devNext` rebuilds. `devNext` now announces each build over a loopback event stream, and `DocsDevRefresh` from `@docs-sdk-dev/next/server`, rendered once in the root layout, calls `router.refresh()` when the publication changes, so the page keeps its scroll and client state. A failed rebuild keeps the last good page and shows the error until a fix lands. The component renders nothing in production, and production builds leave its client code out. `docs.getBuildRevision()` returns the revision of the public publication a render reads. The Next starter's root layout renders `DocsDevRefresh`.
- 1522213: Ship the official task-oriented manual and Docs SDK skill with the CLI. Expose the installation guide as a version-matched documentation export and update the starter's local guide paths.
- 710a298: Install a product Skill for Docs Site, Docs Framework or Docs SDK. The Site Skill includes source-specific migration guidance. The website generates product and framework Quickstart prompts from shared Context and templates, and the creator includes project-level Agent guidance. Reader and framework packages ship scoped, version-matched manuals.
- 3998d7c: Declare edition and preference dimensions at project, semantic scope or logical document level. Inspect sparse availability and fallback reasons in Reader, the CLI and MCP. Site controls and bound content use the same qualified selections.

## 0.3.0

### Patch Changes

- 891099b: Configure semantic tokens, presets, appearance, density and contrast through site.theme. Solid adds ArticleHeader and Pagination slots. Site CSS now extends the bundled theme. Set site.theme.cssMode to "replace" to retain the previous replacement behavior.

## 0.2.0

No changes in this release.

## 0.1.0

### Minor Changes

- 8e2516c: Support configuration-free Markdown sites and typed root configuration with automatic collection and provider discovery. Add Docs Site and headless Solid integration entry points, query-backed placements and UI SDK appearance and clipboard actions.

## 0.0.3

### Patch Changes

- Publish the Docs SDK packages from GitHub Actions using npm Trusted Publishing.
