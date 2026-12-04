# Next-generation Architecture, Documentation Dependencies & Competitive DX RFC

**Decision date:** 2026-12-01. **Implementation baseline:** private repository main, `58f5faa4d2445fb8d58d0a70a4819ac8691c933f`. **Positioning:** Documentation, as composable as software. Write it. Import it. Compose it. Ship it. Verify it.

## Continuity and scope

The Space's product vision, SDK/Site/Framework layering, Runtime v0.2, Template System, ecosystem audit, Example Runtime, DX refactor, Theme and Content Foundation v0.3 remain design inputs. This decision supersedes the compiler-first identity and the default full operation catalogue. The Lenso audit is historical migration research. Only independent fixtures qualify for this round. Solid 2 remains the first-party framework. UI SDK owns interactive behaviors, primitives, parts, actions and accessibility. A new default visual design requires separate review.

## Architecture audit and decisions

| Area on main                                                 | Decision and user-visible effect                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `core/model`, `semantic`, `edition-model`                    | Keep identity independent of path and placement. Share exact and compatible resolution with explicit ambiguity. Identity, Content, Context and Reference are the minimal vocabulary. Read, Resolve and Compose are the consuming operations.                                                       |
| `core/content`, `template`, `collection-view`                | A Module publishes reusable content, exports and requirements. A Template owns shared structure. A View selects and places content. Preserve fragment slots, overrides, context, origins and explicit projection loss.                                                                             |
| `core/document-reader`                                       | Its subpath currently installs twelve parser/serialization dependencies; heading reads parse section Markdown at query time. Give the portable consumer its own install boundary. Produce indexed heading artifacts and verify targeted bytes at read time. Keep old publications readable.        |
| `reader`, `artifacts`, `cli/publications`                    | Reuse inventory digests, pinned hosts, historical reads, guarded rollbacks and per-file verification. Export aliases are stable names for existing identities. Public compatibility checks follow the alias and context across releases.                                                           |
| `core/providers`, TypeScript, OpenAPI, `cli/example-runtime` | Keep compiler and extractors on producer side. Relate facts to provenance, provider receipts and check-specific evidence. Data-only reads never execute package entry points, config or examples.                                                                                                  |
| `impact`, `dependency-impact`, `projection-cache`            | Use existing semantic edges and context selection for reverse impact. Inputs include toolchain, provider reads, options and source revisions. Compare clean vs incremental output bytes; benchmark time separately.                                                                                |
| CLI operations, MCP, bundled skill                           | Lead with Context and Check. Use native files for ordinary edits. Keep transactions and advanced publication tools discoverable on demand and preserve permission checks.                                                                                                                          |
| Site and Framework                                           | Share runtime, editions, origins and snapshot across navigation, search, examples, copy and Agent output. Site owns static HTML, SEO and first-party UI. Development Inspector exposes source, version, usage, checks and impact from the same publication. Keep it outside the production client. |

## Distribution and linking contract

Markdown alone remains a valid input. Public exports can grow independently of file layout and site routes. Only a producer opts into distributing data. Embedded ships data in the software package; Sidecar separates data acquisition; Remote discovers a version-pinned static HTTP publication. The software package can advertise metadata with zero runtime dependencies. A package.json extension is an SDK convention. npm, Git, workspace links and static hosting retain distribution ownership.

Start resolution at the actual importing location; record the installed software name and version, public export and inventory digest. Resolve every integration requirement from that location. A missing identity, conflicting pin, unsupported context, absent proof and multiple applicable candidates must be distinguishable. Search discovers candidates; deterministic resolution decides applicability. A verified content hash authenticates bytes against the expected pin; authority comes from the host supplying that pin and access. Never treat a content filter as authorization.

## Optional capabilities

- **Upgrade.** Compare two explicit dependency snapshots, trace public references and affected examples/sources. Distinguish confirmed usage, unrelated changes and unchecked scope. Leave rewriting to codemods or the host Agent.
- **Overlay.** Compose existing slots and overrides with owner, upstream pin, constraints and explicit precedence. Pin drift or competing replacements require a diagnostic before applying.
- **Lock.** Capture resolved software and publication revisions, integrations and overlays on request. Replay by checking the same inputs. Plain Markdown projects require no lock.
- **Point-of-need.** Address documentation by CLI command, error, feature, context or source reference from any authorized host.
- **Integration.** Third parties can ship Guide/Recipe exports with an intent, software constraints, required exports, examples and evidence. Resolve actual installed dependencies, then consume a pinned guide. Report gaps for missing, inapplicable or ambiguous guides.
- **Evidence.** Keep extracted facts, human assertions, unverified content and checked facts distinct. A check identifies its subject, content digest, software version, validator and environment. Revalidate when any changes. Scope success to the checked subject.
- **Feedback.** Structured local documentation gaps record failed references, unavailable versions/examples and dependency conflicts. Export is explicit. No default telemetry.

