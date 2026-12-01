# Version-aware maintenance experiment

A generated fleet has three consumer applications with independently installed copies of Vite 5.4.11 or 6.0.0 and Vitest 1.6.0 or 2.1.9. Each installed library carries the same official tagged configuration section in plain text and a pinned, pure-data publication. A synthetic third-party package publishes two tested-by-declaration pairing recipes. The mixed pair has no applicable recipe. Every arm gets the same packages, recipes, corpus, archive and historical snapshot. No customer project is used.

The model does two different maintenance jobs:

- **Matrix repair.** Reconcile three handbooks, three machine-readable handoff examples and the operator matrix. Each of 45 cells encodes an installed version, Vite browser-condition behavior, the Vitest default pool or the applicable recipe. Leave the archive and change journal untouched.
- **Upgrade review.** Compare a historical snapshot with the three actual installations, update the affected handbook, matrix and example, and write a release journal covering changed packages, unchanged consumers and a fourth deployment whose installation was never collected. The oracle tracks 19 required changes, including four structured journal fields. Unchanged sources must retain their bytes.

Vite's tagged documentation describes conditional exports. Vitest's tagged configuration identifies its default pool. The integration rules come from the local synthetic publisher, whose unsupported combination must remain visible. [Vite 5.4.11](https://github.com/vitejs/vite/blob/v5.4.11/docs/config/shared-options.md) · [Vite 6.0.0](https://github.com/vitejs/vite/blob/v6.0.0/docs/config/shared-options.md) · [Vitest 1.6.0](https://github.com/vitest-dev/vitest/blob/v1.6.0/docs/config/index.md) · [Vitest 2.1.9](https://github.com/vitest-dev/vitest/blob/v2.1.9/docs/config/index.md)

## Controls and scoring

Each task runs twice in each of five arms. Model sessions are ephemeral Codex CLI runs using gpt-6.2-sol, medium reasoning, workspace-write sandboxing, disabled web search and a 180-second wall-time ceiling. There is no hard token limit. All five arms start together after fixture setup. The second round reverses launch order. Timing includes model queueing and tool use, and excludes installation, Context7 prefetch and renderer verification.

| Arm | Evidence available during editing | Post-edit renderer |
| --- | --- | --- |
| Fumadocs | Native file tools | Fumadocs MDX, source loader and React SSR |
| Fumadocs + Docs SDK | File tools, optional Context and Check | Same Fumadocs renderer |
| Docs Site + files | Native file tools | Full static Docs Site build |
| Docs Site + Context/Check | File tools, optional Context and Check | Same Docs Site build |
| Fumadocs + Context7 | File tools and four version-requested Context7 results | Same Fumadocs renderer |

The enhanced arms can ask the actual local CLI about a package export or an integration recipe from a specified installation. A small file-based broker accepts a fixed set of operations and consumer names. The model sees the fixture and returned receipts. The benchmark sends four fixed, public package/version questions to Context7. It offers these snapshots to the Context7 arm alongside the same exact-release local files. Each report records requested and served versions. [Context7 search API](https://context7.com/docs/search-api)

The graders compare every requested field and every affected file. Semantic JSON equality is accepted for changed targets. They compare untouched targets byte-for-byte and use Git to detect changes to other tracked or newly created files. A pass requires a successful agent exit within budget, correct edits with zero collateral changes, and successful verification of the rendered pages. Rendering uses copies of recognized fixture Markdown without executing model-authored build configuration. File tools are identical in the two native arms. Measured differences between them during editing cannot be attributed to their web framework. The separate full-interface benchmark exercises product reading differences. [Reading benchmark](./reading-benchmark.md)

## Reproduction

To verify archived edits and counts, run the following from a checkout containing the result receipt. This uses Node's standard library and makes no network or model request.

```sh
node scripts/competitive/maintenance-report.mjs
```

To run new model trials, use a built, isolated Docs SDK checkout as the benchmark host. Run the driver from the checkout containing the benchmark scripts. The host for this experiment was `c7f3a72`. Exact package versions, upstream section digests, Context7 response hashes, model usage, artifact bytes and scores are in the result receipt. Fresh model answers, package download times and live Context7 passages can change.

```sh
git worktree add --detach "$TMPDIR/docs-maintenance-host" c7f3a72
(cd "$TMPDIR/docs-maintenance-host" && bun install --frozen-lockfile && bun run build:packages)
BENCH_CHECKOUT="$TMPDIR/docs-maintenance-host" node scripts/competitive/maintenance.mjs
node scripts/competitive/maintenance-report.mjs --capture <printed-session-directory> <receipt.json>
```

Each session retains isolated model JSONL traces and the exact retrieved snapshots locally. Set `BENCH_SESSION` to that directory to resume with the same upstream data. The runner retains completed blocks and archives partial blocks before running the full group again. The distributed receipt contains generated target bytes and telemetry counts; full model reasoning and host-local transcripts stay in the session directory.
