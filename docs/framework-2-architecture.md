# Docs Framework 2.0

This branch starts at `c870dc5b`, which includes Convention-first DX (PR #561) and Production Readiness (PR #562). Their acceptance records document the inherited localization, discovered resources, derived dimensions, search adapter, documentation events and theme plugin behavior. Framework 2.0 consumes those contracts through the existing producer and publication paths. [Convention-first DX](./convention-first-dx-acceptance.md) · [Production Readiness](./production-readiness.md)

## Package direction

Arrows indicate dependencies. Dashed arrows indicate integrations a host optionally installs.

```mermaid
flowchart TD
  Site --> Solid
  Site --> Node
  Next --> React
  Next --> Node
  Host[Custom application] --> Solid
  Host --> React
  Host -.-> Vite
  Vite --> Node
  Vite --> Web
  Solid --> Web
  React --> Web
  Web --> Core
  Web --> Reader
  Node --> Core
  Core --> Reader
```

Reader owns portable document, heading, query and semantic reads. Its Node transport remains a separate entry. Core owns compilation, projections, contracts, indexing and impact. Node captures the project, discovers resources, compiles and prepares publications. Web provides the shared application and presentation contract. Solid and React add native implementations. Site owns the standalone development server, HTML output, request renderer and deployment. Next owns App Router integration and authoring refresh. The optional Vite plugin uses the host's server and compilers and emits only Docs assets.

## Public contracts

| Need                                                             | Entry                                                             |
| ---------------------------------------------------------------- | ----------------------------------------------------------------- |
| Open, verify or read a publication and semantic shards           | `@docs-sdk-dev/reader`                                            |
| Query a published index or collection                            | `@docs-sdk-dev/reader/search`, `@docs-sdk-dev/reader/collection`  |
| Compile, project or inspect source changes                       | `@docs-sdk-dev/core` and `@docs-sdk-dev/core/authoring`           |
| Open an application and authorize a request                      | `@docs-sdk-dev/web/application`                                   |
| Create a headless runtime and resolve or present a page          | `@docs-sdk-dev/web/runtime`                                       |
| Adapt compiled output to the Reader runtime                      | `@docs-sdk-dev/web/compiled-publication`                          |
| Bind a runtime to a framework                                    | Solid root, React `/client`                                       |
| Render a full page, panel, dialog or embedded document           | Solid and React `/experience`                                     |
| Render a pre-resolved page in React Server Components            | React `/server`                                                   |
| Compose a document from its title, content, outline and metadata | Solid `/document`, React `/document` and `/document-client`       |
| Use Site conventions and typed Vite customization                | Site CLI and `@docs-sdk-dev/site/config`                          |
| Add Docs to an existing Vite build                               | `@docs-sdk-dev/vite`, with types from `@docs-sdk-dev/vite/client` |
| Adapt to App Router request and build lifecycles                 | `@docs-sdk-dev/next/server` and `@docs-sdk-dev/next/build`        |

Application opens the current source. Each request selects one already-authorized view of that revision, owns optional preferences and releases its runtime when the request ends. A runtime owns lookup, cancellable reads, cache and prefetch. Metadata resolution can complete without a body or search read. The page model includes separate Markdown, compiled document, context and resource reads. A document instance owns navigation history, section selection, outline, scroll and island lifecycle. Embedded surfaces keep anchors and navigation local unless the host opts into router or URL integration. Full pages retain canonical anchors by default.

Site and the protected Next host reuse that scope and visibility contract. Site retains its static rendering strategy and shares the Solid section frame, navigation contracts and presentation models. Its own Vite builds keep entry points, environment, output and transforms under Site control. Explicit plugin configuration disables Web bundle reuse where plugin inputs cannot be established. The host Vite integration reuses Node compilation, type generation, resource discovery, asset emission and updates through the already-running Vite server.

## Removed code

- The Solid reverse import of Site, `solid/legacy-site`, Solid root `buildSite` and `searchFiles`, and the Solid Workbench forwarding implementation.
- The Core `/reader`, `/document-reader` and `/collection` forwarding entries, root Reader constructors, publication heading parsing on demand, and the old source snapshot digest fallback.
- The Solid `SiteTheme` and `defineSolidTheme` aliases, the `solid/theme-definition` subpath, and the token-preset overload of `defineTheme`.
- Web root and React root forwarding barrels, shared constructor forwarding by the frameworks, and Solid's identical Web-behavior forwarding paths for agent actions, anchors, reference, island adapter, publication and scroll spy. The React validation wrapper was also removed.
- Positional runtime creation, the deprecated built-in browser Context adapter, and Next's duplicate private-page authorization path.

The architecture gate checks package edges, source and generated imports, computed imports, the React/Next client closure, retired module resolution and named exports. The public API snapshot pins subpaths and declaration signatures. Packed tests check actual install behavior and tarball files.

## Independent consumer acceptance

| Verification                                                                                                | Executable                                             |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Zero-config Site SSG and request-time SSR with a custom Vite plugin                                         | `bun run test:vite-pack`                               |
| Existing Solid and React Vite apps with generated types, compiled docs, search, live islands and hot reload | `bun run test:vite-pack`                               |
| Installed Solid SSR, standalone React and Next App Router production integrations                           | `DOCS_FRAMEWORK_BROWSER=1 bun run test:framework-pack` |
| Framework runtime without Vite, standalone Reader, custom headless scope, extension install and activation  | `bun run test:pack`                                    |
| Multiple instances with Context, local URLs, scoped search, island disposal and restored dialog focus       | `bunx playwright test tests/document-surfaces.spec.ts` |

A fresh checkout compiled and typechecked the workspace, passed all four architecture gates and packed 14 tarballs. The independently installed Reader had zero transitive packages and a pinned-reader browser bundle of 8,151 gzip bytes.

The full Node suite passed 884 tests. The live Meilisearch case requires a disposable endpoint and was skipped. Chromium passed 214 of 215 cases in the full run. The remaining resource-preload case passed on its individual rerun and passed three times after giving its pointer test a deterministic starting position. The Site, native framework and Vite installed-consumer suites completed successfully.

The official build checked 286 English and Chinese pairs and 2,284 declaration anchors. The documentation contracts and Site audit passed with zero warnings, and the retrieval evaluation reached Recall@3 of 1.0 with 25 correct citations.

In the six paired 1,000-page Site edit trials against `c870dc5b`, the candidate's median runtime was **0.783×** the baseline. Both checkouts reproduced their own clean inventories. Use `DOCS_BENCH_MAX_SLOWDOWN=1.25 node scripts/bench-site-pair.mjs BASELINE CANDIDATE BASELINE 6 edit` after building the package declarations in both worktrees.

The separate request projection benchmark used 300 documents and 1,200 sections with 18 interleaved samples per condition. Metadata-only median changed from 93.00 ms to 1.30 ms and P95 from 101.87 ms to 3.32 ms. Materialized median changed from 92.19 ms to 95.13 ms and P95 from 101.48 ms to 107.95 ms. These samples measure the projection in-process. Run `node scripts/bench-request-publication.mjs BASELINE CANDIDATE` to reproduce.

The independent Solid Vite fixture built in 4,067 ms and emitted 187,306 bytes of gzip JavaScript across all chunks. React Vite built in 2,128 ms and emitted 189,970 bytes. The separate generated starter fixtures measured initial script size, with 11,672 bytes for Solid, 21,178 for React and 301,993 for Next. These are local fixture samples.

## Remaining boundaries

React can render a prepared page in an RSC. A Reader-bound React surface loads its body on the client. Portable Reader section reads can fetch the exact artifact, while a compiled adapter with only document-level loading reads one compiled document before selecting its section. Host-native view modules and Site-specific enhancements are provided by their respective host rendering paths. React Vite can report a harmless module-directive warning for client-marked imports. External host adapters beyond Next and Vite remain future work.
