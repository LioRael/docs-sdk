# Compare documentation tasks

Run the same change against Docs Site, Fumadocs, VitePress and Starlight. Each trial starts with a new directory, two applications using different versions of a sample dependency, the corresponding versioned manuals and an archived guide. The grader checks the actual edited files and builds both live guides.

## Verify the fixtures first

Use Node in the repository's development range and Bun 1.4.4. From the repository root:

```sh
bun install --frozen-lockfile
bun run build:packages
BENCH_REPLAY=1 BENCH_TASK=all node scripts/competitive/run.mjs site-files fumadocs vitepress starlight
```

VitePress and Starlight use the separate [pinned dependencies](static-hosts/package.json) and frozen lock in each temporary project. The Fumadocs adapter compiles MDX and renders pages with React's static renderer. The other adapters build static sites. Their build times measure different work. Use the shared content assertions to compare completed tasks.

Replay applies reference edits without starting an agent. It tests fixture preparation, source checks, builds and rendered content. A successful replay supplies no evidence about model performance.

## Measure agent attempts

Authenticate the Codex CLI, choose a model available in your account and run the same configuration for every host. These jobs use your model quota. Three rounds of the following matrix start 36 agent sessions.

```sh
BENCH_MODEL="$MODEL" BENCH_TASK=all BENCH_REPEATS=3 node scripts/competitive/run.mjs site-files fumadocs vitepress starlight
```

Each turn has 180 seconds and medium reasoning effort. Host order rotates across rounds. Select a single task with `BENCH_TASK=create`, `repair` or `upgrade`. The default is `upgrade`.

| Task    | Expected edit                                                                                                 |
| ------- | ------------------------------------------------------------------------------------------------------------- |
| Create  | Add the writer guide using the reader guide's structure and the option for the writer's installed dependency. |
| Repair  | Undo the incorrect option copied from the writer guide into the reader guide.                                 |
| Upgrade | Replace obsolete options in both guides, respecting the two installed versions.                               |

The grader compares edited guides byte for byte with independent fixture values. It checks the archive and other source files for unintended changes, runs a fresh verification build and inspects both rendered guides. The first-build metric records only attempts made through the requested `node verify.mjs` command. First builds that the harness never observed remain unknown.

To isolate the effect of adding version-aware lookup, compare a paired run with the same model and task settings:

```sh
BENCH_MODEL="$MODEL" BENCH_TASK=all node scripts/competitive/run.mjs site-files site-context fumadocs fumadocs-sdk
```

The two enhanced arms also offer `node context.mjs <consumer-directory>`. Report those results separately from the file-only comparison. The optional `BENCH_CORPUS=vite` mode uses real tagged Vite sources, needs network access and supports the upgrade task only.

## Read the results

The first line prints a fresh local output directory. Each run writes `environment.json`, exact prompts, JSONL traces, `results.json` and `summary.json`. A failed trial sets a nonzero exit status and the matrix continues. Group results by framework and task. Separate harness failures from agent failures before drawing a conclusion.

- **Completion** includes failed attempts in the denominator. The first-build rate additionally requires the final edit and rendered checks to pass.
- **Time and usage** include measured failures. Each mean reports its observation count. Token totals count input and output once, since cached input is already included in input usage.
- **Unsupported commands** flag failed commands with diagnostics such as an unknown option or missing export. Review the trace before classifying a hallucination. A deliberate probe can trigger the same message.

For publication, include the checkout revision, lockfiles, model, task, budget, number of rounds, denominators and failures. Inspect traces for local paths and sensitive text before sharing. See the [consumer evaluation suite](../../tests/agent-evals/README.md) for fresh installs, integration tests and Skill comparisons.
