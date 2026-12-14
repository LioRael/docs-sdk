# Consumer Skill evaluation

Compare downstream jobs under the same model, candidate tarballs, time limit and fixtures. Arm A receives public declarations and local tool help. Arm B also receives the product guides and, for Site tasks, a local documentation snapshot. Arm C adds the discoverable product Skill to B. Arm D uses the previous Skill with the same guides. Arm E receives the packages as installed from npm tarballs and the current Skill. It keeps the CLI for Site tasks and never injects `.reference/docs`. A separate grader executes the finished project and checks its outputs. Authenticate Codex CLI before running model jobs.

Build the packages, generate the SDK package guides and prepare a private toolchain. The runtime includes a separate published 0.2.0 Site for the compatibility task and supplies production artifacts so Reader and React jobs can run with the CLI package and executable absent.

```sh
bun run check
bun run docs:package
run_dir=$(mktemp -d)
bash tests/agent-evals/prepare.sh "$run_dir/runtime"
python3 tests/agent-evals/run.py --runtime "$run_dir/runtime" --out "$run_dir/results" \
  --tasks new-site site-ssr reader-only react-render-only skill-publication migration --arms A B C
```

Add `--arms A C D --legacy-skill /absolute/path/to/archived/docs-sdk` for a paired comparison against the previous immutable Skill. Pass `--docs` and `--skill` to use an archived snapshot or product Skill set. Arms C, D and E record observed Skill file access when it appears in a command trace. This measure omits automatic context loads that issue no file command. The default is `gpt-6.2-sol` at low reasoning effort, with 300 seconds per job and three parallel jobs. Use new output directories for repeats. Host contention and provider caching affect elapsed time and charged tokens. A model name does not freeze a hosted deployment.

## Verify the installed-only environment

After preparing the runtime, verify the offline inputs without calling Codex or grading any tasks.

```sh
python3 tests/agent-evals/run.py --runtime "$run_dir/runtime" --out "$run_dir/setup" \
  --tasks new-site editions native-tsx reader-only react-render-only --arms E --setup-only
```

Each `setup.json` records installed package versions, the Skill digest, the Site manual index digest when present, and whether a reference snapshot was supplied. Check that `referenceSnapshot` is false. The Site index can be absent on older releases such as npm 0.8.1. Site jobs probe the local CLI import and help. Reader and framework jobs check that the CLI and Site packages are absent.

For a measured comparison, run the same tasks with `--arms C E` in a fresh output directory and omit `--setup-only`. Compare completion, `observedCommands`, input tokens, cached input and elapsed seconds per task. The command count covers completed shell commands visible in the trace. An offline setup check alone provides no model performance data.

## Content-centric authoring

Run `bun run eval:authoring dx` for the scripted workflow budgets. The check publishes plain Markdown, installs and enables a packed extension offline, composes the package's document into a typed local view, recovers from an incompatible dependency, and disables the extension. It counts author files, workflow steps and imported APIs. The dependency diagnostic must point to the activation file and preserve the previous publication. It also previews and applies a page creation, then moves a page and checks its stable identity and explanation. The browser script inventory must retain the same paths, bytes and digests for each static variant.

Use the same candidate toolchain to measure real agent attempts separately.

```sh
python3 tests/agent-evals/run.py --runtime "$run_dir/runtime" --out "$run_dir/content-dx" \
  --tasks zero-config-page move-with-identity fix-canonical-link recover-extension --arms C
```

Each result records the number of files changed and site-wide configuration files. The first-build and grade rate requires the observed first build to succeed and the completed submission to pass the independent grader. The report includes the number of submissions and observed builds so missing build attempts are visible.
The recovery task starts with an intentional incompatibility. Its completion and build attempts appear separately from the first-build rate.

## What is measured

- **Completion and structure.** Every required task assertion must pass. The grader reads built routes and output, exercises a registered operation or changes upstream data and rebuilds as appropriate. It checks the requested dependency declarations, preserved source files, package version and host entry where relevant.
- **First build.** The local `docs` and `docs-site` executables record each agent-issued build and its exit code. The grader's independent build is excluded. A missing observation is recorded as null.
- **API correctness.** Each named runtime SDK import found in changed JS/TS is resolved against the consumer installation. A role-specific integration check exercises the behavior. Type-only imports, computed imports and unsupported configuration keys require additional review. A plain Markdown job can have no imported SDK symbols.
- **Hallucinations.** Review failed build and CLI events for a concrete unsupported command, option, configuration field or API assertion. Report the number of jobs with such evidence and record the diagnostic. A mislocated file, malformed shell command, deliberate type probe or ordinary build failure alone does not establish an invented API.
- **Implementation quality.** Review the actual changed files and the rendered-output checks. The grader flags new Template, Collection, Extension and Source calls on simple tasks. A raw flag calls for review in context. Added dependencies, redundant configuration, text quality and preserved application behavior can be judged from the saved diff.
- **Cost.** Each completed turn reports input, cached input and output tokens. Cached input is already included in input. Compare like tasks using both total and uncached input. Interrupted sessions without usage stay unknown.

