# Docs Site startup and cold search

The default Docs Site theme keeps its search trigger, dialog and input available before the command UI loads. Opening the dialog requests the result list, keyboard selection and language picker. Typing during that request starts the search engine download in parallel. The command input takes over the query, focus and selection after loading. The other presets and the local Agent Bridge initialize the command UI eagerly.

The same change set splits the appearance controls by preset, uses variable Latin font subsets with the originals as fallback, compacts built-in CSS, and limits ordinary site search to the visible candidates when no extra filtering is needed.

## Paired results

Both variants served the same published Getting started page from the main-based delivery worktree. The baseline was main at `b0b9242`. Both used the same local HTTP server with gzip for text assets. Chromium ran with a fresh context and its cache disabled for each trial. DevTools added 150 ms of latency, limited downloads to 200,000 bytes/s and uploads to 93,750 bytes/s, and applied 4× CPU throttling.

The test sent ControlOrMeta+K and immediately typed `filter components by framework` with 4 ms between characters. It did not wait for the input locator before typing. Each variant ran three times, with order reversed in the second pair.

| Metric                                                | Main baseline | Optimized |
| ----------------------------------------------------- | ------------: | --------: |
| Initial JS, decoded                                   |     307,506 B | 245,255 B |
| Initial JS, gzip transfer                             |     111,155 B |  93,084 B |
| Shortcut to first input event, median                 |         95 ms |     41 ms |
| Shortcut to first visible result, median              |      2,119 ms |  1,567 ms |
| Complete 30-character input and expected first result |           3/3 |       3/3 |

First-result samples in pair order were 2,181, 2,083 and 2,119 ms for the baseline and 1,557, 1,569 and 1,567 ms for the candidate. Both showed **List components › Parameters** first. The initial byte counts include all scripts loaded by initial network idle. The first-result timings include keyboard automation and the visible-result check. The benchmark measures one desktop query and one throttle profile.

## Reproduce

Build the baseline and candidate in separate checkouts, then pass the two published directories to the runner from the candidate.

```sh
node scripts/bench-search-interaction.mjs /path/to/baseline/dist/site /path/to/candidate/dist/site 3
```

The runner prints all samples, including the input, first result, initial bytes and lazy script requests. The baseline and candidate publications used above had revision prefixes `072f9e2` and `9a87638`.

The browser regression below holds the command module and separately delays the index module. It checks that the page does not fetch the command module up front. It then sends the shortcut, types and corrects the query, moves the caret, releases the module, and checks the final input, focus, caret and search result.

```sh
bun run test:browser tests/site.spec.ts --grep 'what a reader types'
```
