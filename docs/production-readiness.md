# Production Readiness, Retrieval & Documentation Lifecycle

This report tracks the `feat/production-readiness` branch from `da475cbf`. The rollout preserves the existing Reader, resource discovery, theme composition and Publication boundaries. The worktree for this branch is independent of the original Access Control checkout and the Convention-first DX worktree.

## Product and infrastructure

| Scope                        | Available on this branch                                                                                                                                                                                                  | Remaining acceptance                                                                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Site theme plugin activation | Local `site/plugins/` entries, registry preview/apply, four optional built-ins, required layer ordering, plugin CSS and route-scoped client modules                                                                       | Package version compatibility is expressed through the existing npm and registry contracts. The local dependency list orders explicitly enabled names.                 |
| Progressive complexity       | Bilingual Write, Customize, Compose and Build entry points, installed-version guidance, packaged CLI reference, and the existing typegen and LSP workflows                                                                | Continue evaluating API discovery and onboarding against real authoring tasks across all four levels.                                                                  |
| Default theme                | RTL direction, dark and narrow reading acceptance, existing UI SDK keyboard behavior and theme composition                                                                                                                | The browser suite covers the default and packaged presets. A new official visual direction needs its own design review.                                                |
| Retrieval                    | Native section search and opt-in external ranking from Reader. Canonical local results contain the pinned section, revision and citation. Shared retrieval receipts are exercised through CLI, MCP and framework runtime. | External ranking runs on the public application server. Static Site search continues to use a sharded index, and protected paths use the authorized local index.       |
| Events                       | Typed, versioned optional dispatch with extension subscriptions, lifecycle integration and client privacy controls                                                                                                        | See [the events guide](../apps/web/content/pages/framework/events.md) for the trigger coverage in each host.                                                           |
| Lifecycle                    | `docs review` compares pinned publications and emits an evidence-linked maintenance queue. The CI action can run a nonblocking report or apply a route and contract gate.                                                 | Maintenance tasks feed the existing review, Plan/Apply, verification and publish paths. Agent repair remains an authorized edit.                                       |
| Deployment                   | `docs deploy` stages static, Node, Vercel and Cloudflare layouts from a verified publication. Hybrid delivery negotiates Markdown with canonical URLs and cache headers.                                                  | Hosted provider deployments require separate verification against the published platform and the intended access policy.                                               |
| Assets                       | Shared Node asset resolver with captured local bytes, opt-in remote ingestion, media and size checks, credential isolation, content-addressed output and optional transforms. Notion uses it for attachments.             | Additional image codecs and CDN transforms can be supplied as adapters. Outbound public DNS from the validation runner needs a separate receipt.                       |
| Agent benchmark              | Existing matched maintenance fixtures now run through Blume and Starlight as well as Fumadocs and Site. The replay grader verifies source changes and rendered routes.                                                    | The expanded task matrix still needs matched runs for localization, generated API references, large migration, theme authoring and code completion from documentation. |
| Scale                        | 100/1,000/10,000-page Site and search harnesses, with a paired incremental-build gate                                                                                                                                     | Production field LCP and INP need real traffic. Treat local browser and build data as lab measurements.                                                                |
| Multi-product                | A Reader-backed React help portal reuses the pinned public inventory produced by a separate Site                                                                                                                          | See [content product integration](./production-readiness-content.md) for the validation and next consumers.                                                            |

## Retrieval and lifecycle evidence

The Meilisearch 1.59.0 integration ran against the actual arm64 service with separate publishing and query credentials. Five retrieval tests passed. Two Site revisions gave separate, independently queryable inventories. Private sections and their text stayed out of the external index. The test also exercised retiring the older index.

The maintenance fixture changed a real Disclosure prop declaration in the playground, regenerated API facts, derived a review task from the semantic diff, and built a new revision. The negative tests exercise route budgets and unreviewed changes. The static Chromium event test verified one document-read event per committed visit and one navigation event during a real soft navigation.

The deployment integration exported four targets from one revision. A separate Node process used the packed SSR entry. A local Wrangler 4.168.0 Worker returned HTML and Markdown from the same route, resolved HEAD, followed a canonical slash and a legacy redirect, and served the project's 404. A protected fixture tested that private files stayed outside each public directory.

## Performance and benchmarks

```sh
bun run bench:site 100 1000 10000
bun run bench:search 100 1000 10000
DOCS_BENCH_MAX_SLOWDOWN=1.25 node scripts/bench-site-pair.mjs \
  <baseline-worktree> <candidate-worktree> <fixture-worktree> 6 edit
```

The phased Site runner resolves publication metadata once, as the normal publication path does. It records compile, Vite, output, full publish and warm/edit timings separately. Run both sides of the paired gate on the same machine. It alternates order and requires incremental and clean inventories to match within each checkout before comparing the six paired timings. The independent workstream measured 1.008× against main. The initial combined run measured 1.623× alongside the test suites and 1.306× in isolation. Compared with Convention-first DX alone, the combined branch measured 1.182×. The final combined run measured 0.968× against main after the navigation renderer stopped flattening every group to locate neighboring pages. Each figure is the median of six paired wall-clock ratios. The final run passed the 1.25× gate and clean-rebuild inventory checks.