Each case retains its exact prompt, JSONL tool trace, stderr, source changes, independent grader transcript and measured result. The environment record hashes the tarballs, local guides and Skill files. Traces contain local paths; review them before sharing outside the repository.

This suite measures downstream authoring and integration. It complements the repository's deterministic publication, clean-install and package-discovery tests. The runtime is preinstalled in each trial, so a green build cannot by itself prove a fresh dependency installation or a registry release.

## Independent checks

Reinstall the two successful onboarding deliverables in empty directories using their own manifests and the public npm registry. This intentionally checks the published Site version declared by the agent.

```sh
python3 tests/agent-evals/clean-install.py "$run_dir/results/new-site-C" "$run_dir/results/existing-host-C" --out "$run_dir/clean-install.json"
python3 tests/agent-evals/typecheck.py --runtime "$run_dir/runtime" --out "$run_dir/types.json" "$run_dir/results"
python3 tests/agent-evals/evidence.py "$run_dir/results" --output "$run_dir/evidence.json.gz"
```

The independent typecheck uses strict NodeNext against the installed public declarations and reports diagnostics per retained TypeScript implementation. Jobs without changed TypeScript have no typecheck denominator. The evidence exporter preserves completed tool actions, messages, exact usage, grading output and source edits while normalizing workstation paths and removing host/session identifiers.

## Product documentation quality

Use the same prepared runtime for the two arms below. B has version-matched guides and no Skill. C adds only `product-docs`. The current Git Skill is paired with the installed 0.2.0 release for the older-version job.

```sh
python3 tests/agent-evals/run.py --runtime "$run_dir/runtime" --out "$run_dir/product-docs" \
  --tasks product-small product-components product-cli product-repair product-old-version \
  --arms B C --jobs 2 --seconds 600
```

The small job uses the repository's real snippet checker and looks for a single Markdown page. The component job uses the installed Solid and React adapters and checks shared structure, framework selection, source-backed reference and preview markup. Review its browser interactions separately. The CLI job evaluates a handwritten first-use path and reference generated from the installed command registry. The repair jobs preserve all but the affected page and check the corrected publication against current and older tools. Read the saved Markdown diffs alongside the assertions to judge task clarity and usefulness.

## Compare time and token use

Run the same task set against B (guides only), C (candidate) and D (previous Skill set). Provide both Skill trees as directories containing one folder per Skill. Use a new output directory for each repeat and keep the runtime, model, time budget, concurrency and Skill mode fixed.

```sh
python3 tests/agent-evals/run.py --runtime "$run_dir/runtime" --out "$run_dir/repeat-1" \
  --tasks section-lookup-v1 section-lookup-v2 reader-only migration next-render-only recover-extension site-access \
  --arms B C D --legacy-skill "$previous/skills" --skill-mode auto --jobs 1
python3 tests/agent-evals/costs.py "$run_dir"/repeat-*
```

`--skill-mode auto` gives B, C and D identical prompts. `discover` (default) points C and D at the Skill directory. `explicit` asks both to open the matching file. Keep discovery results separate from forced reads. The two read-only tasks grade the exact edition, renewal instruction and anchored citation from a frozen publication without requiring an agent build.

Read `costs.json` by task. Compare passes, timeouts and observed first builds before comparing median and range. `perSuccess` divides costs for all attempts, including failures, by the success count. It stays null for incomplete measurements or zero successes. Command totals count completed shell invocations. Inspect their traces to distinguish exploratory probes from retries.

## Compare two installed Docs SDK experiences

Use E for the installed baseline and F for the installed candidate. Prepare each runtime at its own commit (see above), keep the baseline Skill from the baseline checkout, and run both from this harness. Both arms use the same consumer task fixtures and grader, get the same prompt, and discover Skills normally. Neither gets an injected docs snapshot. The publication fixtures for Reader and Framework tasks are frozen to the baseline to isolate the differences. The old-version jobs deliberately keep their installed old runtime in both arms.

