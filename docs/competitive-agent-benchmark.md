# Agent task benchmark

The follow-up fleet experiment repeats two larger maintenance tasks across five arms and includes independently replayable edits and rendering. [Version-aware maintenance benchmark](./competitive-maintenance.md)

Both tasks required editing two guides for two different software versions while preserving an archived guide and all other source bytes. Each arm used a fresh local project, a fresh Codex CLI session, gpt-6.2-sol with medium reasoning, identical task wording apart from tool availability, native file access and a 180-second wall-time limit. One observation per task and arm. Build timings exclude installation and model time. The Fumadocs builder runs its MDX macro, source loader and React server renderer. Docs Site runs its complete static build. These two build timings measure different output scopes.

The first corpus used an independently published synthetic package. The second installed Vite 5.4.11 and 6.0.0 from npm and used the tagged shared-options documentation. The fixture added the same local documentation exports to both installed versions in all arms. Enhanced arms could run the ordinary Docs Context command; native arms could inspect the same local artifacts, package manifests, tagged prose and source files. Context7 additionally supplied its live version-specific Search responses to the agent before timing. The model inspected both responses. This measures assisted use after retrieval; it excludes Context7 network latency.

| Corpus       | Arm                 | Exact edits / 2 | Other mistakes | Seconds | Input tokens (cached) | Output tokens | Initial / repeat build ms | Successful Context calls |
| ------------ | ------------------- | --------------: | -------------: | ------: | --------------------: | ------------: | ------------------------: | -----------------------: |
| Two releases | Fumadocs            |               2 |              0 |    73.2 |     234,117 (210,816) |         1,320 |                1251 / 536 |                        0 |
| Two releases | Fumadocs + SDK      |               2 |              0 |    50.8 |     149,591 (131,456) |           716 |                 338 / 501 |                        2 |
| Two releases | Docs Site + files   |               2 |              0 |    88.7 |     403,602 (353,408) |         1,181 |                 961 / 738 |                        0 |
| Two releases | Docs Site + Context |               2 |              0 |    62.5 |     174,550 (126,848) |           893 |                 956 / 456 |                        2 |
| Vite         | Fumadocs + Context7 |               2 |              0 |    70.6 |     236,161 (204,288) |           938 |                 450 / 451 |                        0 |
| Vite         | Fumadocs            |               2 |              0 |    78.6 |     245,360 (212,224) |           991 |                1337 / 515 |                        0 |
| Vite         | Docs Site + Context |               2 |              0 |    74.6 |     278,983 (245,376) |         1,055 |                 670 / 561 |                        2 |
| Vite         | Docs Site + files   |               2 |              0 |    76.4 |     288,615 (255,872) |         1,056 |                 649 / 970 |                        0 |
| Vite         | Fumadocs + SDK      |               2 |              0 |    70.3 |     274,758 (245,376) |           882 |                 420 / 818 |                        2 |

All nine sessions produced the correct source changes and regenerated both expected pages. On the synthetic task adding Context to Site reduced total input tokens by 57% and time by 30%. On the Vite task the reductions were 3% and 2%. Fumadocs + SDK was faster than Site + Context on both tasks. These runs give users of an existing site a reason to try the dependency runtime independently. They do not establish a general 50% saving or justify a complete site migration on agent performance. Input counts include cached tokens, as reported by the CLI. Session length, machine load and service latency vary. No charge or monetary savings were inferred.

Context7 returned version metadata for both requests. For 5.4.11 it served v5.4.21 and marked it verified. For 6.0.0 it served v6.2.7 and marked it unverified. The model still completed the task correctly. The Docs SDK receipts identified the exact installed versions and local inventory digests. [Context7 Search API](https://context7.com/docs/search-api)

## Reproduce

Run from a built checkout with Bun, Node, npm, curl, Git and a signed-in Codex CLI. Every trial creates an independent directory under the system temporary directory, validates the source bytes, builds each framework and checks the rendered routes. Local JSONL logs retain actual tool calls and model usage. The benchmark sends only the public Vite query and version to Context7. The generated synthetic package remains local to the benchmark.

```sh
bun install --frozen-lockfile
bun run build:packages
node scripts/competitive/run.mjs
BENCH_CORPUS=vite node scripts/competitive/run.mjs fumadocs-context7 fumadocs site-context site-files fumadocs-sdk
```

A preliminary checkout-local pilot exposed a CLI flag-handling error. The enhanced agents fell back to file inspection. Those measurements were discarded. The recorded runs preflighted the Context launcher and checked actual successful tool calls. The byte comparator has since been tightened to hash non-target files, including binary dependencies.

## Blume and Starlight maintenance arms

The same runner can prepare real Blume and Starlight builds for the two-page maintenance task. Give each Astro host its own locked dependency installation. Blume uses the existing pin from [the Blume maintenance benchmark](./competitive-blume-maintenance.md). The Starlight fixture uses `@astrojs/starlight@0.41.1`, `astro@7.4.14` and `@astrojs/markdown-remark@7.2.0`. Fumadocs uses `fumadocs-core@16.19.7` and `fumadocs-mdx@15.6.4`.

```sh
BENCH_DEPENDENCIES=/absolute/path/to/fumadocs/node_modules \
BENCH_BLUME_DEPENDENCIES=/absolute/path/to/blume/node_modules \
BENCH_STARLIGHT_DEPENDENCIES=/absolute/path/to/starlight/node_modules \
node scripts/competitive/run.mjs site-context fumadocs blume starlight
```

Each Astro installation must have its package manifest and Bun lockfile beside `node_modules`. The runner copies both into the trial, installs from the lock, builds a baseline and checks the updated public URLs. The real Agent runs use `gpt-6.2-sol`, medium reasoning and a 180-second session limit. Each arm receives the same authored bytes and expected changes. The assisted Site arm also gets the local Context command. The grader checks both edited files, scans for changes to all other source bytes, and verifies that the two updated pages render the expected installed-version terms.

Set `BENCH_REPLAY=1` for a deterministic fixture run before allocating model time. Replay output is marked `reference-edit` and provides build and fixture acceptance only. The agent token and duration receipts go in the run directory printed by the harness.
