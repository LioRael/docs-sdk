# On-demand content projections

On the 17 Markdown guides in this repository, projecting Markdown and search text together took **372.39 ms** per corpus at the median. Requesting HTML as well took **444.77 ms**. Omitting HTML reduced median elapsed time by **16.3%** in this run. Both requested strings matched the complete projection for every guide.

| Operation over all 17 guides        | Median (ms) | P90 (ms) |                    Output |
| ----------------------------------- | ----------: | -------: | ------------------------: |
| Markdown, HTML and search text      |      444.77 |   609.55 | 505,935 UTF-16 code units |
| Markdown and search text            |      372.39 |   599.19 | 310,223 UTF-16 code units |
| Markdown only                       |      354.75 |   510.15 | 171,143 UTF-16 code units |
| Search text only                    |      386.80 |   692.71 | 139,080 UTF-16 code units |
| Custom plain-text target            |      412.76 |   705.71 | 139,097 UTF-16 code units |
| Decode and validate structured JSON |        2.40 |     3.71 |      657 top-level blocks |

The custom plain-text target reads the SDK's search projection and terminates each document with a newline. It includes inline code and image descriptions, and omits fenced code. The structured reader decodes the serialized tree with `JSON.parse` and validates it with `isContentTree` from the dependency-free Reader. It returns the input blocks directly without running a text or HTML projector. These operations serve different output contracts.

## Reproduce

At the repository root, run the following commands.

```sh
bun install --frozen-lockfile
bun run check
node scripts/bench-projection-targets.mjs 14
```

The benchmark uses all tracked `content/pages/*.md` files, including subdirectories, sorted by path. It parses the source and serializes the trees once before timing. Each observation runs one scenario across the entire corpus. The script checks every selected representation against the complete output, verifies that decoding recovers every input tree, warms each scenario three times, then rotates scenario order across 14 measured rounds. The JSON result includes a SHA-256 of the corpus, output sizes, median and interpolated P90.

The December 2, 2026 sample used commit `b28b832b`, Node 26.10.0 and an Apple M2 Pro. The corpus contained 166,363 source bytes and 272,471 bytes of structured JSON. Its SHA-256 was `aac80624ded4fab076d1b8ba28012676a02bc9259fe2764d1f60a6fdd98c5708`. Timings measure in-memory projection or decoding after setup. Disk I/O, Markdown ingestion, publishing and browser rendering are outside the measured interval. Other repository checks ran concurrently. The search-only and custom-target P90s exceeded the complete projection's P90, so this sample establishes no tail-latency improvement.
