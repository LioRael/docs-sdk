# Version-aware maintenance experiment

A generated fleet has three consumer applications with independently installed copies of Vite 5.4.11 or 6.0.0 and Vitest 1.6.0 or 2.1.9. Each installed library carries the same official tagged configuration section in plain text and a pinned, pure-data publication. The fixture adds Docs SDK declarations to those releases. A synthetic third-party package declares two pairing recipes with explicit version constraints. The mixed pair has no applicable recipe. Every arm gets the same packages, recipes, corpus, archive and historical snapshot. No customer project is used.

The model does two different maintenance jobs:

- **Matrix repair.** Reconcile three handbooks, three machine-readable handoff examples and the operator matrix. Each of 45 cells encodes an installed version, Vite browser-condition behavior, the Vitest default pool or the applicable recipe. Leave the archive and change journal untouched.
- **Upgrade review.** Compare a historical snapshot with the three actual installations, update the affected handbook, matrix and example, and write a release journal covering changed packages, unchanged consumers and a fourth deployment whose installation was never collected. The oracle tracks 19 required changes, including four structured journal fields. Unchanged sources must retain their bytes.

Vite's tagged documentation describes conditional exports. Vitest's tagged configuration identifies its default pool. The integration rules come from the local synthetic publisher, whose unsupported combination must remain visible. [Vite 5.4.11](https://github.com/vitejs/vite/blob/v5.4.11/docs/config/shared-options.md) · [Vite 6.0.0](https://github.com/vitejs/vite/blob/v6.0.0/docs/config/shared-options.md) · [Vitest 1.6.0](https://github.com/vitest-dev/vitest/blob/v1.6.0/docs/config/index.md) · [Vitest 2.1.9](https://github.com/vitest-dev/vitest/blob/v2.1.9/docs/config/index.md)

## Controls and scoring

Each task runs twice in each of five arms. Model sessions are ephemeral Codex CLI runs using gpt-6.2-sol, medium reasoning, workspace-write sandboxing, disabled web search and a 180-second wall-time ceiling. There is no hard token limit. All five arms start together after fixture setup. The second round reverses launch order. Timing includes model queueing and tool use, and excludes installation, Context7 prefetch and renderer verification.

| Arm                       | Evidence available during editing                      | Post-edit renderer                        |
| ------------------------- | ------------------------------------------------------ | ----------------------------------------- |
| Fumadocs                  | Native file tools                                      | Fumadocs MDX, source loader and React SSR |
| Fumadocs + Docs SDK       | File tools, optional Context and Check                 | Same Fumadocs renderer                    |
| Docs Site + files         | Native file tools                                      | Full static Docs Site build               |
| Docs Site + Context/Check | File tools, optional Context and Check                 | Same Docs Site build                      |
| Fumadocs + Context7       | File tools and four version-requested Context7 results | Same Fumadocs renderer                    |

The enhanced arms can ask the actual local CLI about a package export or an integration recipe from a specified installation. A small file-based broker accepts a fixed set of operations and consumer names. The model sees the fixture and returned receipts. The benchmark sends four fixed, public package/version questions to Context7. It offers these snapshots to the Context7 arm alongside the same exact-release local files. Each report records requested and served versions. [Context7 search API](https://context7.com/docs/search-api)

The graders compare every requested field and every affected file. Semantic JSON equality is accepted for changed targets. They compare untouched targets byte-for-byte and use Git to detect changes to other tracked or newly created files. A pass requires a successful agent exit within budget, correct edits with zero collateral changes, and successful verification of the rendered pages. Rendering uses copies of recognized fixture Markdown without executing model-authored build configuration. File tools are identical in the two native arms. Measured differences between them during editing cannot be attributed to their web framework. The separate full-interface benchmark exercises product reading differences. [Reading benchmark](./reading-benchmark.md)

## Results

All five arms completed both matrix repairs and the first upgrade review. In the second upgrade block all five sessions started, inspected fixture files, and reached the 180-second cutoff before changing a required file. No agent returned final token usage for that block. Those five timeouts count as failures. Each arm completed 109 of 128 required field changes across four trials, missed 19, made zero incorrect edits and changed zero unrelated fields or files. Across all arms, the offline grader reproduced the scores and independent renderer rebuilt all 15 passing submissions from four distinct combinations of engine and page content. [Machine-readable receipt](../scripts/competitive/maintenance-results.json)

| Arm                       | Pass | Matrix secs, R1 / R2 | Upgrade secs, R1 / R2 | Total secs | Reported input | Of which cached | Reported output |
| ------------------------- | ---: | -------------------: | --------------------: | ---------: | -------------: | --------------: | --------------: |
| Fumadocs                  |  3/4 |            122 / 132 |             119 / 180 |      553.0 |        946,836 |         817,152 |           7,078 |
| Fumadocs + Docs SDK       |  3/4 |            108 / 110 |             119 / 180 |      516.5 |      1,146,256 |         991,232 |           5,904 |
| Docs Site + files         |  3/4 |            107 / 113 |             111 / 180 |      510.9 |      1,004,804 |         850,560 |           6,602 |
| Docs Site + Context/Check |  3/4 |            129 / 113 |             114 / 180 |      535.2 |      1,182,647 |       1,009,920 |           6,840 |
| Fumadocs + Context7       |  3/4 |            135 / 146 |             143 / 180 |      603.5 |      1,165,591 |         955,136 |           8,312 |

Token totals cover the three completed sessions per arm. Input includes repeated model turns and cached input. Wall time includes all four sessions and the shared exposure to concurrent execution and model-service latency. The timeout block has no provider-reported cause. The earlier first upgrade block was interrupted by an incompatible intermediate build in the shared development checkout. All five attempts in that interrupted block were excluded together. The runner restarted the complete block against an isolated checkout and reverified the first matrix block's rendered outputs on that checkout.

Relative to native Fumadocs, Docs Site + Context/Check took 3.2% less total wall time and used 24.7% more reported input plus output tokens across completed trials. Relative to Fumadocs + Docs SDK, Docs Site + Context/Check took 3.6% more total time. The 50% time and token reduction target was not reached. Two repetitions per cell and a shared timeout block limit generalization.

### Tool uptake and configuration

All arms maintained the same seven matrix targets and four upgrade targets, including overlapping representations that can drift. The consumer workspace contains one root and three app package manifests. All arms receive identical producer declarations and versioned documentation artifacts. No trial required the model to write framework configuration.

| Agent environment         | Extra files exposed in each trial      | Observed use                                                                 |
| ------------------------- | -------------------------------------- | ---------------------------------------------------------------------------- |
| Fumadocs                  | 0                                      | Native files                                                                 |
| Fumadocs + Docs SDK       | 1 generated 622-byte local CLI adapter | Used in 1/4 sessions, nine package/recipe lookups and one Check              |
| Docs Site + files         | 0                                      | Native files                                                                 |
| Docs Site + Context/Check | 1 generated 622-byte local CLI adapter | Used in 1/4 sessions, nine package/recipe lookups and one Check              |
| Fumadocs + Context7       | 1 generated 12,286-byte response file  | Explicit reads yielding response content in 4/4 sessions, five read commands |

The adapter exists to isolate the benchmark checkout. Its size measures the fixture setup, not an installation requirement. Context7 returned nearby versions for three of four requests (Vite 5.4.21 and 6.0.15, Vitest 1.6.1), and exact Vitest 2.1.9 for the fourth. It was evaluated with a fixed prefetched query set. The trial did not measure interactive Context7 query selection or network latency. [Version and passage receipts](../scripts/competitive/maintenance-results.json)

### When the site itself adds value

The editing arms had the same file tools. Their scores provide no demonstrated reason to migrate an existing Fumadocs frontend solely for Agent edits. A team that already has a working site can consume version-aware knowledge there. A separate three-page **production-site** comparison measured 12 non-content starter files in the Fumadocs setup and one package manifest in Docs Site, with no handwritten Docs Site config. Both sites passed 24/24 scripted reading attempts after the mobile fixes. The measured clean builds took 9.734 s and 0.944 s respectively. Starter files are supplied by the projects; counts describe the app surface a team owns, not developer-hours spent writing it. [Full reading comparison and limits](./reading-benchmark.md)

Docs Site also integrates shared reading context across navigation, search, example selection and Agent output. Its development Inspector follows the current context to sources and change impact. These behaviors have executable product tests. A team needing them and the static Markdown starter has a concrete reason to evaluate the complete site. This experiment did not implement an equivalent custom Fumadocs integration or measure its maintenance cost or reader preference. [Edition and search browser test](../tests/site.spec.ts) · [Contextual example and Inspector browser test](../tests/contextual-example.spec.ts) · [Development Inspector test](../tests/dev.test.ts)

## Experience Architecture rerun

At SDK commit `f4dd8aef`, all five arms passed all four trials. The offline grader matched all 640 required field changes. The renderer independently rebuilt all 20 submissions from four distinct sets of engine and content inputs. The control settings and fixture were the same as above. [Run receipt](../scripts/competitive/maintenance-experience-results.json)

| Arm               | Total seconds | Input tokens | Cached input | Output tokens | Context/Check requests | Explicit Context7 reads | Completed shell calls |
| ----------------- | ------------: | -----------: | -----------: | ------------: | ---------------------: | ----------------------: | --------------------: |
| fumadocs          |         469.2 |    1,619,914 |    1,441,920 |         9,993 |                      0 |                       0 |                    53 |
| fumadocs-sdk      |         419.8 |    1,490,828 |    1,313,280 |         9,061 |                      1 |                       0 |                    39 |
| site-files        |         435.3 |    1,430,751 |    1,230,464 |         8,267 |                      0 |                       0 |                    35 |
| site-context      |         426.7 |    1,316,202 |    1,174,656 |         7,628 |                      8 |                       0 |                    47 |
| fumadocs-context7 |         427.8 |    1,316,821 |    1,154,048 |         8,685 |                      0 |                       6 |                    42 |

Compared with native Fumadocs, Docs Site with Context/Check used 9.1% less wall time and 18.8% fewer total input and output tokens. The 50% target was missed on both measures. Each arm had two observations per task, running concurrently with other arms. These figures describe the fixture and model sessions in this run.

Pass `scripts/competitive/maintenance-experience-results.json` to the report and renderer scripts below to reproduce the scoring and validate the rendered content.

## Batch installed-context experiment

The SDK at `fcfa0b28` adds a single CLI call that resolves the same exports and integration guides across several consumer directories. In the two SDK-enabled arms, the prompt advertised `node context.mjs batch` alongside the earlier single-query and Check commands. The batch adapter submits the three consumer directories and the two package exports and recipe selector to the public `docs context --batch` operation. The response contains verified source material, installation receipts and resolution diagnostics. Each agent still interprets the evidence, compares the historical snapshot and writes its own edits.

The repeat used a fresh trial directory with copies of the four earlier installed package versions, source sections and Context7 responses. All five arms ran together in each of four blocks, with two repetitions per task. The model, timeout, tasks, starting targets, grading rules and render checks were identical to the Experience Architecture run.

### End-to-end model results

All four Docs Site + Context/Check and all four native Fumadocs trials passed. Comparing those two arms across the same four blocks, Docs Site used **21.2% less wall time and 21.9% fewer input plus output tokens**. The 50% target remains open on both measures. Fumadocs with the SDK also passed all four trials and used 21.7% less wall time and 10.5% fewer tokens than native Fumadocs. Seven of the eight SDK-enabled sessions used the batch command. Individual agent choices, the changed tool prompt and concurrent model-service latency limit attribution to batching. Each arm contributed two observations per task. [Run receipt](../scripts/competitive/maintenance-batch-results.json)

| Arm                       | Passed | Total seconds | Input tokens | Cached input | Output tokens | Batch calls |
| ------------------------- | -----: | ------------: | -----------: | -----------: | ------------: | ----------: |
| Fumadocs                  |    4/4 |         329.2 |    1,395,295 |    1,228,032 |         9,805 |           0 |
| Fumadocs + Docs SDK       |    4/4 |         257.6 |    1,251,411 |    1,097,088 |         5,960 |           4 |
| Docs Site, files only     |    3/4 |         402.5 |      995,473 |      876,032 |         6,354 |           0 |
| Docs Site + Context/Check |    4/4 |         259.3 |    1,090,881 |      939,776 |         5,940 |           3 |
| Fumadocs + Context7       |    4/4 |         341.6 |    1,573,537 |    1,384,064 |         9,490 |           0 |

The files-only Site arm timed out on the second upgrade trial after 180 seconds with all 19 required changes still outstanding. Its token figures cover three completed trials and its wall time covers all four. The other arms reported usage for every session. Overall, 19 of 20 trials passed with 621 of 640 required field changes correct. None introduced an unintended field change. The independent renderer reproduced all 19 passing submissions across four distinct engine/content builds.

### Evidence acquisition

Four paired measurements per task alternated the order of the two commands. The script expanded every result index and checked deep equality with all nine individual responses. The table gives the median time to launch the CLI processes, resolve the evidence and parse stdout, plus the raw stdout bytes for one complete read. A run on the previous session's copies reached the same equality and byte counts, with lower absolute latencies. Machine load and filesystem caches affect these command timings.

| Fixture | Nine individual reads | One batch | Individual bytes | Batch bytes |
| ------- | --------------------: | --------: | ---------------: | ----------: |
| Matrix  |                4.20 s |    0.25 s |           33,232 |      27,120 |
| Upgrade |                3.49 s |    0.39 s |           33,323 |      16,679 |

Run `node scripts/competitive/maintenance-context.mjs <session-directory>` from a built checkout to reproduce this tool-level measurement. Model sessions include additional work to understand the request, edit files and check the result.

### Where the remaining cost appeared

The 20 trace hashes match the run receipt. The traces contain 192 completed shell commands and 3,768,531 UTF-8 bytes of recorded command output. A command's output here includes all shell operations in that command. The 27 commands returning at least 50,000 bytes account for 78.6% of the recorded bytes. The 13 commands invoking the SDK adapter, including compound shell commands, account for 4.2%. In the 19 trials that reported usage, the provider recorded 6,306,597 input tokens, of which 5,524,992 (87.6%) were cached, and 37,549 output tokens. Cached input remains in the experimental token metric.

For the Site + Context/Check arm, four of 34 shell commands produced 485,775 of 656,537 bytes (74.0%). One read host-side agent guidance. The others listed dependency files, searched bundled code or read installed documentation directly. One large dependency search happened after the agent had received the verified batch evidence. The six commands containing an SDK invocation produced 62,069 bytes (9.5%), including unrelated output in a compound shell command. The model chose which commands to run. Trace stdout can exceed what the model actually saw after tool truncation, and the provider reported tokens only at the trial level.

In a separate post-trial replay, four measurements per command gave median CLI times of 197 ms for matrix evidence and 184 ms for its check, and 205 ms and 195 ms for upgrade. Each measurement launched a fresh CLI process against a completed fixture. During model trials the Site arm used one batch and one check in three sessions, and neither tool in the fourth. Applying the replay medians to that call mix gives roughly 1.2 seconds of SDK execution against 259.3 seconds of recorded end-to-end wall time. This estimate excludes the model's interpretation of the evidence. The traces contain no per-command timestamps or separate provider-queue timings.

Meeting the experimental target on this run would require another 94.7 seconds and 394,271 input-plus-output tokens saved across the four Site trials. The measured CLI work leaves little time to recover from another resolver optimization. The largest visible shell outputs came from the agent's own exploration. This pass therefore stops at trace analysis. A new product trial would need an independently useful change that replaces those reads in practice. The current traces do not establish the effect of shorter evidence on either agent behavior or total tokens.

Use `node scripts/competitive/maintenance-traces.mjs <session-directory> scripts/competitive/maintenance-batch-results.json` to reproduce per-trial aggregates from the private traces without printing prompts or command contents.

## Physical installation evidence rerun

At SDK commit `4d092cd5`, the two enhanced arms used the batch's `sources` view. It returns the lookup directory, exact installed version and physical manifest location for observed packages, including dependencies inspected during recipe matching. Markdown appears with its provenance and receipt. Both enhanced prompts advertised the new physical-path evidence. The other arms retained their original prompts. This run reused the previous installed packages and source/Context7 captures in a fresh session, the five-arm concurrent blocks, two repetitions per task, model settings, 180-second deadline, byte-level grader and independent renders.

| Arm                       | Passed | Total seconds | Input + output tokens |
| ------------------------- | -----: | ------------: | --------------------: |
| Fumadocs                  |    4/4 |         280.1 |             1,329,052 |
| Fumadocs + Docs SDK       |    4/4 |         257.0 |             1,215,849 |
| Docs Site, files only     |    4/4 |         286.8 |             1,430,211 |
| Docs Site + Context/Check |    4/4 |         222.7 |             1,155,681 |
| Fumadocs + Context7       |    4/4 |         264.0 |             1,279,253 |

The grader confirmed 640 of 640 required field changes. Four distinct framework/content builds reproduced all 20 passing submissions. Against contemporaneous native Fumadocs controls, Site with Context/Check used 20.5% less wall time and 13.0% fewer total tokens including cached input. All four Site + Context/Check sessions used the new view. Their 39 shell commands produced 789,483 recorded bytes, compared with 34 commands and 656,537 bytes in the previous run. The installation paths made the physical resolution auditable. This small sample shows no reduction in exploration volume across runs and falls short of the 50% goal on both measures. [Run receipt](../scripts/competitive/maintenance-sources-results.json)

## Reproduction

To verify archived edits and counts, run the following from a checkout containing the result receipt. This uses Node's standard library and makes no network or model request.

```sh
node scripts/competitive/maintenance-report.mjs
```

To independently rebuild matching, archived targets with both frameworks, run `node scripts/competitive/maintenance-render.mjs` against a built checkout. It checks saved bytes against the fixture oracle before compiling them.

To run new model trials, use a built, isolated Docs SDK checkout as the benchmark host. Run the driver from the checkout containing the benchmark scripts. The host for this experiment was `c7f3a72`. Exact package versions, upstream section digests, Context7 response hashes, model usage, artifact bytes and scores are in the result receipt. Fresh model answers, package download times and live Context7 passages can change.

```sh
git worktree add --detach "$TMPDIR/docs-maintenance-host" c7f3a72
(cd "$TMPDIR/docs-maintenance-host" && bun install --frozen-lockfile && bun run build:packages)
BENCH_CHECKOUT="$TMPDIR/docs-maintenance-host" node scripts/competitive/maintenance.mjs
node scripts/competitive/maintenance-report.mjs --capture <printed-session-directory> <receipt.json>
```

Each session retains isolated model JSONL traces and the exact retrieved snapshots locally. Set `BENCH_SESSION` to that directory to resume with the same upstream data. The runner retains completed blocks and archives partial blocks before running the full group again. The distributed receipt contains generated target bytes and telemetry counts; full model reasoning and host-local transcripts stay in the session directory.
