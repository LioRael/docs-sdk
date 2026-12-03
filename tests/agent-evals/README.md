# Consumer Skill evaluation

Run real downstream jobs with the same model, SDK, time limit and fixture in three conditions. A receives installed public declarations and CLI help. B also receives the official Markdown guides for the installed version. C receives those guides and the discoverable project Skill. The coding agent has shell access and uses its usual file tools. A separate grader builds and reads the resulting publication. Authentication and model access for Codex CLI are required.

From the repository root, build the packages, generate the local manual and prepare a private temporary toolchain. The preparation script installs the candidate npm tarballs and a separate published 0.2.0 Site. The latter exercises a release that predates some current APIs. The scratch projects never need to fetch dependencies during an agent turn.

```sh
bun run check
bun run docs:package
run_dir=$(mktemp -d)
bash tests/agent-evals/prepare.sh "$run_dir/runtime"
python3 tests/agent-evals/run.py --runtime "$run_dir/runtime" --out "$run_dir/results"
```

Select a smaller experiment with `--tasks new-site existing-host --arms A B C`. Pass `--docs` and `--skill` to test an immutable content snapshot. The default model is `gpt-6.2-sol` at low reasoning effort, with 300 seconds per agent and three parallel cases. Repeat with new output paths to measure variance. Host contention and provider caching affect elapsed time and charged tokens. A matching model name does not freeze a hosted model deployment.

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

The [December 3 comparison](results/REPORT.md) includes the primary results, repeats, a Skill tuning comparison and the measured token costs.
