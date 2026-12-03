# Thousand-page publication benchmark

This benchmark generates 1,000 Markdown guides in ten folders, appends one sentence to the first guide, and publishes it again. The final clean build removes both the output and the fixture's disk caches. It checks byte equality of the full artifact inventory against the incremental publication, covering the HTML, Markdown, indexes and heading shards.

## Where the time went

A CPU profile of `a85b1c8` across the complete benchmark sampled 2.56 seconds in Markdown parsing, including 1.47 seconds while extracting visible text for search. The page assembly cache clones documents to isolate consumers. Those clones lost the parser evidence associated with compiled heading arrays. The warm search builder parsed 1,198 section bodies again. The publisher also scanned thousands of small files by opening a separate Node stream per file and listing sibling directories in sequence.

The compiler now keeps both search code policies with the existing exact-text heading evidence. Assembly clones preserve that evidence while isolating mutable documents. Search checks that the section consists of one matching artifact before reusing its visible text. Combined fragments, transformed Markdown and independently supplied documents use the ordinary parser when evidence is unavailable. The inventory scanner lists directories in batches and hashes the actual on-disk bytes using 16 bounded workers with one 64 KiB buffer each.

## Method

The comparison used Apple M2 Pro, macOS 27.2.1, Node 26.10.0 and Bun 1.4.4. Three isolated worktrees used frozen dependencies. Each execution started a fresh process and temporary project. All used the same benchmark runner and the same sample inputs from main (`58f5faa`). The generated CLI reference tracks the installed SDK, resulting in 1,074 total documents on main and 1,075 on the two next-generation variants.

The pre-optimization revision is `a85b1c8`. The optimized worktree contains the changes described here on that same base. Three consecutive rounds rotated the execution order through main/before/optimized, optimized/main/before, before/optimized/main. Every invocation verified its clean inventory. Wall times reflect local machine activity. Process CPU includes user and system time across threads in the Node process. RSS is the end-of-run sample.

| Median elapsed ms | Render, index, write | Full publish from compiled documents | Warm rebuild | One-page rebuild | Clean rebuild | RSS MiB |
| ----------------- | -------------------: | -----------------------------------: | -----------: | ---------------: | ------------: | ------: |
| main              |                 1608 |                                 1894 |         1939 |             1795 |          3851 |   748.7 |
| Before            |                 2605 |                                 3747 |         2958 |             2562 |         10015 |   442.1 |
| Optimized         |                 1968 |                                 5291 |         2513 |             2884 |          5131 |   491.7 |

| Median Node CPU ms | Render, index, write | Full publish from compiled documents | Warm rebuild | One-page rebuild | Clean rebuild |
| ------------------ | -------------------: | -----------------------------------: | -----------: | ---------------: | ------------: |
| main               |                 2646 |                                 3578 |         3152 |             3266 |          4950 |
| Before             |                 2953 |                                 4248 |         3827 |             3550 |          6075 |
| Optimized          |                 2285 |                                 3082 |         2714 |             3011 |          4316 |

The changes reduced process CPU in every reported phase. Elapsed times varied substantially. In these end-to-end runs, optimized full publish, warm, one-page and clean rebuild wall-time medians exceeded main. The warm search builder reused 1,020 of 1,204 section bodies and parsed 184, compared with 6 reused and 1,198 parsed before the change. The edited build compiled one page. The complete optimized and pre-optimization inventories after the edit matched across all six runs at SHA-256 `2683125dda8f9bd67b8373c1f946c1c06f0ee8d7c91e30bca3c4dac31c7d22ee`.

## Interleaved edits

This comparison keeps two independent builder processes alive. Each owns a private fixture, compiler caches and publications. The driver appends identical prose, waits for one real build to finish, and alternates which checkout runs first. Each worker deletes its fixture caches and verifies a final independent clean build after the last edit.

| Pair               | Variant   | Six elapsed times, ms              | Median elapsed ms | Median process CPU ms |
| ------------------ | --------- | ---------------------------------- | ----------------: | --------------------: |
| main / optimized   | main      | 2742, 1983, 1651, 1761, 1527, 1820 |            1790.3 |                3432.1 |
| main / optimized   | optimized | 1833, 1779, 1503, 1825, 1525, 1648 |            1713.5 |                2822.8 |
| before / optimized | before    | 2236, 2157, 1561, 1952, 2025, 1877 |            1988.1 |                3454.1 |
| before / optimized | optimized | 1800, 1462, 1782, 1592, 1883, 1672 |            1727.1 |                2851.9 |

In the steady-state comparison against main, median edit latency fell 4.3% and process CPU fell 17.8%. Against the pre-optimization revision, median edit latency fell 13.1% and process CPU fell 17.4%. The pre-optimization and optimized inventories after all six identical edits also matched at SHA-256 `d3c4f637f858023f372c37753649913aa9db713770b94e5cc7356ad203ff1cf1`. These observations cover this corpus and machine. The stand-alone full-pipeline timings have a wider spread than these interleaved measurements.

## Interleaved warm and clean builds

