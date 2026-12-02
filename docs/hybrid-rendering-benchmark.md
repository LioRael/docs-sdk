# Hybrid rendering benchmark

Build the workspace, then run `node scripts/bench-hybrid.mjs 30 --browser`. For a static baseline, add `--baseline /path/to/built-checkout`. Chromium comes from the repository's Playwright install. Omitting `--browser` runs only the build and byte measurements.

Each corpus contains 30 documents with ten headings, paragraphs, links and code fences per document. Partial overrides replace headings. Broad overrides also visit paragraphs, links, strong text and code blocks. The island corpus adds one visible-activation Solid counter per page. The benchmark reads all ten headings with JavaScript disabled, checks the island's fallback when present, samples first contentful paint (FCP), then alternates between two pages eight times. Heap and listener counts use Chromium DevTools after garbage collection.

## Local sample

One run on December 2, 2026 used Node 26.10.0 and baseline commit `c4883a2c`. Concurrent repository checks affected wall-clock timings. Use repeated paired trials on an idle machine to make latency or throughput decisions.

| Mode | Cold build (s) | Repeat (s) | One-page edit (s) | HTML bytes | Entry JS gzip bytes | All JS gzip bytes | FCP (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline static | 11.77 | 8.51 | 7.60 | 13,277 | 16,978 | 216,754 | 40 |
| Static | 12.24 | 5.16 | 6.24 | 13,331 | 16,878 | 216,461 | 44 |
| Partial override | 12.36 | 5.90 | 5.87 | 13,521 | 16,878 | 216,461 | 44 |
| Broad override | 9.14 | 5.14 | 5.49 | 13,521 | 16,878 | 216,461 | 72 |
| Island | 19.17 | 7.99 | 8.03 | 13,626 | 16,926 | 217,620 | 48 |

“All JS” sums every emitted JavaScript asset, including lazy chunks. The browser sample used a local gzip server. The static and server override modes produced identical JavaScript byte counts. Their post-navigation heaps ranged from 4.20 to 4.21 MB, compared with 4.20 MB for baseline static. Across eight navigations the island mounted nine times and disposed eight instances. Its listener count was 236 before and after, with one live island on the final page. All five modes retained the ten headings with JavaScript disabled.

## Portable publication output

Run `node scripts/bench-publication-targets.mjs 100` after compiling the workspace. The fixture creates separate projects containing 100 short Markdown pages. The default Site emitted 472 inventory entries (2,510,721 bytes). The Markdown and semantic publication emitted 305 (291,597 bytes). First and repeat builds took 5,211 and 2,096 ms for Site, and 1,306 and 817 ms for the portable publication. Each cell reflects one local build with concurrent work on the machine.