## Content derivation and metadata

Document identity and variant context identify both ends of a content derivation. A scoped edition policy infers the source by changing one dimension and preserving the rest of the context. A document can override that policy with semantic references, including facts emitted by a captured Extension. Existing provenance continues to identify the owner and evidence behind the content. Derivation edges participate in semantic queries and change impact.

Current portable content revisions come from compilation. A tracked source's last reviewed revision is a separate acknowledgement, persisted in the optional project `docs.derivations.json`. A deterministic file keyed by variant identities supports review in Git and keeps records stable when routes move. Confirmation compares the reviewed sources and targets with a fresh capture. Existing prose reviews keep their recorded values and use authored tracking to preserve their meaning.

Presentation metadata owns HTML head and crawler output. Custom metadata is schema-validated author data available to structured consumers. A page or theme can explicitly choose custom fields to render in an article. Identity, context, references, revisions, and provenance remain available to structured diagnostics and Reader interfaces. The portable document projection supplies the bodies for Markdown, search, and Agent output.

## Phases and acceptance

0. Audit current main and existing design, measure costs, reduce default Agent surface.
1. Package a standalone runtime; publish, discover and consume portable public exports from standalone projects by sidecar and remote. Check integrity, relocations, edition conflicts and historical releases.
2. Link by install location; demonstrate two software versions and a third-party recipe joining two independent libraries. Deliver upgrade and overlay diagnostics against explicit pins.
3. Verify scoped evidence, replay a docs lock, expose local gaps, validate clean/incremental parity and improve hot reads.
4. Exercise context across the Site and Inspector, navigation, search, mobile, accessibility and migration preview. Verify a no-config Markdown-only build.
5. Run Fumadocs native, Fumadocs + SDK, Site + file tools, Site + Context/Check, and a Context7-assisted strong baseline. Reuse the same corpus, tasks, model, budgets, cache policy and grading. Record misses, erroneous edits, tokens, elapsed time, setup, build cost and reading task outcomes. A 50% reduction is an experimental target.

Acceptance also requires changing a real software API, checking affected documents/examples against both releases, headless consumption with no Site, and a no-config Markdown-only Site. A passing unit suite alone does not establish competitive adoption or reader preference.

## Resource budgets and reproducibility

Budget zero compiler/parser, UI, CLI and MCP runtime dependencies in the standalone document reader. Fetch only the requested export's metadata and content for a pinned read. Verify affected shards against trusted digests; exclude host authorization from public cache keys or scope caches to an authorized host. Budget two default MCP tools. Report actual npm install size and package count, gzip browser code, fresh-process startup/RSS, bytes/read count, exact results, incremental and clean build results and search latency. Measurements must name the commit, command, corpus and warm/cold conditions.

Baseline on main, single local runs with Bun's frozen lock: `bun run bench 1000` read 1,000 exact sections in 0.50 ms (in-memory benchmark), ran 100 queries in 85.47 ms. `bun run bench:site 100 1000` measured 1,074 documents at the larger size: 1,512 ms same-input full publish, 1,560 ms warm rebuild, 1,559 ms one-page rebuild, RSS 950.3 MiB. A one-page change reused 1,131 of 1,132 semantic shards. These measurements establish the starting point, not an improvement claim.

## Implementation and reproducible acceptance

