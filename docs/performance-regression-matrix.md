# Performance regression matrix

The [Architecture 2.0 evidence](./performance-architecture-2.md) records the official Introduction baseline, paired browser trials, compression, compiler and Reader observations. This matrix covers additional Site routes, the attributed Playground search corpus, and independent framework fixtures.

## Published resource budgets

The docs CI job runs the matrix against the same official and Playground publications it tests. It uploads the per-resource JSON report as `docs-sdk-site-resource-budgets`. The job checks an offline, versioned [resource reference](../tests/fixtures/site-resource-budgets.json) in addition to the absolute caps. Its allowance is the larger of 5% and 256 bytes per metric. The existing official build contributes a profiled JSON receipt from the same build action. Its phase times are diagnostic. The reference contains only fixture metrics so an intentional baseline update is reviewable. Browser performance clocks are recorded separately.

| Publication and fixture                              | HTML gzip | Blocking CSS gzip | Head JS gzip | Island closure raw | Search metadata gzip |
| ---------------------------------------------------- | --------: | ----------------: | -----------: | -----------------: | -------------------: |
| Official English Introduction                        |   4,653 B |          15,077 B |      9,204 B |                  0 |             29,837 B |
| Official Chinese Introduction                        |   5,228 B |          15,077 B |      9,204 B |                  0 |             33,847 B |
| Official Appearance, with Twoslash                   |  15,270 B |          15,690 B |      9,204 B |                  0 |                      |
| Official Syntax, with multi-framework examples       |   9,029 B |          15,077 B |      9,204 B |                  0 |                      |
| Official Rendering, with a native preview            |   9,901 B |          15,690 B |      9,204 B |           49,546 B |                      |
| Playground Getting started, with search              |   4,346 B |          15,077 B |     11,922 B |                  0 |              6,801 B |
| Playground Authoring, with a Mermaid diagram         |   5,163 B |          15,077 B |     11,922 B |                  0 |                      |
| Playground Deploy, a static reading route            |   3,581 B |          15,077 B |     11,922 B |                  0 |                      |
| Playground Disclosure, an English v1 Context edition |   5,348 B |          15,077 B |     11,922 B |           68,247 B |                      |

The checked-in reference uses official publication `a41a3e1d` and Playground publication `3399c024`. Each route had zero declared speculative head bytes and zero font preloads. Search metadata covers the locale manifest and dictionary. Query-dependent posting shards are measured by the search interaction benchmark. Frontend scripts discovered after the document head are covered by browser diagnostics. The plan check verifies that selected resources exist and that recorded byte sizes agree with the files. The diagram check requires readable source and a deferred runtime URL. Appearance requires the annotated markup and stylesheet. Island fixtures can retain feature styles for their runtime renderers. Plain routes omit standalone Twoslash styles.

The context-driven Site update records three new HTML reference values. The English and Simplified Chinese introduction pages include the framework selector and its reading context. The Playground disclosure fixture publishes the initial example markup. Their measured gzip sizes are 5,116 B, 5,720 B, and 5,724 B respectively, below the existing 8 KiB caps. The JavaScript and stylesheet references and the allowance formula retain the original values.