Four further rounds compared main with the optimized implementation, alternating order each round. Warm steps ran the ordinary builder with unchanged inputs and in-memory caches. Clean steps removed output and disk caches and invoked an independent builder without supplying in-memory caches. Cleanup time was outside the measured step.

| Workload | Variant   | Four elapsed times, ms | Median elapsed ms | Median process CPU ms |
| -------- | --------- | ---------------------- | ----------------: | --------------------: |
| warm     | main      | 2896, 2590, 2084, 1945 |            2336.9 |                5129.4 |
| warm     | optimized | 1958, 1798, 1723, 1634 |            1760.8 |                4151.8 |
| clean    | main      | 3658, 3041, 3023, 2947 |            3031.8 |                5235.9 |
| clean    | optimized | 2743, 2166, 2686, 2643 |            2664.7 |                4190.2 |

The paired runs measure the three user-facing build paths under comparable machine activity. The separate full-pipeline runs above capture process-to-process variability and retain the observed slower stand-alone publication timings. A single integrated run of the working tree at `83071cc` with the optimization also reproduced its full inventory after a one-page edit on 1,075 documents.

## Reproduction

Install each checkout's frozen dependencies and build its packages with `bunx tsc -b tsconfig.packages.json`. From the checkout containing the updated harness, run:

```sh
bun run bench:site --fixture-root "$MAIN_CHECKOUT" --verify-clean 1000
node scripts/bench-site-pair.mjs "$MAIN_CHECKOUT" "$OPTIMIZED_CHECKOUT" "$MAIN_CHECKOUT" 6
node scripts/bench-site-pair.mjs "$BEFORE_CHECKOUT" "$OPTIMIZED_CHECKOUT" "$MAIN_CHECKOUT" 6
node scripts/bench-site-pair.mjs "$MAIN_CHECKOUT" "$OPTIMIZED_CHECKOUT" "$MAIN_CHECKOUT" 4 warm
node scripts/bench-site-pair.mjs "$MAIN_CHECKOUT" "$OPTIMIZED_CHECKOUT" "$MAIN_CHECKOUT" 4 clean
```

The paired driver places temporary runners under each checkout's ignored `.docs-sdk/` and removes them on completion. To repeat the full pipeline against a baseline with the identical harness, copy `scripts/bench-site.ts` into that checkout's `.docs-sdk/` and run it there with `node --import tsx .docs-sdk/bench-site.ts --fixture-root "$MAIN_CHECKOUT" --verify-clean 1000`. The harness uses the manifest cache when the checkout supplies it.

The targeted regression command exercises exact-text search reuse, code policy changes, mutation isolation, heading reads, artifact integrity, and publication history:

```sh
node --import tsx --test tests/search.test.ts tests/read-heading.test.ts tests/page-assembly-cache.test.ts tests/artifacts.test.ts
```

## Experience Architecture measurement

At `1c8c9a2`, `bun run bench:site 100 1000` built the SDK sample with 1,000 additional pages (1,084 documents total). Capture took 178 ms, project loading 1,275 ms, compilation 1,380 ms, Vite builds 1,289 ms, and rendering, indexing and writing took 1,111 ms. A warm rebuild took 3,859 ms. Rebuilding after one page edit took 2,651 ms, compiling one Markdown page and encoding one shard while reusing 1,148 shards. Process RSS at the end was 597 MiB. These are single local measurements taken while browser verification was running.

On the same machine, `bun run bench 1000` read 1,000 exact sections in 0.52 ms and ran 100 search queries in 236 ms. The packed standalone Reader installed with zero dependencies in 290 ms. Its browser benchmark entry bundled to 2,287 gzip bytes. The package tarball was 50,079 bytes, and fresh-process import took a median 4.75 ms on Node 26.10.0. Reproduce the install measurement with `node scripts/bench-reader-install.mjs . reader`.

The workspace adoption check uses two independently versioned packages from the Fumadocs monorepo at `794a87cef5cef0c130a207d64fcd0c79a1fd5516`. It copies the original manifests, workspace declaration and README bytes into a temporary directory. It then adds a Docs SDK publication for fumadocs-core 16.19.8 and one for fumadocs-typescript 5.6.3, reads each with a separate Reader and builds both routes into a root site. Run `node scripts/competitive/workspace-adoption.mjs <fumadocs-checkout>` to reproduce this two-package adoption sample.

### Changes to a real component collection

`node --import tsx scripts/competitive/component-lifecycle.mjs <fumadocs-checkout>` imports the original Default and Clerk TOC source files from the Fumadocs revision above into a consumer-owned package. Twelve states produced byte-identical artifact inventories in a long-running development builder and an independent clean process. The checks cover a new public module, a changed prop, re-export, path alias change, rename and removal, authored takeover and byte-exact restoration, template and schema changes, and a package version change. A deliberately invalid schema failed in both builders and preserved the prior development publication. Versions 1.0.0 and 2.0.0 of the fixture produced distinct pinned modules. After changing the real Clerk component signature, CLI impact identifies the new prop. Changed context and the default MCP Check report identical findings and snapshot revisions. Adding JSDoc to the cited source clears the missing-description finding. The script reports per-step elapsed time and RSS for the development process.
