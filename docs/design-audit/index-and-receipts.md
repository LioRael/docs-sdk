# Project index and dated verification records

Line numbers refer to the [23-source catalog](README.md). A dated count or timing identifies the revision and workload used by its author. Re-running a different workload produces a separate observation.

| Page and original lines | Decision or observation | Where to verify |
| --- | --- | --- |
| 00 L1–4 | Independent content contracts, Solid-first web, later Experience decisions and the approved theme | [Architecture boundaries](architecture.md), [theme, projections and independent consumers](experience.md) |
| 00 L5–10 | Context, discovery, optional collection templates, hybrid rendering, navigation, outline, dependency Reader and progressive APIs | [Source and context](source-context.md), [experience](experience.md), [runtime](runtime-template.md) |
| 00 L11–15 | Structured authoring, partial overrides, registry, precedence, generated resources, binding, ownership, testing, query, federation and adapters | [Experience and consolidation](experience.md), [generation and scope](source-context.md). The owner excluded Workbench for this round. |
| 00 L16–29 | Foundation capabilities, theme, ecosystem and linked product decisions | [Architecture](architecture.md), [Lenso](lenso.md), [template and semantic runtime](runtime-template.md) |
| 00 L30–32 | Shared section structure, stable IDs, local patches and full replacement | [Template operations and individual acceptance cases](runtime-template.md) |
| 00 L33–39 | Plain Markdown, portable Core, agent workflow, measured performance, legacy migration and shared Lenso/standalone CLI | [Architecture and executable CLI](architecture.md), [runtime measurements](runtime-template.md), [Lenso migration](lenso.md) |
| 00 L40–47 | M1 site and machine outputs, shared move, starter in an empty directory | tests/workflow.test.ts, tests/starter.test.ts, scripts/test-pack.ts |
| 00 L48–60 | Historical 0.0.1 package layout, release and registry receipts; contract compatibility and independent consumers | scripts/test-pack.ts exercises current tarballs, installed types, CLI and isolated Reader. [Architecture](architecture.md) traces the later package split. |
| 01 L1–2, L7–9 | Previous integration and migration receipts | Historical PR #515. The published counts identify the earlier migration corpus. |
| 01 L3, L10–13 | Captured inputs, scoped reads and cancellation, build plans, navigation, independent Reader, optional providers and four-framework previews | [Source and context](source-context.md), [renderer and installed consumer](experience.md). External customer accounts were outside the original recorded test. |
| 01 L4–6 | Measured maintenance outcomes, chosen default appearance and baseline test counts | [Competitive maintenance](../competitive-maintenance.md) and [theme decision](experience.md). Percentages apply to the recorded trials. |
| 01 L14–17 | Dated integration receipts for direct views, shared source extraction, recorded CMS publications and the six-step Button guide | The current source/view regression and Notion Button browser scenario run in the gate below. Counts in L17 describe commit `33fc7e7f`. |
| 01 L18–19 | Index, earlier audit and three exclusions | The [source catalog](README.md) and its normative matrices track the 23 indexed documents. |
| 01 L20 | Ten-step real-library scenario and exact invalidation | The component handbook browser regression again emitted ten documents, recompiled one projection, reused 26 and recompiled zero examples. Both questions passed with first-place results. |
| 01 L21 | Dated validation, retrieval and external adoption scope | The original unit/browser counts and MRR identify `beebd6bd`. The fresh retrieval run below records its independent result. The maintenance experiment has no general 50% finding. |
| 01 L22 | Removal of the former framework-solid alias | The public Solid package is installed by `scripts/test-pack.ts`; the previous alias has no package in the workspace. |
| 01 L23 | Docs examples belong to Core and Site; independent Example SDK work deferred | The workspace provides `defineExample` and the Site adapters. The independent execution service is outside the active product. |
| 01 L24 | Native example verification, authorization, variants and stale published evidence | `tests/verify-examples-cli.spec.ts` exercises all four framework modules, prevents config evaluation without permission, distinguishes an absent placement, and observes failed, stale and passed results through a pinned Reader. |
| 01 L25 | Semantic or Markdown example projections and legacy compatibility | `tests/example-projections.spec.ts` checks standalone Reader, JS-disabled pages and switched React/Vue/Solid variants including the inherited group fallback. |
| 04 L1–4 | Earlier dual-RFC merge and route migration evidence | Original page records revision-specific routes, redirects and projection losses. No new Fumadocs work requested. |
| 04 L5–6 | Static and overridden site entry, identical machine projections, shared diagnostics | [Hybrid rendering](experience.md), tests/hybrid-projections.test.ts |
| 04 L7–8 | Five-group maintenance comparison | The original reports 19/20 successes and two trials per task/group. Both 50% targets remained unmet. |
| 08 L1–4 | Web-independent Reader, named navigation, outlines, publication inventory, atomic publish and fallback after extension removal | [Hybrid, publication and host cases](experience.md) |
| 08 L5–8 | Target-specific build times and bytes, client JS, mount and disposal counts | scripts/bench-projection-targets.mjs, scripts/bench-publication-targets.mjs, scripts/bench-hybrid.mjs |
| 08 L9–10 | Pinned integration regression, four framework exports, context switch and host permissions | [Source and context](source-context.md) and [renderer contracts](experience.md) |
| 11 L1–2 | Concurrent reads of the same artifact share in-flight transport and integrity work; completion and failure clear that state | tests/artifacts.test.ts exercises shared reads, changed bytes and retry. |
| 12 L1–3 | Sparse BM25 postings, per-section maximum across prefix expansions, filter and pagination parity | tests/search.test.ts and the retrieval evaluation. The page's 45 comparisons and medians identify its original two indices. |

