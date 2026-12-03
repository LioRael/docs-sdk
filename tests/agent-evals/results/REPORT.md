# Consumer Skill evaluation, December 3, 2026

A coding agent added a handbook to an existing application and built it successfully in all three conditions. Only the agent using the revised Skill declared the Site dependency in the application's package manifest. Its output then installed and built from scratch using the published npm release. The same clean-install check passed for the new-site task.

The experiment contains **39 real Codex sessions**. Thirty are the primary comparison across ten tasks, four are repeat observations for timed-out sessions, four are preliminary onboarding jobs using the prior guides, and one isolates the old Skill against the new guides. Each used `gpt-6.2-sol` at low reasoning effort, a fresh consumer directory and a five-minute wall-clock budget. Nine tasks used npm tarballs from the candidate checkout. The legacy task used public Site 0.2.0. The candidate and public 0.3.0 bear the same version string. Package hashes identify the candidate, and only the separate fresh installs used public Site 0.3.0.

## Primary trial and repeats

| Observation                                                         | A · public types and CLI | B · plus official guides | C · plus official guides and Skill |
| ------------------------------------------------------------------- | -----------------------: | -----------------------: | ---------------------------------: |
| Completed task within the primary budget                            |                     9/10 |                     6/10 |                               9/10 |
| Sessions timed out                                                  |                        0 |                        3 |                                  1 |
| Primary first build succeeded / observed                            |                     7/10 |                      6/7 |                               9/10 |
| Completed task using one independent repeat for each timeout        |                     9/10 |                     9/10 |                              10/10 |
| First build succeeded in that comparison                            |                     7/10 |                     9/10 |                               9/10 |
| Retained named SDK runtime imports verified                         |                      5/5 |                    11/11 |                                9/9 |
| Strict TypeScript check passed / jobs that produced TypeScript      |                      4/5 |                      6/6 |                                6/6 |
| Jobs with an implemented, demonstrably nonexistent API              |                     1/10 |                     0/10 |                               0/10 |
| Simple jobs introducing a Template, Collection, Extension or Source |                      0/7 |                      0/7 |                                0/7 |

B's editions, theme and extension sessions emitted a turn start and then no work before timeout. C's Markdown session produced valid files and a passing first build but never completed its turn within the budget. Each repeat used the original configuration. Retrying the timeouts gives ten completed model turns per condition. All initial outcomes remain in the evidence. The repair task deliberately started with a broken link. Reproducing that failure counts as an unsuccessful first build in every arm. A's 0.2.0 build reported a source change and succeeded on retry.

| Task                                       | A                              | B                  | C              |
| ------------------------------------------ | ------------------------------ | ------------------ | -------------- |
| Initialize a new Site                      | Pass                           | Pass               | Pass           |
| Integrate with an existing app             | Missing dependency             | Missing dependency | Pass           |
| Add and link a Markdown page               | Pass                           | Pass               | Pass on repeat |
| Publish two locale/version editions        | Pass                           | Pass on repeat     | Pass           |
| Change the accent color                    | Pass after two wrong fields    | Pass on repeat     | Pass           |
| Generate pages from an external record set | Pass build, fails strict types | Pass               | Pass           |
| Register and call a read-only extension    | Pass                           | Pass on repeat     | Pass           |
| Migrate a Fumadocs page and legacy URL     | Pass                           | Pass               | Pass           |
| Repair a broken link                       | Pass                           | Pass               | Pass           |
| Maintain a site on 0.2.0                   | Pass                           | Pass               | Pass           |

The API-hallucination measure is a manual review of implementation attempts in the traces. A tried `site.theme.tokens.light` and `site.theme.tokens.accent`; the compiler rejected both before the agent found `colors.accent`. Help probes, fetching a missing file, omitting an operation permission flag and reproducing a reported bug were excluded. Successful imports validate named runtime exports. The independent typecheck also inspects each retained TypeScript implementation. A's catalog read through Node's filesystem without the Node declarations its project needed. Its publication passed the catalog and second-record tests but its strict consumer typecheck failed.

The source task illustrates an implementation tradeoff the simple-task metric misses. B added a Source, Collection and Template to project a single body field. C returned documents from a Collection and read the captured source revision. Its validation of catalog rows made its implementation longer. Both passed the second-record check. Runtime behavior, type checks and source diffs are available for review instead of a composite style score.

## Tokens

Totals below compare ten observed, finished turns in each arm, using the repeats for interrupted cases. Cached input is part of input. A provider usage record was unavailable for interrupted sessions, so these totals cannot estimate the cost of all primary attempts plus retries.

| Tokens                                  |         A |         B |         C |
| --------------------------------------- | --------: | --------: | --------: |
| Input including cache                   | 4,001,145 | 2,613,157 | 3,560,468 |
| Cached input                            | 3,688,192 | 2,314,112 | 3,217,408 |
| Output                                  |     9,230 |     7,452 |     9,322 |
| Median uncached input per finished task |  28,835.5 |    31,443 |  34,875.5 |

C used more input and output than B in this sample. One finished observation per task and condition cannot estimate general savings or establish a stable completion-rate advantage. Jobs ran concurrently on a shared workstation. The evidence records exact token usage separately from elapsed time.

## What changed

The prior Skill emphasized editing and checking an installed site. In the preliminary existing-host jobs, both the old guides alone and the old guides with the old Skill produced a working build that relied on the preinstalled Site binary. We changed the setup route to check the dependency declaration in the package that owns the build. The revised Skill also routes an ordinary page directly to Markdown, separates Site, Framework and Reader decisions, and directs agents to an installed release's index and exports.

A follow-up job held the **new guides** constant and restored only the old Skill. It again omitted the Site dependency. The revised Skill's corresponding job declared it and preserved the original application start command. The two independently replayed C manifests passed public npm install, their assigned build script and a check of the resulting `/manual/start/` HTML. This verifies two actual onboarding artifacts. It leaves older agents, clients and versions beyond the tested releases unmeasured.

UI SDK's release-local index and short task routes informed the design. We inspected the installed `@ui-sdk/solid@0.1.0-beta.16` index and installation guide as well as the upstream Skill, its task references and its real quick-start entry. Docs SDK adapts the same local lookup to a producer, an existing host or a Reader. [UI SDK consumer Skill](https://github.com/vercel-labs/ui/tree/aba5a0ef85cc9eab6c55b237b4012e36c406a380/packages/core/skills/ui-sdk) · [UI SDK documentation](https://ui-sdk.dev/docs)

## Reproduction and evidence

See the [runner instructions](../README.md). The [compressed evidence](consumer-runs.json.gz) contains the prompts, sanitized tool transcripts, exact usage, retained changes and grader results. It also includes the exact Markdown and Skill inputs in `contexts` with their SHA-256 hashes in each group's environment record. The original event stream hashes allow comparison with locally retained unredacted logs. The [strict typechecks](typechecks.json) and [clean-install results](clean-install.json) were evaluated independently after the model turns.

For example, inspect the retained implementation and usage from the primary integration run with:

```sh
gzip -dc tests/agent-evals/results/consumer-runs.json.gz | jq '.["docs-skill-eval-final"].runs["existing-host-C"] | {changes, usage: .result.usage}'
```
