# AGENTS.md

Guidance for coding agents working in this repository.

Docs SDK publishes and consumes versioned documentation. Reader owns host-independent reads, resolution and composition. Core compiles source inputs. Site renders Solid 2 pages at build time or on request through its Node server. Develop with Node 22.18+ on the Node 22 line and Bun (CI uses Bun 1.4.4). Published packages support Node 22.12 and later. Dependencies are pinned to exact versions.

Record current architectural decisions and verification in the [Docs SDK Space](https://chatgpt.com/space/page_6b07035d9cbc8191b93247f70bf02c11). The [next-generation RFC](docs/next-generation-architecture.md) builds on the existing Runtime, Template and Content Foundation decisions.

## UI SDK

This is a Solid 2 project (`solid-js` and `@solidjs/web` 2.0.0 or newer) using `@ui-sdk/solid` and `@ui-sdk/core`.

- Use Component-first, Composition-first, Custom Styling-last for first-party UI. Start with a styled UI SDK component or recipe, then compose UI SDK parts with existing default-theme components. Add documentation-specific components to the default theme and keep official pages as consumers.
- Check the installed exports and upstream examples before writing control markup or styling. Use shared Web CSS for Solid, React and Next.js and use the native adapter for each framework. Keep Core and Reader platform-independent, preserve static fallback markup, and scope interactive code to the reading surface that uses it.
- Before using ui-sdk, follow the ui-sdk skill if it's installed, and read `node_modules/@ui-sdk/solid/docs/llms.txt`.
- To build a new component, also search `node_modules/@ui-sdk/solid/docs/core.md` by heading, and read `rendering.md` next to it.
- If a release-age policy blocks installing or upgrading a package, stop and ask instead of changing the policy.

## Commands

```sh
bun install --frozen-lockfile
bun run format                 # format workspace sources
bun run format:check           # check formatting without editing files
bun run build:packages         # reuse fresh packages or run tsdown and TypeScript declaration emit
bun run watch:packages         # incremental tsdown JavaScript output
bun run build:types            # refresh package declarations
bun run check                  # package build, then Bun checks for workspace consumers
bun run check:packages         # package boundaries and emitted export targets
bun run lint                   # Oxlint with tsgolint and framework-specific rules
bun run format:snippets        # code fields in authored JSON Content
bun run test                   # node:test unit tests (tests/*.test.ts)
bun run build                  # build apps/web/dist/site (HTML, Markdown, manifest, semantic index, example assets)
bun run docs build --ssr --root apps/web  # build the Site server with its publication
bun run docs start --root apps/web        # serve that revision with request-time SSR
bun run dev                    # docs dev: build, serve on :4173, rebuild on save, reload pages
bunx playwright install chromium
bun run build:playground       # build the demo and visual test site in apps/playground
bun run test:browser           # build both apps and run Playwright (tests/*.spec.ts)
bun run test:pack              # pack and install SDK, CLI and Site tarballs
bun run test:framework-pack    # independently install and build Solid, React and Next tarballs
bun run test:vite-pack         # exercise installed Solid and React Vite hosts
bun run bench 1000
bun run bench:site 100 1000      # phased real-build timings with generated pages
```

The installed-host checks accept `DOCS_PACK_INSTALLER=npm|pnpm|bun` and run the built hosts on Node. The fixture overrides point to the tarballs produced by the current checkout.

Oxlint enforces Solid 2 reactivity and rejects unsafe assignments, returns and explicit `any` in the Markdown compiler and the Node/Site boundary modules listed in its config. Elsewhere the same unsafe-type rules use per-workspace limits in `scripts/unsafe-types.json`. Reduce the limits when removing debt.

Single test file: `node --import tsx --test tests/semantic.test.ts`. Single test by name: add `--test-name-pattern "<name>"`. Single browser spec: `bunx playwright test tests/site.spec.ts -g "<name>"`.

CI (`.github/workflows/ci.yml`) runs for pull requests and pushes to `main`. Use **Run workflow** for a branch without a pull request. Four Node test shards, package checks, and site verification run in parallel. Site verification builds the sites, runs the retrieval evaluations and browser tests, and reports documentation impact against the base branch on pull requests (non-blocking). When eval fails, first ask whether the documentation lacks the words a reader would use; fix content before tuning ranking, and never edit the dataset only to make it pass.

Use `bun run format:check` before submitting changes and `bun fmt <paths>` for selected files. Keep formatting-only changes separate from behavior changes. The native `[fmt]` configuration in `bunfig.toml` covers Markdown and MDX code fences as well as source files. Keep Twoslash carets on their original token columns. Use a local formatter ignore with a reason for a block whose original bytes are part of its contract. Keep generated output, imported fixtures, and recorded evidence in the formatter ignore patterns.

## CLI

Use `bun run dev` and `bun run build` for the official site. For project commands pass the application root, for example `bun run docs context "install" --root apps/web` or `bun run docs check --root apps/web`. Edit the owning Markdown, MDX, JSON, TS or TSX source with native file tools. The installed authoring guide documents the export conventions. The operation registry in `packages/cli/src/operations.ts` composes typed domain definitions for transaction, inspection, publishing and MCP APIs. Use `docs guide --advanced` for the full catalog. Keep changes, effects and schemas accurate. Run `bun run guide` and `bun run docs:package` after changing agent guidance.

## Architecture

- `packages/core` (`@docs-sdk-dev/core`): framework-independent compiler. Owns templates, source identity, Markdown/MDX projection, semantic compilation, build-time navigation and search indexing, impact analysis and contracts. Core stays independent of frameworks, the DOM, Vite, UI SDK, and Node file and crypto APIs. The host injects `digest`.
- `packages/reader` (`@docs-sdk-dev/reader`): dependency-free publication consumption. Owns document and heading reads, pinned verification, on-demand semantic shards, resolution, and directory navigation. Use `@docs-sdk-dev/reader/search` for search over a compiled index.
- `packages/typescript` (`@docs-sdk-dev/typescript`): framework-independent code provider. Extracts exported components and props interfaces into symbol, component and prop entities with line ranges. Depends on Core and `typescript` only.
- `packages/cli/src/migrate.ts`: Fumadocs migration compiler (read-only plan: pages, redirects, located diagnostics). MDX support is decided only by Core `inspectMdx`, which follows the compile-time projection rule; keep them in step.
- `packages/openapi` (`@docs-sdk-dev/openapi`): framework-independent OpenAPI 3 JSON provider and `apiReference` preset. Produces `api`, `schema` and `field` entities with line ranges from TypeScript's JSON parser. Depends on Core and `typescript` only.
- `packages/node` implements Node project capture, config loading, compilation, artifact verification, and atomic publication. The shared host accepts the Site rendering adapter only on paths that need it. Native React and Next hosts use the same compiler for their server-side Web publication. Packages share Node code through the named capability entries in the Node export map. Add a symbol to its owning capability only when another package needs it.
- `packages/site` owns the standalone Solid 2 Site, Vite adapter, static asset generation, preview, dev server and request-time SSR. Its static frontend uses the Solid SDK and Web Foundation.
- `packages/cli` owns the `docs` executable, command and operation contracts, agent tools, and authoring workflows. Build-only dependencies load through Site when the requested delivery uses it.
- `packages/web` shares rendering and theme contracts, styles, document presentation, search and navigation state, clipboard primitives, context and browser island lifecycles. It has no framework runtime dependency.
- `packages/solid` and `packages/react` provide each framework's native components and bindings. Build Solid TSX directly with the official compiler and keep its browser and server exports paired with one declaration. The package build uses the native TypeScript CLI under `typescript-native`; code providers and API reference tooling use the TypeScript 6 JavaScript API under `typescript`. Keep React server renderers and client adapters in separate entries. `packages/next` integrates the React SDK and App Router without loading Site. Test rendering in `apps/playground`, `examples/react`, and `examples/next`.
- Official content lives under `apps/web/content/`. Add a page by creating a Markdown file under `content/<scope>/` or in the existing `content/pages/` layout beside related pages. The first heading supplies the title. Use `_meta.ts` or `_meta.json` for scoped defaults and navigation. Discover shared resources from named files such as `.template.ts`, `.view.ts`, `.outline.ts` and `.extension.ts`. Keep project-wide settings in `docs.config.ts` when they differ from defaults. Examples and visual fixtures belong to `apps/playground`. Use the published starter in `packages/create/template` and verify independent installs with `bun run test:pack`.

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

`docs.config.ts` declares `redirects` (`{ from, to }`). Builds write a static redirect page at each `from`. Use `docs move` to review a route change, and add `--redirect` when a public URL needs to keep working. Review `removedRoutes` in `docs impact` before removing any existing public route. Builds fail with `DOCS_LINK_BROKEN` when content links to a site path that is neither a page nor a redirect, or to a `#fragment` that is not a section or heading anchor of that page.

### Content derivation

A dimension can declare the edition that supplies its source. A page can override this with `derivedFrom` using a document or fact reference, a list of sources, or `false` for an independent edition. Keep existing document IDs when moving or renaming a page. Use the [edition review workflow](apps/web/content/pages/site/editions.md) to inspect source and target changes together. Confirm the reviewed plan with the CLI and commit the generated `docs.derivations.json` changes with the corresponding content.

### Current scope limits

Project components declared with `defineComponent` in `docs.config.ts` (literal props, a required Markdown projection, an optional Solid `web` module mounted as an island) work in any MDX page; see `docs/mdx-components.md`. Semantic MDX supports plain Markdown, `<Callout>` (optional `type` and `title`), `<Steps>`/`<Step>`, `<Tabs>`/`<Tab>`, `<CodeGroup>` for uniquely labelled literal code blocks, `<PackageInstall>` for literal registry packages, `<Changelog>`/`<Release>` for dated release notes, `<Cards>`/`<Card>`, `<Accordions>`/`<Accordion>`, `<Files>`/`<Folder>`/`<File>`, `<TypeTable>` with a literal `type` object, and `<Audio>` / `<Video>` with literal file and transcript URLs. The component recognizers in `packages/core/src/markdown-components.ts` serve both compilation and `inspectMdx`. The source extractor covers exported functions or consts (arrow or function expressions, or `Component<Props>`-typed) with a local props interface or object type alias; props from interfaces in other modules are not read. Interactive Solid examples are the modules entries declare, bundled through the `virtual:docs-examples` module. Impact analysis explains what is stale. Dev rebuilds reuse unchanged Markdown projections, eligible page assemblies and semantic entities. The CLI also caches semantic entities across builds. A shared Template edit can reuse unrelated template output and unchanged example bundles. See `tests/semantic-incremental.test.ts` for the measured scope. `.docs-sdk/snapshot.json` holds the baseline for `docs impact`; `--against <dist-dir>` compares with another published build instead.
