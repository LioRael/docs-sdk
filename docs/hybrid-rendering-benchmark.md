# Hybrid rendering benchmark

Build the workspace, then run `node scripts/bench-hybrid.mjs 30 --browser`. For a static baseline, add `--baseline /path/to/built-checkout`. Chromium comes from the repository's Playwright install. Omitting `--browser` runs only the build and byte measurements.

Each corpus contains 30 documents with ten headings, paragraphs, links and code fences per document. Partial overrides replace headings. Broad overrides also visit paragraphs, links, strong text and code blocks. The island corpus adds one visible-activation Solid counter per page. The benchmark reads all ten headings with JavaScript disabled, checks the island's fallback when present, samples first contentful paint (FCP), then alternates between two pages eight times. Heap and listener counts use Chromium DevTools after garbage collection.

## Local sample

One run on December 2, 2026 used Node 26.10.0 and baseline commit `c4883a2c`. Other repository tests ran concurrently. Each time is a single observation. The repeat build sometimes took longer than the cold build; this run cannot rank latency or throughput. The sizes come directly from generated files.

| Mode             | Cold build (s) | Repeat (s) | One-page edit (s) | HTML bytes | Entry JS gzip bytes | All JS gzip bytes | FCP (ms) |
| ---------------- | -------------: | ---------: | ----------------: | ---------: | ------------------: | ----------------: | -------: |
| Baseline static  |           8.79 |       4.62 |              3.06 |     13,277 |              16,978 |           216,754 |       76 |
| Static           |           5.48 |      14.51 |             11.37 |     13,562 |              16,928 |           218,734 |       44 |
| Partial override |          11.01 |       6.41 |              6.06 |     13,752 |              16,928 |           218,734 |      268 |
| Broad override   |          10.02 |       5.11 |              5.41 |     13,752 |              16,928 |           218,734 |      124 |
| Island           |          14.18 |       6.21 |             12.19 |     13,857 |              16,989 |           219,905 |       44 |

“All JS” sums all emitted JavaScript including lazy chunks. The static and server override modes had identical JavaScript sizes. The candidate's bootstrap was 50 gzip bytes smaller than the baseline, and its complete set of emitted scripts was 1,980 gzip bytes larger. The optional island added 61 gzip bytes to the candidate bootstrap. The static and component modes retained 4.21–4.22 MB of JavaScript heap after eight navigations, compared with 4.20 MB in the baseline. The island mounted nine times and disposed eight instances. Its listener count was 236 before and after, with one live island on the final page. All five modes retained the ten headings with JavaScript disabled.

## Portable publication output

Run `node scripts/bench-publication-targets.mjs 100` after compiling the workspace. The fixture creates separate projects containing 100 short Markdown pages. The default Site emitted 472 inventory entries (2,510,721 bytes). The Markdown and semantic publication emitted 305 (291,597 bytes). First and repeat builds took 5,211 and 2,096 ms for Site, and 1,306 and 817 ms for the portable publication. Each cell reflects one local build with concurrent work on the machine.
