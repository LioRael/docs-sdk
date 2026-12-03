# Island preloading benchmark

This lab benchmark compares the production build before island resource scheduling (`b0c8abca`) with the implementation branch. It uses the pinned Bun and Playwright versions with Node 26.10.0 on an arm64 Mac (Mac14,9). Chromium reported 159.0.8154.6.

## Fixtures and measurement

- Solid Site builds the same four live counter modules under SSG and request-time SSR. The fixture uses Solid, React, Vue, and Svelte. It declares eager download for Solid, near-viewport download for Vue, and automatic intent scheduling for React and Svelte. All four counters activate on interaction. A second page renders 48 counter instances across those four modules. A plain Markdown page measures first paint and the next-page link without an island in the current document.
- The React SSR consumer compiles a Docs SDK Web publication and renders it with the production React starter. Its fixture serves publication assets and passes their base URL to `DocsPage`. It uses the same Build Profile source and CSS as Next.
- The Next App Router sample is built by Next and runs through its production server. Its profile document is statically generated and revalidates after 60 seconds. The plain profile uses eager warming in the candidate. The Accent Context selection supplies a separate module and stylesheet using intent warming.
- Each repetition starts with a fresh Chromium context and follows with a second load in the same context. Cache policy follows the host. A warm Next request can still revalidate a resource asset. Fast uses 20 ms latency and 5 MB/s. Slow uses 140 ms latency, 220 kB/s and 4× CPU throttling. Save-Data uses the slow profile, sends `Save-Data: on`, and simulates the browser preference in the Network Information API.
- The interaction test hovers for 450 ms before a real click. It rejects a live preview before activation, then observes the DOM mutation that completes activation. This models deliberate intent. Immediate taps and keyboard navigation can offer less lead time.
- The tracer records `Network` events through CDP and resource, paint, layout-shift and event timings from Chromium. Initial transfer counts include wire headers and use the actual request encoding. A request counts as initial if it starts before the first activation or before the reading checkpoint for a reading-only case. The Event Timing measure is the longest observed interaction in the sampled journey and has a 16 ms reporting threshold. The CLS observer uses the session-window definition. Quantiles use the nearest rank. The sample maximum is the p95 in each small group.
- Speculative bytes include explicit island hints, identified by their marker or by the published resource asset URL. A reading-only round provides an upper bound on unnecessary island transfer for that visit. The trace retains individual requests, timings, and cache results to distinguish parallel loading and reuse. It cannot identify every module evaluation or distinguish usage of every transitively downloaded byte.

## Reproduce

Build each revision with its lockfile and the repository's standard package build. Use the scripts from the implementation checkout for both revisions.

```sh
git worktree add --detach /tmp/docs-island-baseline b0c8abca
baseline=/tmp/docs-island-baseline
candidate="$PWD"
for checkout in "$baseline" "$candidate"; do
  (cd "$checkout" && bun install --frozen-lockfile && bun run build:packages)
  node scripts/prepare-island-benchmark.mjs "$checkout" ssg
  node scripts/prepare-island-benchmark.mjs "$checkout" ssr
  (cd "$checkout/examples/next" && NEXT_TELEMETRY_DISABLED=1 bun run build)
done
```

For the non-static targets, run the following commands once per checkout in separate terminals. Use distinct ports for the baseline and candidate.

```sh
node "$checkout/packages/cli/dist/cli.js" start --host 127.0.0.1 --port "$solid_port" --root "$checkout/.docs-sdk/island-benchmark-ssr"
node scripts/prepare-react-island-benchmark.mjs "$checkout" "$react_port"
(cd "$checkout/examples/next" && bun run start --hostname 127.0.0.1 --port "$next_port")
```

The benchmark accepts a JSON array of targets. Copy each Solid target from `.docs-sdk/island-benchmark-{ssg,ssr}/benchmark-target.json` in its checkout. Give it a label identifying the revision and add `origin` for SSR. Add native hosts with a production origin and their profile scenarios. A Next target looks like this. For React use the same scenarios with a trailing slash on the pathname.

```json
{
  "label": "candidate-next-isr",
  "origin": "http://127.0.0.1:43184",
  "scenarios": [
    {
      "name": "profile",
      "path": "/guide/profiles",
      "heading": "Build profiles",
      "actions": [{ "trigger": "Run example", "mounted": "Plain profile" }]
    },
    {
      "name": "context",
      "path": "/guide/profiles",
      "heading": "Build profiles",
      "actions": [{ "tab": "Accent", "trigger": "Run example", "mounted": "Accent profile" }]
    },
    {
      "name": "profile-read-only",
      "path": "/guide/profiles",
      "heading": "Build profiles"
    }
  ]
}
```

