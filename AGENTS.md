# AGENTS.md

Keep this repository product-focused. Do not commit internal plans, RFCs, implementation receipts, audit reports, validation logs, or temporary research artifacts. Keep executable tests, benchmarks, required fixtures, contracts, and user-facing documentation with their owning modules. Store run evidence in PRs or CI artifacts and local scratch work in temporary or ignored directories.

## Build and verify

Use Bun 1.5.0 for workspace tooling and the Node range in `package.json` for project-loader verification. Published packages support Node 22.12+. Pin dependency versions exactly and use `bun install --frozen-lockfile`. If release-age policy blocks installation, ask before changing it.

- Run `bun run format:check`, `bun run format:snippets`, `bun run check`, `bun run check:packages`, `bun run lint`, and `bun run test`. Format selected files with `bun fmt <paths>` and preserve Twoslash caret columns. Use local formatter ignores only when exact bytes are contractual. Reduce the limits in `scripts/unsafe-types.json` as unsafe-type debt is removed.
- For the Bun-only unit loop, run `bun run test:prepare` once, then `bun run test:unit`. Keep `bun run test:integration` on real Node for loader and host behavior.
- Use `bun run watch:packages` to rebuild JavaScript and declarations together during development, or `bun run build:packages` for a one-time build.
- For publication changes, build with `bun run build`, run `bun run docs check --root apps/web`, `bun run docs:coverage`, and `bun run docs eval --root apps/web`. Fix content gaps before tuning ranking. Keep evaluation expectations independent of the implementation.
- For browser or package changes, use `bunx playwright install chromium`, `bun run test:browser`, and the applicable `test:pack`, `test:framework-pack`, `test:vite-pack`, and `test:site-footprint` scripts. Installed-host checks accept `DOCS_PACK_INSTALLER=npm|pnpm|bun`. Use `.github/workflows/ci.yml` for the complete verification matrix and resource budgets.

## Authoring and UI

Use [product-docs](skills/product-docs/SKILL.md) for product documentation and editorial review. Verify version-specific details using the installed declarations, CLI and relevant technical Skill.

- Official guides live in `apps/web/content/`. Use Markdown or MDX beside related pages, `_meta.ts` or `_meta.json` for scoped defaults, and named files such as `.template.ts`, `.view.ts`, `.outline.ts` and `.extension.ts` for resources. Use `docs.config.ts` for project-wide overrides. Keep visual fixtures in `apps/playground` and the published starter in `packages/create/template`.
- Use `bun run dev` for the official site and pass `--root <app>` for project commands. For SSR, use `docs build --ssr` then `docs start`. Edit the owning source with native file tools. Run `bun run guide` after changing the CLI command guide and `bun run docs:package` after changing an SDK package's selected guides. The official Skills live under `skills/`.
- Use Component-first, Composition-first, Custom Styling-last for first-party UI. Start with a styled UI SDK component or recipe and compose UI SDK parts with existing default-theme components. Keep documentation-specific components in the default theme and have the official guides consume them.
- Check installed exports and upstream examples before writing control markup or styling. Compare the published UI SDK rendering in light and dark when matching its styles. Verify the same states in the default Site and the official component guides. Share Web styles across Solid, React and Next.js. Use the native component adapter and preserve static fallbacks and route-scoped activation.
- Use Solid 2 and UI SDK for first-party Web UI. Before using UI SDK, follow its skill if installed and read `node_modules/@ui-sdk/solid/docs/llms.txt`. For a new component, consult the relevant heading in `core.md` and read `rendering.md` beside it.
- Keep document IDs stable when moving content. Review `docs impact` for removed public routes and use `docs move --redirect` when a public URL needs to keep working. For derived editions, review the source and target together and commit the CLI-generated `docs.derivations.json` with the content. Follow the [edition review workflow](apps/web/content/pages/site/editions.md).

## Architecture

- **Core and Reader.** Core compiles framework-independent templates, sources, semantic content, navigation, search and contracts. Keep it free of framework, DOM, Vite, UI SDK and Node file or crypto APIs. Hosts inject digest. Reader stays dependency-free and owns pinned reads, resolution, composition and on-demand semantic shards. Use `@docs-sdk-dev/reader/search` for a compiled index.
- **Producer and delivery.** Node owns capture, config, compilation, artifact verification and atomic publication. Share Node code through its named capability exports. Site owns Solid 2 rendering, Vite, static assets, preview, dev and request-time SSR. Include any new unbundled build input in the Site Web cache key. Keep the static path lean and scope framework activation to consuming routes.
- **Frameworks.** Web owns shared rendering, theme, state and browser lifecycles without a framework runtime. Solid uses shared declarations for compiler-emitted browser and server conditions. Keep React server renderers and client adapters in separate entries. Next uses React and App Router without loading Site.
- **Code and schemas.** TypeScript and OpenAPI providers produce located semantic entities. Keep provider dependencies limited to Core and TypeScript. Build declarations via the native compiler using `typescript-native`. Extraction and API reference tooling use the JavaScript `typescript` API. Core `inspectMdx` shares compile-time recognizers with the Fumadocs migration planner.
- **CLI and MCP.** Define operations in `packages/cli/src/operations.ts` and its domain modules. Keep schemas, effects and the complete list of changed state accurate. MCP delegates to `execute`; read-only profiles expose operations with no changes. Reserve protocol stdout for messages. Plans save validated candidate bytes and the expected snapshot. Apply rechecks revision and target bytes under a cooperative lock, writes atomically, and reports a repeat as already current. Build again to publish after apply.

## Semantic contracts

- Keep entity IDs `<type>:<path>` separate from routes, titles and revisions. Variant IDs append sorted context. All variant dimensions must match, extra request dimensions are ignored, and misses return the defined resolution status.
- Structure only content that needs queries, references or source checks. Keep authoring execution in trusted hosts. Publish canonical body data for Reader, Search, Agent and Outline. Use `derivedFrom` for provenance and relation `order` for ordered sections or props. Group related entities under one shard subject.
- Keep timestamps and absolute paths out of semantic facts. Impact attribution follows `derivedFrom` and `contains` backwards. Include new content-carrying relations in that walk and preserve conservative reporting for unattributable changes.
- Report unsupported projections as `ProjectionLoss`. Reader-visible loss is a warning and deliberate reduction is informational. Contracts check semantic facts, compare shared dimensions, require reasons for exceptions, and report stale exceptions.
