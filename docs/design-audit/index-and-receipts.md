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
| 01 L3, L10–13, L14–17 | Captured inputs, scoped reads and cancellation, build plans, navigation, independent Reader, optional providers and four-framework previews | [Source and context](source-context.md), [renderer and installed consumer](experience.md). External customer accounts were outside the original recorded test. |
| 01 L4–6 | Measured maintenance outcomes, chosen default appearance and baseline test counts | [Competitive maintenance](../competitive-maintenance.md) and [theme decision](experience.md). Percentages apply to the recorded trials. |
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