The private implementation is tracked in [PR #494](https://github.com/LioRael/docs-sdk/pull/494). The maintained decision log is the [Space RFC](https://chatgpt.com/space/page_6b0eacf7ad6881918c0f4c6be9e8df9f).

| Required demonstration                            | Executable evidence                                                                                                                                                                                                                                                                    |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Two consumers install different software versions | `tests/documentation-dependency.test.ts` publishes two distinct inventories, changes an internal page identity, resolves the same public alias through a workspace sidecar and explicitly allowed HTTP origin, and exercises offline npm tarball installation.                         |
| A real API change with history                    | `tests/upgrade-dependency.test.ts` compares two pinned installations, changes an extracted TypeScript property, checks application and example usage locations, inspects affected public documentation and reads the historical release. Uninspected code remains visible in coverage. |
| A third-party guide for two independent libraries | `tests/integration-recipe.test.ts` discovers the guide from installed package metadata. A nested dependency upgrade rejects the formerly applicable guide. Duplicate matches produce ambiguity. Optional locks detect changed software and publication pins.                           |
| Independent read and composition                  | `bun run test:pack` installs the Reader in an empty npm project, exercises composition and pinned heading reads, bundles a browser entry and checks installed dependencies. `tests/overlay.test.ts` covers ownership, precedence and upstream drift.                                   |
| A plain Markdown Site                             | The Markdown-only test in `tests/dev.test.ts` builds and serves a single file with no project config. It verifies the development Inspector links source locations and records the page as authored; production HTML omits Inspector support.                                          |

Portable modules support stable names for pages, sections and semantic entities. Versioned software declares its data source with optional `docsSdk` metadata. See [publication, consumption, upgrade and feedback examples](documentation-dependencies.md). The [Reader](../packages/reader/README.md) and [Linker](../packages/linker/README.md) document their separate install boundaries. The Core compatibility entry retains historical heading reads that require the legacy Markdown grammar.

The default MCP catalogue contains Context and Check. The shipped Agent guide is 1,031 bytes, down from 34,514 bytes. Advanced MCP hosts opt in to the full catalogue. Code-disabled hosts expose the operations they can perform on data alone. Evidence is recorded for exact subjects and verifier environments. Host authorization is independent of context filtering.

### Cost and correctness

A local npm tarball comparison on arm64, Node v26.13.1, used seven fresh Node processes per import median and an identical minified browser entry exporting `openPinnedReader`. Baseline was main at `58f5faa`; the Reader was measured at `1247980` with its updated README. Installation time depends on the local npm cache.

| Measurement                  | Core document-reader on main | Standalone Reader |
| ---------------------------- | ---------------------------: | ----------------: |
| Transitive npm packages      |                          115 |                 0 |
| Installed regular-file bytes |                    5,749,577 |           173,285 |
| Package tarball              |                    120,379 B |          36,499 B |
| Browser JavaScript, gzip     |                     47,498 B |           2,292 B |
| Install wall time            |                       757 ms |            284 ms |
| Fresh-process import median  |                      2.54 ms |           3.21 ms |
| Fresh-process RSS median     |                 13,322,232 B |      13,699,040 B |

Run `node scripts/bench-reader-install.mjs <built-main-checkout> core` and `node scripts/bench-reader-install.mjs . reader` for current figures. Smaller downloads did not translate into a measured startup or RSS improvement in this sample. Short headings in sections above 32,768 UTF-16 code units and at most half the section length have their own verified file. Smaller sections use indexed ranges. Deployment prefixes are applied before indexing. The standalone package reports when a legacy publication needs the Core compatibility reader.

`bun run bench:site --verify-clean 100 1000` checks a real one-page edit with in-memory caches, removes output and disk caches in the disposable fixture, then compares the entire inventory with a fresh build. Both corpora produced byte-identical inventories. On the larger corpus (1,075 documents) the edit reused 1,133 of 1,134 semantic shards. Additional phase timings and the controlled adoption comparison are reported separately in the [Agent benchmark](competitive-agent-benchmark.md).

### Interpretation and remaining validation

Nine real model sessions passed across two corpora, including a Context7-assisted arm on public Vite versions. Adding the SDK to Fumadocs was competitive on both tasks. The Site-specific adoption case rests on the cost of maintaining a coherent published Site, navigation and shareable context, the developer Inspector and the out-of-box reading experience. These experiments alone do not establish a reason for every existing Fumadocs project to migrate. Human reading preference, broad ecosystem adoption and consistent 50% savings on complex tasks remain open. Continue testing outside the included fixtures. The initial Node discovery host supports physical node_modules installations and workspace symlinks. Virtual package systems require a host adapter. No registry service or npm release was needed for these demos.

### Final acceptance run

A detached checkout at `c023b77` passed the TypeScript build, all 457 Node tests, the static site build and all 71 Chromium tests. The retrieval dataset measured recall@3 of 1.0, MRR of 0.9095 and 25 correct citations out of 25. A module's public imports resolve transitively from the importing software installation. Tests exercise two nested versions, missing or incompatible exports, cycles and dependency drift under an existing documentation lock.

The production reading comparison used the same three guides in the official Fumadocs starter and Docs Site. Both completed 24 of 24 scripted attempts after the mobile permalink fix. A clean build took 9.734 seconds and 0.944 seconds respectively in that run. The [reading benchmark](reading-benchmark.md) includes individual timings, cache conditions, configuration and the three pre-fix failures.

The isolated npm tarball suite passed, including an independent Reader and browser bundle, local discovery, installed declarations and a scaffolded consumer build. A paired three-run 1,075-document benchmark found a one-page rebuild median of 1.529 seconds on main and 1.924 seconds at `8ed6a92`; warm rebuilds were 1.840 and 2.323 seconds. The newer pipeline writes additional verified outputs. Later final-tree runs also retained a build-time regression, with substantial variation under concurrent machine load. The clean and incremental inventories matched in both final fixture sizes.

The [thousand-page publication study](thousand-page-build.md) profiles the regression, verifies byte equality across the fix, and measures interleaved edits, clean builds and warm rebuilds against main.

## Extended acceptance

| Capability                                  | Reproduction and acceptance boundary                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime, stable interfaces and distribution | `tests/documentation-dependency.test.ts` consumes immutable public names across physical installations, an HTTP publication, a sidecar, a moved internal identity and an offline npm installation. `tests/module-imports.test.ts` verifies nested bindings, cycles, conflicts and lock drift. Software and portable data require no runtime dependency on the Site.                                                                                                        |
| Upgrade relevance and history               | `tests/upgrade-dependency.test.ts` checks TypeScript usage, line-level diagnostics, pinned historical reads and missing editions. Removing a public name remains a known interface change even if its old content does not resolve in the requested edition. Usage outside inspected files stays unchecked.                                                                                                                                                                |
| Integration and proof                       | `tests/integration-recipe.test.ts` installs a guide from a third party and links two independent libraries. A recipe can also name runnable example exports. A second fixture reads the three source files of a published Solid example and the four checks recorded for that exact example. Missing declarations or incompatible editions leave the guide inapplicable.                                                                                                   |
| Overlay, locks and feedback                 | `tests/overlay.test.ts` checks owner, applicability, ordering, revision pins and conflicts in the existing slot system. `tests/integration-recipe.test.ts` and `tests/module-imports.test.ts` replay installation and integration locks. `tests/documentation-feedback.test.ts` exports structured gaps locally, including the underlying transitive version or missing-export diagnostic.                                                                                 |
| Point-of-need and authorization             | Hosts can address a software error or command by its public export name and read via an allowed local or remote source. A host selects allowed providers and remote bases. The no-project-code operation path in the module-import fixture reads data from software whose runtime would throw on execution.                                                                                                                                                                |
| Agent onboarding                            | `docs --help`, `docs context --help` and the default `docs guide` load the corresponding command text without importing the compiler, dev server or MCP implementation. A local interleaved comparison against `e4d8dfb` (seven fresh Node processes per command) measured median process wall times of 375→62 ms, 250→58 ms and 294→71 ms respectively. Outputs matched byte for byte, including the advanced guide. These figures measure help commands on this machine. |
| Migration and reading                       | `tests/migrate.test.ts` checks the actual preview, apply and build path with independent Fumadocs fixtures. The compiler and migrator now share the YAML grammar; custom metadata survives, unresolved identity fields receive a located diagnostic, and a leading heading supplies a missing title. The [reading report](reading-benchmark.md) includes the full three-engine Site run and the production Fumadocs comparison.                                            |

The `composePublishedOverlays` path accepts independently opened exports from the official and team packages. Plain Markdown can fill an upstream slot. The receipt pins each selected publication and the dependency revisions read during composition. A team release change, an upstream pin change or a changed nested include is observable in lock verification. The optional evidence query on a Markdown-only release returns the authoring source and inventoried content digest without installing a semantic provider. See `tests/overlay.test.ts` and `tests/integration-recipe.test.ts`.

The [contextual preview browser fixture](../tests/contextual-example.spec.ts) exercises different executable modules for two versions, a mismatched product and a package-manager change. It checks the request log for unwanted module loads, the semantic fact used by consumers and the development Inspector after client navigation. Production HTML and every emitted JavaScript chunk are checked for the Inspector entry point. Live starter validation created, installed, checked and built the two-page npm 0.3.0 scaffold and three-page checkout scaffold.