```sh
bunx playwright install chromium
node scripts/bench-island-resources.mjs /tmp/island-targets.json 5 > /tmp/island-trace.jsonl
node scripts/summarize-island-benchmark.mjs /tmp/island-trace.jsonl > /tmp/island-summary.jsonl
```

Set `ISLAND_BENCH_NETWORKS=slow` to run one network or pass a comma-separated set. Use the same host, fixture, and network when comparing revisions. Run timing comparisons on a quiet machine.

## Native host results

Slow-network activation is measured from click to mount. Values are p50 / p95 in milliseconds.

| Production host and selected preview     | Cache |  Baseline | Candidate | Baseline / candidate samples |
| ---------------------------------------- | ----- | --------: | --------: | ---------------------------: |
| React SSR, Plain                         | Cold  | 177 / 187 |   25 / 38 |                        4 / 4 |
| React SSR, Plain                         | Warm  |   14 / 14 |   10 / 12 |                        3 / 4 |
| Next ISR, Plain                          | Cold  | 176 / 338 |   24 / 26 |                        5 / 5 |
| Next ISR, Plain                          | Warm  | 161 / 170 |    9 / 20 |                        5 / 5 |
| Next ISR, Accent after selecting Context | Cold  | 178 / 184 |   22 / 27 |                        5 / 5 |

| Slow cold page                           | Initial JS transfer | Initial CSS transfer |      FCP p50 |      LCP p50 |         CLS p50 |
| ---------------------------------------- | ------------------: | -------------------: | -----------: | -----------: | --------------: |
| React SSR, Plain                         | 222,904 → 227,855 B |      9,481 → 9,481 B | 552 → 536 ms | 552 → 536 ms | 0.0043 → 0.0043 |
| React SSR, static reading follow-up      | 222,904 → 229,121 B |      9,481 → 9,481 B | 556 → 536 ms | 556 → 536 ms |           0 → 0 |
| Next ISR, Plain                          | 267,753 → 270,655 B |      9,829 → 9,829 B | 528 → 552 ms | 556 → 552 ms | 0.0043 → 0.0043 |
| Next ISR, Accent after selecting Context | 267,753 → 271,409 B |     9,829 → 10,430 B | 536 → 536 ms | 556 → 536 ms | 0.0043 → 0.0043 |

On a React SSR reading-only visit to the interactive profile page, speculative transfer was **660 B**. A three-pair follow-up on the static page after the lazy island hook change recorded no preview module or lazy island runtime request. The shared React client graph transferred 6,217 more bytes than baseline. The slow cold navigation from that static guide to the profile guide measured 463 → 498 ms p50 and 844 → 652 ms p95. This modified fixture also uses the newer fixed-Context profile destination. Event Timing p50 was 16 ms on both cold Plain trials for both hosts. Next Context-switch journeys measured 112 → 128 ms p50 across the tab and activation interactions.

After separating head-plan selection from browser scheduling in `622075ab`, a fresh three-pair React static trace transferred 229,123 B of JS versus 222,904 B at baseline, with CSS still at 9,481 B. There were no preview asset or lazy Island entry requests. The shared client graph still loaded 4,547 B containing the browser scheduler. The timing samples in this follow-up coincided with concurrent builds and varied substantially, so the comparison here uses the stable transfer counts.

After making playground scheduling conditional in `a73b7039`, a fresh cold React static trace under the fast network profile transferred 229,228 B of JS and 9,481 B of CSS. The 4,547 B shared scheduler chunk was still requested. The browser made no preview asset or lazy Island entry request. Relative to the repeatedly measured baseline, this is 6,324 B more initial JS on this React starter. The slow rerun timed out during baseline warm navigation, so no additional React timing comparison is reported here.

In a representative cold Next Context run, the Accent JS and CSS started at 3,524 and 3,526 ms after navigation and finished by 3,940 ms. Activation was clicked at 4,330 ms and mounted 27 ms later. The trace recorded one request per output. Its stylesheet image started at 4,340 ms when the style became active. The page had first loaded the 270 B encoded JS body for the default Plain variant, so that transfer went unused when the tester changed Context before activation. The native production captures used the same package implementation exercised by the profile benchmark, with the then-current fixture. Later integration changes to rendering and head hint emission are covered independently by browser regression tests.