The macOS arm64 run used Node 26.10.0 and 106 existing playground documents in addition to generated pages. Full publication below uses its previously built Web bundle. The phased cold measurement adds capture, project loading, compile, metadata, Vite and the first render/write pass. Peak RSS is cumulative within the benchmark process. Other verification jobs ran on the same machine, so these timings characterize this run.

| Generated pages | Published documents | Phased cold build | Full publish, unchanged bundle | Warm rebuild | Single-page edit |  Peak RSS |
| --------------: | ------------------: | ----------------: | -----------------------------: | -----------: | ---------------: | --------: |
|             100 |                 206 |            2.58 s |                         0.75 s |       1.62 s |           1.26 s |   912 MiB |
|           1,000 |               1,106 |            3.65 s |                         2.76 s |       3.17 s |           2.06 s | 1,556 MiB |
|          10,000 |              10,106 |             722 s |                          132 s |       39.4 s |           34.1 s | 1,562 MiB |

The 10,000-page edit reused 10,006 page assemblies and compiled one. Full output still writes the publication, including 510 MB of HTML at that scale. This is a production performance gap for teams with short rebuild budgets.

The section search fixture ran at 100, 1,000 and 10,000 generated entries. Raw JSON index size was 64, 652 and 6,610 KB. Gzipped static bytes for the first query were 3, 5 and 7 KB. These figures describe the fixture index and bytes transferred for its first query.

A separate 1,000-page fixture built standalone Solid Site, React SSR and Next.js. Three Chromium trials used 4× CPU slowdown, a 25 ms simulated network delay and 1 MB/s downloads. Median LCP was 176 ms on Site, 160 ms on React and 132 ms on Next. Recorded TTFB was 25 ms on all three. The initial JavaScript observed before the first successful copy was 137, 247 and 259 KB gzip. Event Timing reported a maximum observed interaction of 24 ms, with some trials below the 16 ms observation threshold. Real-user INP remains an open measurement.

On the separate 30-page island fixture, Chromium verified the static fallback and nine mounts across eight transitions, with eight disposals. The plain Site entry was 11,578 bytes gzip and the interactive fixture entry was 11,591 bytes gzip.

One real Agent trial per arm used the same two-page versioned maintenance task. Docs Site with Context completed in 56.1 seconds with 246,426 input tokens and 788 output tokens. Fumadocs completed in 65.8 seconds with 158,566 input tokens and 1,040 output tokens. Both produced the two expected edits, preserved other source bytes, and rendered the two target pages. Starlight took 111.7 seconds with 249,830 input tokens and 743 output tokens. Blume took 62.0 seconds with 155,383 input tokens and 835 output tokens. Both rendered the two updated routes and preserved the other files. Blume used its actual font cache from a successful replay after a cold Google Fonts fetch failed. Each arm had one observation, with different cache and machine-load conditions. These builds and timings support the maintenance workflow results only. [Reproduction and scope](./competitive-agent-benchmark.md)

## Release readiness and integration

The public npm distribution checked on December 4, 2026 serves `0.3.0` for the CLI, Core, Site, Solid, OpenAPI, TypeScript and starter. Reader, Linker, Node, Web, React and Next are also included in the source candidate group. The compatibility reference and the coverage audit assign release availability per export.

`bun run release:pack` records each packed version, compressed and unpacked sizes, integrity and runtime requirement. It checks every declared export and executable target in the tarballs. The release workflow also runs the independent installation and production framework acceptance gates. Set `DOCS_SDK_UPGRADE_FROM=0.3.0` with `bun run test:pack` to exercise an npm-installed starter before and after switching its source packages to the candidate tarballs.

Convention-first DX remains a separate implementation. Integration uses the shared label and navigation contracts, Site's existing Vite renderer and the published Reader/Publication formats. The joint branch is `feat/production-readiness-integration`. It combines the Convention-first DX changes for locale roles, theme labels, navigation composition and derived dimension values with this round’s plugin activation and retrieval. A cross-feature fixture exercises the custom locale, label file, Page Actions, static and SSR renderers, and version-filtered retrieval in one Site.

### Joint candidate verification

Changesets prepared `0.4.0-rc.0` in a separate release checkout, with final archives built from `778f0773`. All 13 archives matched their recorded SHA-512, totaling 1,838,761 compressed bytes. Local package receipts cover independent installation, native builds and runtime execution for Site, Solid, React, Next and Reader. The released `0.3.0` starter upgraded in place and retained both document routes and its existing `docs-site` scripts.

- The full joint suites passed 874 Node tests and 213 Chromium tests. The Node suite left the opt-in Meilisearch test to the separate live run. The final navigation update passed 23 focused Node tests and its 33-test Chromium regression suite. The standalone browser Reader stayed within the 8 KiB compressed limit.
- Node 22.12.0 passed 23 focused tests covering asset ingestion, deployment, events, theme plugins, retrieval and content negotiation. The separately enabled Meilisearch test passed alongside four Reader retrieval tests with the live service.
- The official build published 588 edition pages. The coverage gate verified 294 English/Chinese pairs and 2,628 declaration anchors. The site audit and document contracts passed with zero findings from contracts.
- Official and playground retrieval both achieved Recall@3 of 1.00 and 25 correct citations out of 25. MRR was 0.8933 and 0.9571, respectively.

Release packages are local candidates. Platform credentials, hosted CDN behavior and production publishing are separate acceptance steps.
