# Example Runtime owner and consumer acceptance

Example Runtime owns execution, patching, verification and restoration. Docs SDK accepts the three pinned inputs from an already-running session, publishes their facts and renders a consumer-selected preview. The benchmark used Example Runtime `a0150ced` on its original `d8fadce` engine. The final session-to-Site and installed MCP checks used independent owner branch `audit/session-adapter-receipts` at `c9a2ca27e87530f2ea14176c8dbdd68f033105f3` and Docs SDK based on `a307725e`. Both repositories were checked locally on 2026-12-03. [Original product vision](https://chatgpt.com/space/page_4629979924348191892e98047374c70c)

The producer changes, installed MCP tests and hosted sandbox probe are in [Example Runtime PR #1](https://github.com/LioRael/example-sdk/pull/1).

## MVP contracts

| Original section | Evidence and limits |
| --- | --- |
| §§1–3 and §15, portable identity and model | The owner's `packages/core/src/model.ts` validates, serializes and hashes a snippet or multi-file definition. `tests/runtime.test.ts` checks reordering files preserves identity and a file edit changes the revision. Imports in Core are independent of UI packages. The MVP has pinned framework presets, network-off, an optional viewport/timeout and repository/commit provenance. |
| §§4–5 and §15, adapter discovery and lifecycle | `runtime.capabilities()` and `resolve()` expose two adapters. `browser-native` handles dependency-free HTML and `browser-vite` uses two distinct compiler presets for Solid and React. The SDK deliberately uses one Vite adapter ID for both. The owner's tests exercise unsupported inputs, explicit trust, concurrency, timeout, cancellation, teardown and temporary directory cleanup. |
| §§6–7, §13 steps 1–7 and §15, editing and verification | `bun run demo` created a failing Solid revision, collected build diagnostics, created a failing React revision, collected browser diagnostics, repaired both, then wrote a passing report and PNG for each. `tests/agent.test.ts` runs the real JSONL CLI and checks revision conflicts, patch/run/observe/verify/snapshot/stop. `tests/runtime.test.ts` rejects partial reports, distinguishes unverified previews, captures accessibility failures and compares regenerated preview bytes. The final owner run passed 15/15 with 120 assertions. |
| §§8–9 and §15, declared isolation, reproducibility and evidence | The supported execution domain is trusted client code. Native snippet tests check blocked outbound requests and inaccessible cookies/storage. Vite restores pinned dependencies and compiles in a disposable directory. Every measured session revalidated the complete snapshot with `restoreExample`. Preview bytes can reproduce while verification report times and their manifest digest vary by session. The product does not offer arbitrary package installation, terminal/ports, a compute service, a cross-session build cache or per-process CPU/memory enforcement. |
| §10, §13 step 8 and §15, actual Docs SDK integration | `scripts/check-live-example-runtime.mjs` opened real Solid and React sessions through the independent packages, passed each to `captureExampleRuntimeEvidence`, restored its snapshot, then stopped the producer sessions. A fresh Docs project consumed the captured files via the public provider. `docs build` and `docs entity` verified each revision, manifest pin and check. Chromium clicked both counters inside separate-origin sandboxed frames on the built Site, using exclusively restored preview bytes. The Markdown publication retained a fallback for each frame. [Live session receipts](receipts/example-runtime-live.json) |
| §§10–12 and §14, product and roadmap boundaries | Technical research is recorded in the owner's `docs/engine-research.md` and measured substrate trials in `docs/spike.md`. Phase 0 has a live remote Node batch measurement on the official Judge0 CE sandbox. See the hosted comparison below. Phase 1 and Phase 2 cover trusted local projects and the agent lifecycle. The owner exposes TypeScript, JSONL and the independent `@example-runtime/agent` stdio MCP host. Its skill is available inside the installed tarball and via a versioned MCP resource. A broader editor UI remains an optional integration. Phase 3 explicitly introduces optional remote execution. Phase 4 introduces ecosystem integrations such as Storybook, IDEs, registry and further frameworks. The two-framework Docs consumer is a delivered slice of Phase 4. Commercial pricing, hosted quotas and remote framework preview sessions remain unmeasured. |

## Versioned MCP host and skill

`bun run test:agent-pack` packs Core, Browser/Vite and Agent, installs all three tarballs into a temporary standalone consumer with lifecycle scripts disabled, and runs the official MCP client against the installed Node binary. The two protocol tests passed with 24 assertions. Default mode exposes four read tools. Edit-only and trusted-execution-only configurations expose their own tools. Snapshot writes require an explicit directory plus execution permission. The combined configuration performed a guarded patch, rejected its stale revision, ran a live snippet, checked it, wrote and independently restored its complete snapshot, and stopped the session. A repeat snapshot preserved the earlier bytes. A separate test closed stdin while a verified browser was still open and observed normal host exit. `resources/read` returned the skill advertised at `example-runtime://skills/0.2.0/example-runtime`. These results cover locally installed tarballs and do not claim a registry release.

## Startup and verification by adapter

Five rounds ran the three examples serially in a single parent process using Bun 1.4.4, Apple M2 Pro, arm64 Darwin 27.2.0, Chrome 157.0.8103.79 and Playwright 1.65.1. Each sample opened a fresh browser/session. Toolchain packages were already installed. Ready time starts before `resolve` and ends at the ready observation. Verification includes browser reload, smoke assertions, accessibility checks and screenshot capture. Snapshot creation and restoration follow verification. Snapshot timings are rounded to the nearest millisecond. [Per-run measurements and toolchains](receipts/example-runtime-benchmark.json)

| Fixture | Ready median (range), ms | Verify median (range), ms | Preview bytes |
| --- | ---: | ---: | ---: |
| Native HTML | 1,707 (882–8,747) | 434 (346–1,104) | 88 |
| Vite, Solid 2.0.4 | 1,915 (1,353–7,751) | 559 (401–1,556) | 28,900 |
| Vite, React 19.3.1 | 2,235 (1,142–2,808) | 417 (356–754) | 218,927 |

All 15 reports passed. The first native and Solid launches were substantially slower than subsequent samples. The sample sizes and local load support a reproducible baseline, not an adapter ranking or performance guarantee.

## Reproduction

From the Example Runtime checkout at `c9a2ca27` (or `a0150ced` for the original performance receipt), run the following with Chrome available. Set `EXAMPLE_RUNTIME_BROWSER=bundled` to select the installed Playwright Chromium instead.

```sh
bun install --frozen-lockfile --ignore-scripts
bun run build && bun run check && bun test
bun run test:agent-pack
bun run demo
bun run bench:adapters 5
```

From the Docs SDK checkout, run `bun run check` and `bun scripts/check-live-example-runtime.mjs /path/to/example-sdk`. The script needs the built producer checkout, local browser and loopback sockets. It creates and removes an isolated Docs project and does not acquire paid cloud resources. Physical-device acceptance was excluded by request.


## Phase 0 hosted comparison

Independent Example Runtime commit `6664c9a54d041a154265c113da9cae08d6473ca2` on `audit/session-adapter-receipts` adds an opt-in reproducible probe and its raw receipt. From that checkout run `node spike/hosted-node.mjs`. The public Judge0 CE sandbox executed a fixed Node program against fresh random stdin and returned matching SHA-256 stdout, a verified stderr marker and exit code 0. Submission to response took 2,742 ms, including polling. No account or payment was used. Provider time and memory, exact language, challenge and output are in the owner's `docs/receipts/judge0-ce-node.json`. [Official Judge0 API](https://ce.judge0.com/docs)

The hosted trial measures remote batch execution. The adapter receipts above measure local interactive previews. The Judge0 CE batch API exposes no forwarded ports, browser HMR, persistent session, native screenshots or active-job cancellation. The live demo also prohibits enabling network access or deleting submissions. Framework builds from preloaded files and screenshots produced by an additional renderer remain untested. Phase 3 introduces the optional remote execution adapter and Phase 4 adds broader integrations. Section 13 and the acceptance criteria explicitly bring the two-framework Docs embed into the current deliverable. The live Site receipt above exercises that integration.

Independent owner commit `fbffa6c1de29d3a3ea88b4e54688943cbd552c80` records public Chromium 159 trials in `docs/receipts/official-browser-demos.json` and the exact framework rerun in `docs/receipts/webcontainer-pinned.json`. Sandpack displayed the static starter in its preview. The editor accepted changes for Static, React and Solid, but the edited static heading never appeared, React reported a missing Babel global and Solid timed out loading its bundler. The WebContainers official tutorial reached its headless frame. Neither the tutorial nor the pinned Solid 2 and React guests produced a verified application preview. Reproduce from the owner checkout with `node spike/official-browser-demos.mjs` and the pinned WebContainers commands in `docs/spike.md`. [Official Sandpack playground](https://sandpack.codesandbox.io/docs/quickstart) · [Official WebContainers tutorial](https://webcontainers.io/tutorial/1-build-your-first-webcontainer-app)