```sh
python3 tests/agent-evals/run.py --runtime "$baseline_runtime" \
  --candidate-runtime "$candidate_runtime" --baseline-skill "$baseline_checkout/skills" \
  --out "$run_dir/forward" --arms E F --skill-mode auto --jobs 1 \
  --tasks section-lookup-v1 section-lookup-v2 editions reader-only react-render-only compose-extension recover-extension move-with-identity skill-publication
python3 tests/agent-evals/run.py --runtime "$baseline_runtime" \
  --candidate-runtime "$candidate_runtime" --baseline-skill "$baseline_checkout/skills" \
  --out "$run_dir/reverse" --arms E F --skill-mode auto --jobs 1 --pair-order reverse \
  --tasks section-lookup-v1 section-lookup-v2 editions reader-only react-render-only compose-extension recover-extension move-with-identity skill-publication
python3 tests/agent-evals/costs.py "$run_dir/forward" "$run_dir/reverse"
```

Supply `--setup-only` with a fresh output path to verify both installations without running models. The real run uses the same Codex model, reasoning effort, Standard service tier and time budget for each arm; run both orders for cold/warm bias. Record the package archives, Skill digests, fixture hashes and task prompts. Read paired deltas only when both arms passed; a failure or absent usage cannot count as saved tokens. The arm-level cost per success still includes costs of observed failed attempts and stays unknown when any usage is unavailable.

One-shot means an independent pass after exactly one completed turn, zero recorded failed/unfinished tools, zero exact repeated shell commands, and a successful recorded first build where required. This strict operational definition does not prove there were no exploratory calls or semantically equivalent retries. Review the saved trace for those; tool counts never include the independent grader. Recorded command/usage smoke tests are not evidence of performance in a model run.

```sh
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests/agent-evals -p 'test_journeys.py'
```

## Measure CLI evidence size separately from agent usage

After building the official Site, run:

```sh
node --import tsx scripts/bench-agent-context.ts > /tmp/docs-sdk-context-evidence.json
```

This exercises the official retrieval questions plus the same component in Solid and Next.js. It pairs full and compact CLI responses with the same result limit, asserts identical excerpts and citations, and reports rank, output bytes and process wall time. It does not estimate model tokens or end-to-end task success. Keep it separate from the installed E/F model comparison.

## Measure first-pass evidence over MCP

Build the official site, then run the frozen question corpus against the focused local profile:

```sh
python3 tests/agent-evals/retrieval-mcp.py --root apps/web --rounds 3 > retrieval.json
```

Compare on separate, immutable built roots. Keep the query corpus fixed; report unique questions
for correctness and repeated calls only for timing. Check the requested edition, answer evidence
and citation expansion, not just the returned route. Warm-process round trips and response bytes
measure local retrieval, not model tokens or end-to-end agent behavior.

Use `--cases tests/agent-evals/retrieval-composition-journeys.json` for the separate bilingual
shared Value and parameterized Include workload.

## Next.js retrieval intent regression

After building the official publication, check that requests to attach compiled docs to an existing Next.js App Router return the server integration, while requests for a fresh site still return the scaffold. This test uses the real local read-only MCP server without a model.

```sh
python3 tests/agent-evals/retrieval-mcp.py --root "$PWD/apps/web" \
  --cases tests/agent-evals/retrieval-next-intent.json --rounds 3 --require-first-pass
```

To catch missing answer text (not just a matching page title), run the fixed
retrieval journeys and the separately worded feature probes with
`--require-top-three`. Both validate that returned citations can be reopened.

```sh
python3 tests/agent-evals/retrieval-mcp.py --root "$PWD/apps/web" --require-top-three
python3 tests/agent-evals/retrieval-mcp.py --root "$PWD/apps/web" \
  --cases tests/agent-evals/retrieval-feature-evidence.json --require-top-three
```

The paraphrase fixture adds independent wording in English and Chinese for
shared Values, local Includes and pinned Reader releases. Compare it against
the same frozen publication and CLI before interpreting any ranking change.

```sh
python3 tests/agent-evals/retrieval-mcp.py --root "$PWD/apps/web" \
  --cases tests/agent-evals/retrieval-paraphrases.json --rounds 3 --require-top-three
```

The Reader intent fixture pairs normal setup questions with exact diagnostic
codes and error descriptions in both locales. It checks the answer text as well
as routing to make sure preferring guides does not bury troubleshooting.

```sh
python3 tests/agent-evals/retrieval-mcp.py --root "$PWD/apps/web" \
  --cases tests/agent-evals/retrieval-reader-intent.json --rounds 3 --require-first-pass
```

For the Skill's Chinese Tabs recipe, build the official publication and run
the exact MCP request copied from the Skill. The check compares it with a
Chinese request without a locale and confirms an explicit English choice
still wins. The bilingual authoring test compiles the recipe from the
documentation fences without a model.

```sh
python3 tests/agent-evals/check-tabs-skill.py --root "$PWD/apps/web"
node --import tsx --test tests/agent-skills-routing.test.ts tests/composition-docs.test.ts
```