These are lab observations. Concurrent workspace builds affected wall-clock paint readings. Next cold Plain LCP p95 was 3,152 → 3,332 ms while p50 was nearly unchanged. One benchmark process timed out while waiting for the baseline React page load, which reduced the React sample count.

A final targeted static React SSR recapture after moving adapter exports out of the scheduler module (`28727b04`) transferred **225,706 B** of initial JS. That was **2,802 B** above the baseline and 3,522 B below the preceding candidate. The CSS remained **9,481 B**. The cold Chromium trace recorded no scheduler chunk, Island entry, preview asset or foreign framework runtime. The production output still contains the scheduler in a dynamic chunk for interactive pages. This recapture establishes transfer and request behavior only.

## Solid Site results

The final SSG fixture publications were `f6a90e3a` and `6bff8512` (three cold/warm pairs per revision). On the slow network, all four framework fixtures became responsive earlier after intent in the cold runs. Warm runs transferred no script or stylesheet bytes in this cache configuration.

| Island |    Slow cold p50 / p95 |  Slow warm p50 / p95 |
| ------ | ---------------------: | -------------------: |
| Solid  | 166 / 172 → 11 / 12 ms | 16 / 18 → 13 / 13 ms |
| React  | 544 / 547 → 71 / 79 ms | 20 / 24 → 17 / 21 ms |
| Vue    | 295 / 305 → 35 / 39 ms | 19 / 19 → 18 / 18 ms |
| Svelte | 251 / 253 → 30 / 34 ms | 17 / 17 → 13 / 18 ms |

| Slow cold page          | Initial JS transfer | Initial CSS transfer |      FCP p50 |      LCP p50 |         CLS p50 |
| ----------------------- | ------------------: | -------------------: | -----------: | -----------: | --------------: |
| Static guide            | 107,936 → 108,346 B |    12,230 → 12,230 B | 536 → 532 ms | 536 → 532 ms |   <0.00001 both |
| Four activated counters | 113,595 → 147,278 B |    12,230 → 12,230 B | 548 → 552 ms | 548 → 552 ms | 0.0241 → 0.0241 |

The static guide transferred no island-specific module before navigation intent. A cold next-page transition sampled after hover measured 291 → 274 ms p50 and 303 → 277 ms p95. The candidate requested the 394 B Solid counter during hover and finished that request at 2,804 ms. The next-page click occurred at 2,906 ms. The static page loaded its existing Solid shell with no React, Vue, or Svelte runtime.

A single cold slow run on the 48-instance page measured 168 → 15 ms for Solid, 537 → 75 ms for React, 293 → 34 ms for Vue, and 247 → 29 ms for Svelte, interacting with the first counter of each kind. CLS was 0.0338 on both sides. The trace showed one copy of each activated framework chunk rather than a copy per instance. The Solid example reused Site's existing Solid runtime. In a separate reading-only run on the four-counter page, the candidate transferred 394 B of island hints by the cold checkpoint. The warm follow-up transferred 25,939 B of Vue resources when its near-viewport trigger fired. The cold checkpoint can precede optional tasks finishing, so the two readings are individual visits and carry no aggregate waste estimate.

| Cold smoke case, one run per revision |        Solid |            React |          Vue |       Svelte | Candidate island hint transfer |
| ------------------------------------- | -----------: | ---------------: | -----------: | -----------: | -----------------------------: |
| SSG, fast                             |   26 → 14 ms |       55 → 28 ms |   37 → 16 ms |   34 → 17 ms |                       26,333 B |
| SSR, fast                             |   28 → 11 ms |       90 → 27 ms |   44 → 19 ms |   38 → 17 ms |                       64,656 B |
| SSG, Save-Data                        |  161 → 12 ms |     544 → 551 ms | 302 → 300 ms | 255 → 246 ms |                          394 B |
| SSR, Save-Data                        | 163 → 155 ms | 1,228 → 1,217 ms | 479 → 477 ms | 345 → 338 ms |                            0 B |

Site SSR returned `Vary: Save-Data` and omitted parser island hints with that request header. The SSG browser still read its fixed HTML hint for the explicitly eager Solid counter. All tested client-triggered hints were suppressed with Save-Data. Evidence from these one-run cases establishes request behavior and illustrates activation costs. It cannot estimate timing tails. Two earlier broad SSG runs timed out waiting for the trigger on a warm reload. The final focused SSG runs completed all three cold/warm pairs, the 48-instance pair, and the static navigation pairs.