All nine absolute and versioned relative gates passed. The optional paired check on the earlier publications `82abbd38` and `dbaa1306` against Framework 2.0 flagged 789 B gzip of blocking-CSS growth on Appearance and the four Playground routes. Each includes the expanded font declarations. That growth exceeded the default 5% allowance on those fixtures, while English and Chinese Introduction stayed within it after the unused Twoslash stylesheet was removed. The [paired font HAR](./performance-architecture-2.md#final-font-requests) measured 116,604 B less font transfer on Chinese Introduction. The historical byte increase stays visible in the paired report.

```sh
node scripts/check-site-startup.mjs \
  --playground .docs-sdk/playground-tests/dist/site \
  --reference tests/fixtures/site-resource-budgets.json
node scripts/check-site-startup.mjs --playground .docs-sdk/playground-tests/dist/site \
  --emit-reference > /tmp/site-resource-budgets.next.json
node scripts/check-site-startup.mjs ./apps/web/dist/site \
  --playground .docs-sdk/playground-tests/dist/site \
  --baseline BASELINE_OFFICIAL_SITE \
  --baseline-playground BASELINE_PLAYGROUND_SITE
```

## Cold mobile complex routes

Five alternating cold Chrome profiles per artifact measured two complex official routes on the production build from `5b93b96c` and candidate publication `82abbd38`. Both sets used Chrome 157.0.8103.79 and Lighthouse 13.7.0's mobile preset against loopback. The Routing and Rendering guide used the explicit React Context URL. The traces and paired median deltas are retained for each route.

| Route                             | Score | Simulated LCP | Observed LCP |   CLS | Requests | Total transfer |
| --------------------------------- | ----: | ------------: | -----------: | ----: | -------: | -------------: |
| Appearance baseline               |   100 |      1,052 ms |        88 ms | 0.000 |       70 |      357,359 B |
| Appearance candidate              |   100 |      1,052 ms |        75 ms | 0.000 |       69 |      300,151 B |
| React-context Rendering baseline  |    91 |        902 ms |        84 ms | 0.194 |       74 |      303,786 B |
| React-context Rendering candidate |    91 |        902 ms |        75 ms | 0.194 |       73 |      304,210 B |

Appearance kept its annotated stylesheet. Its CSS transfer rose 789 B and its font transfer fell 58,296 B. Rendering's CLS was 0.19367 in every run on both artifacts. The Lighthouse culprits audit located the shift in the main body section when Geist Latin loaded. The shift was specific to this complex fixture in that comparison. The audit extracts and their trace pointers are in `/tmp/docs-sdk-perf-2/font-prototypes/rendering-cls-causes.json`.

```sh
node scripts/bench-page-load.mjs --lighthouse-root LIGHTHOUSE_ROOT \
  --directory BASELINE_OFFICIAL_SITE --compare-directory CANDIDATE_OFFICIAL_SITE \
  --route /site/appearance/ --device mobile --cache cold --repeats 5 --output APPEARANCE_OUTPUT
node scripts/bench-page-load.mjs --lighthouse-root LIGHTHOUSE_ROOT \
  --directory BASELINE_OFFICIAL_SITE --compare-directory CANDIDATE_OFFICIAL_SITE \
  --route '/framework/rendering/?ctx.framework=react' --device mobile --cache cold --repeats 5 --output RENDERING_OUTPUT
```

## Built-in font fallback

The prototype changed only the frozen Rendering page's Geist fallback CSS. In five alternating mobile pairs on that same page, CLS was 0.19367 on every control run and zero on every prototype run. Lighthouse performance was 91 and 100, respectively. Font requests and transfer held steady, and total transfer increased by 113 B. The [font authorship notes](../packages/web/styles/fonts/README.md#local-fallback-metrics) record the metric calculation and the behavior when no local fallback font is installed.

The emitted Site publication `a41a3e1d` reproduced zero CLS in all five cold-Mobile trials of `/framework/rendering/?ctx.framework=react`, compared with 0.19367 in all five `82abbd38` controls. Scores were 100 and 91. Median simulated LCP was 903 ms after and 902 ms before, and the paired delta was under 1 ms. Observed LCP ranges overlapped. The exact built branch made two more requests and transferred 2,514 B more because Rendering also receives the retained Twoslash stylesheet and the shared resource scheduler. Font transfer stayed at 73,268 B and both artifacts used the same font requests. No initial font preload was added to any budgeted fixture.

The checks used Chrome's available local fonts on macOS. The CSS also lists the matching Liberation Sans faces and retains the ordinary system stack when neither local font is available. A Linux browser or a production rollout may resolve different local faces. The isolated prototype and final build browser artifacts are in `font-prototypes/metrics-results` and `expanded-final-rendering`.

## Search interaction

Five alternating pairs searched the same attributed Playground corpus on publications `5727f3ce` and `dbaa1306`. Fresh Desktop Chromium contexts disabled cache and used 150 ms network latency, 200,000 B/s download, 93,750 B/s upload, and 4× CPU slowdown. The runner pressed Ctrl/Cmd+K and entered all 30 characters of `filter components by framework`. It checked the same first-ranked result, `List components › Parameters`.

| Phase                                                    |  Baseline | Candidate |
| -------------------------------------------------------- | --------: | --------: |
| First visible search control, median from navigation     |  1,147 ms |  1,130 ms |
| First-control shortcut and full input preserved          |       0/5 |       0/5 |
| Settled first input, median from shortcut                |     52 ms |     52 ms |
| Settled correct top result, median from shortcut         |  1,484 ms |  1,475 ms |
| Settled full input and correct top result                |       5/5 |       5/5 |
| Search resource body bytes after opening, settled median | 118,789 B | 118,799 B |

On both historical artifacts, the visible control was still a disabled placeholder when pressed, so the global shortcut lost the initial input. The settled result-time ranges were 1,481–1,557 ms and 1,468–1,505 ms, respectively.

A deterministic browser regression held the unrelated dimensions response. The previous publication left Search disabled for the entire assertion window. In fresh publication `20751cec`, the enabled trigger accepted the first shortcut and full query and showed the expected result before the dimensions response was released in three consecutive trials. The test guards the initialized control and preserves the disabled placeholder during its own initialization. Raw receipts are `expanded-search-red.log` and `expanded-search-green.log`.

```sh
node scripts/bench-search-interaction.mjs BASELINE_PLAYGROUND_SITE CANDIDATE_PLAYGROUND_SITE \
  5 'List components › Parameters' first-control
node scripts/bench-search-interaction.mjs BASELINE_PLAYGROUND_SITE CANDIDATE_PLAYGROUND_SITE \
  5 'List components › Parameters' settled
```

## Independent framework budgets

The installed-package CI suite retains separate initial JavaScript caps of 50,000 B gzip for Solid, 250,000 B for React, and 350,000 B for Next. It uses the published capability page in each installed host and verifies rendering, external extension behavior, scoped Context, navigation, search and request access. The caps apply to each host's delivered scripts. The Next figure includes its application framework runtime.

## Build, HMR and request-based hosts

The [Architecture 2.0 evidence](./performance-architecture-2.md#compiler-reader-and-publication) links the paired compile and build receipts. The fixed browser HMR, Site SSR over loopback, Next ISR and protected access runs are recorded separately in `/tmp/docs-sdk-performance-evidence/hosts`. The checked Next matrix includes stale and hit responses on the public edition, no-store handling for protected content, and 404 after authorization revocation.

The reproducible reports for this iteration are under `/tmp/docs-sdk-perf-2`. The expanded and paired static results are `expanded-startup-budget.json` and `expanded-paired-budget.json`. The paired Lighthouse, trace, HAR and coverage receipts are in `expanded-appearance` and `expanded-rendering`. Final reference validation and the single-build profile are `expanded-final-reference-validation.json` and `expanded-final-site-profile.json`. The two browser search receipts are `expanded-search-first.json` and `expanded-search-settled.json`.

## Installed Site startup

The Installed Hosts npm job runs `bun run test:site-footprint` with seven independent Site installations under both SSG and SSR. The versioned budget covers the browser entry, complete startup JS and CSS, request counts and runtime isolation. The job retains the dependency tree, chunk graph, installed and published sizes, request trace and Chromium coverage in the `docs-site-footprint` artifact. [Minimum footprint audit and reproduction](site-minimum-footprint.md)