### Example Runtime decision (19)

The source describes a separate product in §§1–9 and §§11–16. Its independent package, adapter runtime, sandbox infrastructure and associated roadmap were deferred by the later owner decision on page 01. The documentation integration in §10 (L142–144) and its embedding criterion (L209) still apply. The following checks exercise those responsibilities through the Docs SDK entry points.

| Documentation behavior | Executable evidence |
| --- | --- |
| Register an example with a module, named export, context and portable fallback. Read the published section independently of the preview. | `tests/example-projections.spec.ts` reads the same publication through a pinned Reader, the static page with JavaScript disabled, and the interactive host. |
| Select and verify the actual framework variant at a compatible placement. | `tests/verify-examples-cli.spec.ts` runs builds and Chromium mounts for Solid, React, Vue and Svelte. Its two scoped pages use the same export and can each render only one audience variant. |
| Expose verification separately from presentation, retaining evidence and provenance after publication. | `tests/example-verification-evidence.test.ts` checks the verifier, inputs, environment and variant and exercises a contract and the Inspector. `tests/verify-examples-cli.spec.ts` reads the failed, stale and repaired evidence from real publications. |

## Recheck against main `7436c628`

The following exact Space Markdown exports were reviewed on December 3. Line numbers count logical lines including an unterminated final line. Pages 00, 04, 08, 11, 12, 20, 21 and 22 have the same line content as the earlier audit. Page 01 adds the integration and product decisions in L14–25. The source-range dispositions for the longer documents remain in [runtime and templates](runtime-template.md) and [Lenso migration](lenso.md).

| Source ID | Lines | SHA-256 of export |
| --- | ---: | --- |
| 00 | 60 | `9550676b8294151031e0c6f8c40aef5b3edd1d6f74378b3a3fe854f903017c98` |
| 01 | 25 | `2b81360094742c9fc541d8f234900e698adfff7f1b280ec2ab1bed3ef3d12fee` |
| 04 | 8 | `a94946e64d5aef83014c1787593d91513ea240c5566418f2d885c9c5f34c7dcf` |
| 08 | 10 | `d06a527e9c587319d1e1a48941149a8820844c0bf27092b68c2d4455f291db6d` |
| 11 | 2 | `a3f1348fcace3ebb1d40ba0f24bc70ff9c1cbcea66e496361a5bfb695bd67803` |
| 12 | 3 | `fda1cafbef8e06021c9385462486cd98d7795d93d52066cec2af9f358ab3ef1d` |
| 20 | 188 | `614d30b2f8396ffbd5690e20c683694e57d43aee55fe0b5aa67dae80565472e2` |
| 21 | 390 | `ab90b9a46e90b4b78fb55f657bf9c1a24e38c40cff9d1cf748f22ec66f74ddb9` |
| 22 | 167 | `fbbcb58030030829115018a69e2505f39425e6fc516a0da051abf98812418c6a` |

The frozen installation and type check passed on Node 26.10.0 / Bun 1.4.4. The sample site built, and the retrieval evaluation returned Recall@3 1.0, MRR 0.8905 and 25 correct citations. The following focused Node run passed 114 cases with no skips. It covers the plan lifecycle, exact editions, cached rebuilds, concurrent pinned reads and retries, prefix ranking, Lenso migration and independent consumers.

```sh
node --import tsx --test --test-concurrency=3 tests/{workflow,operations,core,artifacts,search,lenso-migration,semantic-incremental,semantic,projection,publication-targets,source-views,react-example,hybrid-projections,source-composition,starter,apply-safety}.test.ts
bunx playwright test tests/{component-handbook,example-projections,verify-examples-cli,notion-button}.spec.ts --workers=1
```

All seven browser cases passed. The tarball install gate also passed the four-document build, shared Agent section move, headless reads and standalone static deployment. Its standalone Reader had zero transitive packages. These checks exercise the current package contract; historical release checksums, customer deployments, human screen-reader acceptance and long-term adoption retain their separately recorded scopes.
