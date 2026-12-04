# Performance Architecture 2.0 evidence

This work starts from the Framework 2.0 merge `5b93b96c`. Core and Reader stay independent of the DOM and CSS toolchain. Site continues to own static and request-time HTML, and embedded hosts keep their native rendering and bundling boundaries. Extension and Context resolution stay inside their existing request and registry contracts. [Framework 2.0](https://chatgpt.com/space/page_881c366632b08191baec34acb870bcd2) · [Island scheduling](https://chatgpt.com/space/page_3d64a532107c81918495d91dabec0e73) · [Context persistence](https://chatgpt.com/space/page_01feec58140c8191a7a855b931a1390d) · [Theme System 2.0](https://chatgpt.com/space/page_eebd23d7a0c4819180aee90b9f462d15) · [External Extensions](https://chatgpt.com/space/page_4b4fe3ae957c81919645c8c385a609a8)

## Browser baseline on the official site

Lighthouse 13.7.0 and Chrome 157.0.8103.79 measured [Introduction](https://docs-sdk.dev/get-started/introduction/) on December 4, 2026. The published document identified build `498224548dd4`, matching the clean static build from `5b93b96c`. All 20 Lighthouse document responses returned the same ETag, Vercel cache HIT and Brotli encoding. A fresh Chrome profile started each pair. The second navigation retained browser cache. The published page used the Lighthouse desktop and mobile presets with simulated throttling. The observed trace metrics below come from the same runs before simulation.

| Device and browser cache | Samples | Score, median (range) | Simulated FCP/LCP, median | Simulated SI, median | TBT, median | CLS, median | Observed LCP, median (range) |
| ------------------------ | ------: | --------------------: | ------------------------: | -------------------: | ----------: | ----------: | ---------------------------: |
| Desktop cold             |       5 |           99 (94–100) |                    379 ms |             1,040 ms |        0 ms |           0 |         1,224 ms (823–3,362) |
| Desktop warm             |       5 |          100 (99–100) |                    372 ms |               383 ms |        0 ms |           0 |             343 ms (312–859) |
| Mobile cold              |       5 |           96 (91–100) |                    975 ms |             2,240 ms |        5 ms |        0.02 |         1,290 ms (339–4,237) |
| Mobile warm              |       5 |         100 (100–100) |                  1,070 ms |             1,286 ms |        2 ms |           0 |           604 ms (338–1,102) |

The reported one-shot score of 75 did not recur. Lighthouse's document response-time audit had medians of 153 ms on cold Desktop and 205 ms on cold Mobile. The first cold desktop trace measured two render-blocking stylesheets at 16,146 B and 773 B transferred. The dependency tree repeatedly reached five nodes from the HTML through the client, preload helper and navigation chunk to a menu, layout or context module. The range in observed LCP and mobile Speed Index limits causal conclusions from an individual run. The browser host also ran repository work during the live sample window. These are lab samples from one location and one route. Field Core Web Vitals and a candidate production rollout remain unverified.

## Cold local browser comparison

Twenty Lighthouse navigations compared the same two device presets against frozen static Introduction artifacts `498224548dd4` and `b664b75b`. Each artifact received five cold Desktop and five cold Mobile trials. The runner alternated artifact order and used a new Chrome profile for every trial. Repository tests and builds overlapped on the same host.

| Device and artifact | Score, median (range) | Simulated FCP/LCP, median | SI, median | TBT, median | CLS, median | Observed LCP, median (range) | Requests |
| ------------------- | --------------------: | ------------------------: | ---------: | ----------: | ----------: | ---------------------------: | -------: |
| Desktop baseline    |         100 (100–100) |                    245 ms |     319 ms |        0 ms |       0.000 |             187 ms (101–288) |       62 |
| Desktop candidate   |         100 (100–100) |                    247 ms |     252 ms |        0 ms |       0.000 |             200 ms (124–681) |       61 |
| Mobile baseline     |           99 (97–100) |                    906 ms |     939 ms |      145 ms |       0.000 |              174 ms (99–683) |       61 |
| Mobile candidate    |          100 (99–100) |                    903 ms |     903 ms |       34 ms |       0.016 |              116 ms (89–177) |       60 |

The candidate made one fewer request in every trial. The English Introduction transferred 153 B more in each device cohort including response headers. Simulated FCP/LCP medians stayed close and observed ranges overlapped. The candidate's median mobile layout shift increased to 0.016 and stayed below the RFC's 0.02 lab target. These measurements cover cold loopback delivery of one static page. Raw reports, traces and coverage are in `/tmp/docs-sdk-perf-2/final-local-lighthouse`.

## Site stylesheet requests and deterministic budgets

A clean static `5b93b96c` build and candidate publication `4815dd63` were served on loopback with gzip and immutable caching for emitted assets. Fresh Desktop browser contexts produced one request capture per route and publication. CSS coverage on Introduction used zero ranges from the baseline Twoslash stylesheet. Appearance used three ranges from that stylesheet in both builds.

| Route                                        | Baseline                                  | Candidate `4815dd63`                   |
| -------------------------------------------- | ----------------------------------------- | -------------------------------------- |
| English Introduction blocking CSS            | 2 files, 14,763 B gzip                    | 1 file, 14,318 B gzip                  |
| Simplified Chinese Introduction blocking CSS | 2 files, 14,763 B gzip                    | 1 file, 14,318 B gzip                  |
| Appearance blocking CSS                      | 2 files, includes 613 B gzip Twoslash CSS | 2 files, retains the same Twoslash CSS |
| English Introduction HTML                    | 4,672 B gzip                              | 4,654 B gzip                           |
| Simplified Chinese Introduction HTML         | 5,245 B gzip                              | 5,228 B gzip                           |
| Introduction head-declared JS                | 8,897 B gzip                              | 9,072 B gzip                           |

Final publication `b664b75b` still loads one blocking stylesheet on Introduction and passes both checks. Its compressed stylesheet is 14,939 B, including the final font declarations, and its head-declared script is 9,107 B. An English browser diagnostic that ran through network idle measured 55 script requests on each build, at 165,445 B gzip baseline and 165,664 B gzip candidate. In that window, startup JavaScript increased by 219 B and the request count held steady.

The CI check budgets each Introduction at 8 KiB gzip HTML, 24 KiB gzip blocking CSS and 16 KiB gzip scripts/module preloads declared directly in the head. These static totals exclude later JS imports and other requests discovered during execution. The gate rejects island hints and Twoslash CSS on both Introduction routes, and requires Twoslash CSS with the annotated Appearance article. The optional paired check allows the greater of 5% and 256 bytes of growth per metric by default. A zero-growth comparison rejected the 175 B bootstrap increase as expected.

## Final font requests

Fresh Desktop Chromium contexts reached network idle on both languages with both publications. The English introduction loaded two Latin WOFF2 files in either publication, transferring 72,860 B. The Chinese introduction loaded four font files and transferred 189,464 B in the baseline. The final publication loaded the same two Latin files as English, transferring 72,860 B, a reduction of 116,604 B (61.5%). These are measured response body bytes on the loopback static server. The candidate also preserves a font fallback for glyphs outside the selected font's range.

## Reproduce

Freeze the published static outputs before measurement, using the resolved revision directories when Site's `dist/site` is a symlink. Use the same browser binary for all conditions. The local comparison runner alternates baseline and candidate order per repeat and keeps each cold/warm pair in its own browser profile. A separate browser diagnostic captures HAR, resource timings, response headers and CSS/JS coverage.

```sh
npm install --prefix /tmp/docs-sdk-lighthouse --no-save lighthouse@13.7.0
export CHROME_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
node scripts/bench-page-load.mjs \
  --lighthouse-root /tmp/docs-sdk-lighthouse/node_modules/lighthouse \
  --url https://docs-sdk.dev --output /tmp/docs-sdk-perf-2/live-lighthouse
node scripts/bench-page-load.mjs \
  --lighthouse-root /tmp/docs-sdk-lighthouse/node_modules/lighthouse \
  --directory /tmp/docs-sdk-perf-2/baseline-site \
  --compare-directory /tmp/docs-sdk-perf-2/candidate-site \
  --output /tmp/docs-sdk-perf-2/final-local-lighthouse --cache cold
node scripts/check-site-startup.mjs /tmp/docs-sdk-perf-2/candidate-site \
  --baseline /tmp/docs-sdk-perf-2/baseline-site
```

The raw Lighthouse reports, traces and DevTools logs are in `/tmp/docs-sdk-perf-2/live-lighthouse`. The Introduction and Appearance HAR, timings and coverage are in `/tmp/docs-sdk-perf-2/intro-har` and `/tmp/docs-sdk-perf-2/twoslash-har`. The final English and Chinese Introduction HAR, timing and coverage files are in `/tmp/docs-sdk-perf-2/final-intro-har` and `/tmp/docs-sdk-perf-2/final-zh-intro-har`. Live request evidence comes from the Lighthouse DevTools logs. The separate live HAR/coverage capture did not finish because the browser target closed. These directories capture the local run and are outside the repository. See the [Performance Architecture 2.0 RFC](https://chatgpt.com/space/page_71a0cf105b088191894b0719f61e9dab) for the wider fixture and acceptance scope.

## Compiler, Reader and publication

Seven alternating trials over the same 3,001-file fixture used Node 26.10.0 on an Apple M2 Pro. Both implementations produced the same snapshot revision and read it back after staging. The host ran other project processes, so the ranges matter.

| Operation                       | Baseline median (range) | Candidate median (range) |
| ------------------------------- | ----------------------: | -----------------------: |
| Capture and hash                |   823 ms (460–1,200 ms) |      371 ms (189–816 ms) |
| Materialize the captured inputs | 1,301 ms (899–1,550 ms) |    524 ms (431–1,138 ms) |

Run `node scripts/bench-snapshot.mjs <baseline-worktree> <candidate-worktree>` after building both package trees. The runner alternates order, verifies snapshot identities, and reports each trial and its range. Captures and staged writes keep at most 16 files in progress. Publication still validates the captured revision under its existing lock before activation.

Opt in to timings with `docs build --profile --json`. This uses the normal operation receipt and reports capture, cache opening, project load, compilation, publication and cache commit. In one loaded run over 572 official pages the candidate spent 0.76 s capturing, 3.54 s opening caches, 40.15 s loading the project, 48.13 s compiling and 140.68 s publishing. The Playground's 106-page run took 10.05 s to publish. These are observations with concurrent work on the machine and do not establish an end-to-end speedup.

An independent repeat over 11 alternating fresh-process pairs measured cache opening at 341 ms (241–1,036 ms) before bounded compiler fingerprint reads and 245 ms (134–862 ms) after. Every process read the same entry seeded by the baseline. Peak RSS medians were 70,832 KiB and 70,656 KiB. The installed-compiler invalidation test also passed. Run `node scripts/bench-cache-open.mjs <baseline-worktree> <candidate-worktree>` after building the packages.

Six alternating runs edited one page in a Site corpus with 1,000 generated pages. The baseline median was 1,923 ms (1,746–2,623 ms). The candidate median was 1,897 ms (1,785–4,086 ms), with a median paired ratio of 0.983×. Both implementations reused 1,006 assemblies, rebuilt one page, reused the Web bundle, and reproduced their own clean inventories. The existing 1.25× guard passed. The ranges overlap, and this experiment measures an incremental build through publication. Browser HMR delivery requires its own measurement. Run `DOCS_BENCH_MAX_SLOWDOWN=1.25 node scripts/bench-site-pair.mjs BASELINE CANDIDATE BASELINE 6 edit`. Raw results are in `/tmp/docs-sdk-perf-2/site-pair-1000.log`.

A baseline 1,000-page CPU profile sampled Reader search and canonical serialization among the larger SDK costs. The bounded-ranking experiment changed ties for duplicate sections. A second scoring-loop experiment preserved result bytes and failed to improve the paired timings. Both experiments were removed. CLI and Reader fresh-process startup measurements overlapped between revisions. Their medians were about 42 versus 40 ms for CLI help and 7.9 versus 7.7 ms for the Reader import. Raw samples and CPU profiles are in `/tmp/docs-sdk-performance-evidence`.

## Delivery and verification scope

The existing Web island scheduler reserves capacity for intent and waits through the initial load and paint opportunity before draining speculation. A browser regression delayed an initial image and observed speculative requests on the baseline. The candidate held those requests while still admitting the reader's deliberate interaction. Late LCP candidates can still occur after that gate. Server hints and explicitly eager work keep their existing semantics.

Site emits theme CSS against its Vite browser baseline. A standalone stylesheet equivalent to the shipped Twoslash rules can follow the annotated document. Mixed theme or extension styles and unknown dynamic SSR imports remain conservative. Native route styles follow their own graph, and soft navigation loads incoming styles before swapping the article. The Inspector shows which styles, bootstrap and native entry the rendered page selected.

The Site server negotiates Brotli and gzip for public text assets, validates public inventory ETags and streams media ranges. Protected delivery remains private and bypasses compression and public validators. The official Vercel config scopes immutable caching to generated files under the asset route. The deployed baseline responded with Brotli and revalidation headers on both Introduction and its hashed CSS and JS. Candidate production headers require a production rollout.

Independent packed browser qualification passed for Solid, React and Next. Initial script sizes were 11,833, 21,178 and 301,994 B gzip respectively under the existing per-host budgets. These are candidate measurements. The Next fixture includes its application framework runtime. The packed fixtures verify real rendered components, an external extension, Context and navigation, search and access. Five focused Next production tests covered public hints, adjacent navigation intent, actual Vue hydration, Context and authorization.

Local verification passed 21 official and 61 Site/Playground Chromium cases and 20 focused Node cases. Documentation contracts checked 2,304 conditions with zero errors or warnings. The static audit covered all 572 routes and the retrieval evaluation returned all 25 expected citations. Package compilation, formatting, guide generation and CLI documentation packaging also passed.

The current gates cover ordinary Site startup bytes, feature CSS reachability, selected framework islands, static and request-time reading, installed native hosts, extensions and access behavior. The complete semantic style inventory for custom UI components, shared scheduling for all browser resources, and the repeated build, HMR, Memory and interaction matrix across all fixtures remain open. Precise SSR and ISR latency comparisons, production rollout of this branch, and field p75 LCP, INP and CLS are also open.
