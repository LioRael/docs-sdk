# AGENTS.md

Guidance for coding agents working in this repository.

Docs SDK publishes and consumes versioned documentation. Reader owns host-independent reads, resolution and composition. Core compiles source inputs. Site renders Solid 2 pages at build time or on request through its Node server. Requires Node 22.12+ and Bun (CI uses Bun 1.4.4). Dependencies are pinned to exact versions.

Record current architectural decisions and verification in the [Docs SDK Space](https://chatgpt.com/space/page_6b07035d9cbc8191b93247f70bf02c11). The [next-generation RFC](docs/next-generation-architecture.md) builds on the existing Runtime, Template and Content Foundation decisions.

## UI SDK

This is a Solid 2 project (`solid-js` and `@solidjs/web` 2.0.0 or newer) using `@ui-sdk/solid` and `@ui-sdk/core`.

- Before using ui-sdk, follow the ui-sdk skill if it's installed, and read `node_modules/@ui-sdk/solid/docs/llms.txt`.
- To build a new component, also search `node_modules/@ui-sdk/solid/docs/core.md` by heading, and read `rendering.md` next to it.
- If a release-age policy blocks installing or upgrading a package, stop and ask instead of changing the policy.

## Commands

```sh
bun install --frozen-lockfile
bun run format                 # format workspace sources
bun run format:check           # check formatting without editing files
bun run check                  # tsc -b packages, then tsc --noEmit
bun run test                   # node:test unit tests (tests/*.test.ts)
bun run build                  # build apps/web/dist/site (HTML, Markdown, manifest, semantic index, example assets)
bun run docs build --ssr --root apps/web  # build the Site server with its publication
bun run docs start --root apps/web        # serve that revision with request-time SSR
bun run dev                    # docs dev: build, serve on :4173, rebuild on save, reload pages
bunx playwright install chromium
bun run build:playground       # build the demo and visual test site in apps/playground
bun run test:browser           # build both apps and run Playwright (tests/*.spec.ts)
bun run test:pack              # pack and install SDK, CLI and Site tarballs
bun run test:framework-pack    # independently install and type-check React and Next tarballs
bun run bench 1000
bun run bench:site 100 1000      # phased real-build timings with generated pages
```

Single test file: `node --import tsx --test tests/semantic.test.ts`. Single test by name: add `--test-name-pattern "<name>"`. Single browser spec: `bunx playwright test tests/site.spec.ts -g "<name>"`.

CI (`.github/workflows/ci.yml`) runs for pull requests and pushes to `main`. Use **Run workflow** for a branch without a pull request. Two Node test shards, package checks, and site verification run in parallel. Site verification builds the sites, runs the retrieval evaluations and browser tests, and reports documentation impact against the base branch on pull requests (non-blocking). When eval fails, first ask whether the documentation lacks the words a reader would use; fix content before tuning ranking, and never edit the dataset only to make it pass.

Use the workspace's pinned Prettier for supported source files. Run `bun run format:check` before submitting changes. To format selected files, run `bunx --no-install prettier --write <paths>` from the workspace root. Keep formatting-only changes separate from behavior changes. `.prettierignore` covers generated files and test inputs whose original bytes matter.

## CLI

Use `bun run dev` and `bun run build` for the official site. For project commands pass the application root, for example `bun run docs context "install" --root apps/web` or `bun run docs check --root apps/web`. Edit the owning Markdown, MDX, JSON, TS or TSX source with native file tools. The installed authoring guide documents the export conventions. The operation registry in `packages/cli/src/operations.ts` supplies advanced transaction, inspection, publishing and MCP APIs. Use `docs guide --advanced` for the full catalog. Keep changes, effects and schemas accurate. Run `bun run guide` and `bun run docs:package` after changing agent guidance.

## Architecture

- `packages/core` (`@docs-sdk-dev/core`): framework-independent compiler. Owns document identity, templates, overrides, Markdown/MDX projection, the semantic model (`semantic.ts`: entities, context variants, relations, provenance, `buildSemanticIndex`) and output contracts. `@docs-sdk-dev/core/reader` is the Read Runtime: `createReader` for documents and sections, `createSemanticLoader` (sharded, on demand) and `createSemanticReader` (in memory) for entities, relations and trace, `buildNavigation` (`navigation.ts`) for scope groups and edition links, `buildSourceIndex` / `analyzeImpact` (`impact.ts`) for dependency records and change impact, `checkContracts` (`contracts.ts`) for documentation contracts, and `createSearch` / `evaluateRetrieval` (`search.ts`) for BM25 section search and the retrieval eval. `operations.ts` (main entry) defines the operation contract: `defineOperation`, `executeOperation` with permission and schema checks, and `describeOperations`. Keep Core free of Solid, DOM, Vite, UI SDK and Node file or crypto APIs; the host injects `digest`.
- `packages/typescript` (`@docs-sdk-dev/typescript`): framework-independent code provider. Extracts exported components and props interfaces into symbol, component and prop entities with line ranges. Depends on Core and `typescript` only.
- `packages/cli/src/migrate.ts`: Fumadocs migration compiler (read-only plan: pages, redirects, located diagnostics). MDX support is decided only by Core `inspectMdx`, which follows the compile-time projection rule; keep them in step.
- `packages/openapi` (`@docs-sdk-dev/openapi`): framework-independent OpenAPI 3 JSON provider and `apiReference` preset. Produces `api`, `schema` and `field` entities with line ranges from TypeScript's JSON parser. Depends on Core and `typescript` only.
- `packages/node` implements Node project capture, config loading, compilation, artifact verification, and atomic publication. The shared host accepts the Site rendering adapter only on paths that need it. Native React and Next hosts use the same compiler for their server-side Web publication.
- `packages/site` owns the standalone Solid 2 Site, Vite adapter, static asset generation, preview, dev server and request-time SSR. Its static frontend uses the Solid SDK and Web Foundation.
- `packages/cli` owns the `docs` executable, command and operation contracts, agent tools, and authoring workflows. Build-only dependencies load through Site when the requested delivery uses it.
- `packages/web` shares rendering and theme contracts, styles, document presentation, search and navigation state, clipboard primitives, context and browser island lifecycles. It has no framework runtime dependency.
- `packages/solid` and `packages/react` provide each framework's native components and bindings. Keep React server renderers and client adapters in separate entries. `packages/next` integrates the React SDK and App Router without loading Site. Test rendering in `apps/playground`, `examples/react`, and `examples/next`.
- Official content lives in `apps/web/content/pages`. `apps/web/docs.config.ts` uses public SDK packages. Sample components, visual tests, sample releases and their retrieval fixtures belong to `apps/playground`. Both apps have their own build and publication history. Add a source file under `content/pages` to publish a page. Markdown and MDX use frontmatter and headings, JSON uses the structured document envelope, and TS/TSX use the existing Content API and optional native view. Use `_meta.json` for folder names and order. `docs.config.ts` declares collections (generated references), `site`, `redirects` and `contracts`; `apps/playground/content/` and `apps/playground/site/` hold sample content and components. `starter/` is copied by `bun run starter`; `packages/create` (`create-docs-sdk`) makes a new project from `packages/create/template` against published packages, checked end to end by `bun run test:pack`.

### Semantic model rules

- Entity IDs are `<type>:<path>` and stay separate from slug, route, title and revision. Variant IDs append `@<sorted context>`.
- A variant matches a request when all of its dimensions are equal; extra request dimensions are ignored. Misses return `not-found`, `unsupported-context` or `ambiguous`, never a different variant.
- Plain Markdown is never forced into structure. Only facts that need queries, references or source checks become entities.
- Keep authoring execution in trusted Node/native host boundaries. Publish canonical body data for Reader, Search, Agent and Outline. Preserve the static fast path and scope framework activation to consuming routes.
- Generated content links to its facts with `derivedFrom`; relation `order` preserves section and prop order.
- Shards are keyed by `shardKey(id)`: the ID without its type prefix and `#` fragment. Keep related entities under one subject so a query reads one shard.
- Semantic impact (default) diffs variant data between the published index and a fresh compile; keep entity data free of incidental values (timestamps, absolute paths) or every build will look changed. File attribution flows backwards along `derivedFrom` and `contains` only. A new relation type that carries content must join that walk, or impact will under-report. Unattributable changes must stay conservative.
- Projections never drop content silently: when a target cannot express something, record a `ProjectionLoss` on the artifact (`warning` if readers lose content, `info` for a deliberate reduction). `projection-complete` turns warnings into findings.
- Contracts check facts in the semantic model, never style. Compare contexts by shared dimensions: a locale-independent entity is satisfied by any locale's sections. Exceptions require a reason; stale exceptions are reported.
- Operations: an operation that changes project sources or published output has effect `write`. List every state it changes in `changes`, so the audit log and read-only callers stay correct.
- The Web build cache (`packages/site/src/adapter.ts`) reuses Vite output only when every bundled source module is unchanged. If a build input is not a bundled module (a new config or virtual input), add it to the cache key, or the cache will serve stale output. `DOCS_SDK_WEB_CACHE=off` disables it.
- MCP is an adapter over `execute`, never a separate implementation. Read-only servers expose only operations with no `changes`. Keep stdout for protocol messages; log to stderr.

### Plan/apply write model

Plans validate candidate output, including the semantic index, against an `expectedSnapshot` and save exact candidate bytes. Apply rechecks the captured project revision and target bytes under a cooperative lock, then replaces the JSON atomically; a repeat apply reports the candidate already current. Snapshots are conservative, so an unrelated file edit can invalidate a plan. Applying does not rebuild; run `bun run build` separately.

### Redirects

`docs.config.ts` declares `redirects` (`{ from, to }`). Builds write a static redirect page at each `from`. When you move or remove a page, check `removedRoutes` in `docs impact` and add a redirect for each one. Builds fail with `DOCS_LINK_BROKEN` when content links to a site path that is neither a page nor a redirect, or to a `#fragment` that is not a section or heading anchor of that page.

### Translations

A translated edition declares `translation: { from, revision }`. The `translation-current` contract compares `revision` with the source edition's `authored` digest (prose only; extracted facts and examples are excluded). After updating a translation, set `revision` to the value the finding reports.

### Current scope limits

Project components declared with `defineComponent` in `docs.config.ts` (literal props, a required Markdown projection, an optional Solid `web` module mounted as an island) work in any MDX page; see `docs/mdx-components.md`. Semantic MDX supports plain Markdown, `<Callout>` (optional `type` and `title`), `<Steps>`/`<Step>`, `<Tabs>`/`<Tab>`, `<CodeGroup>` for uniquely labelled literal code blocks, `<PackageInstall>` for literal registry packages, `<Changelog>`/`<Release>` for dated release notes, `<Cards>`/`<Card>`, `<Accordions>`/`<Accordion>`, `<Files>`/`<Folder>`/`<File>`, `<TypeTable>` with a literal `type` object, and `<Audio>` / `<Video>` with literal file and transcript URLs. The component recognizers in `packages/core/src/markdown.ts` serve both compilation and `inspectMdx`. The source extractor covers exported functions or consts (arrow or function expressions, or `Component<Props>`-typed) with a local props interface or object type alias; props from interfaces in other modules are not read. Interactive Solid examples are the modules entries declare, bundled through the `virtual:docs-examples` module. Impact analysis explains what is stale. Dev rebuilds reuse unchanged Markdown projections, eligible page assemblies and semantic entities. The CLI also caches semantic entities across builds. A shared Template edit can reuse unrelated template output and unchanged example bundles. See `tests/semantic-incremental.test.ts` for the measured scope. `.docs-sdk/snapshot.json` holds the baseline for `docs impact`; `--against <dist-dir>` compares with another published build instead.
