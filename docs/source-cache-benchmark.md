# Rebuilding a workspace with cached source records

The fixture builds a workspace with sixteen exported TypeScript components, a separate workspace package consumed through its installed declaration, twenty-four OpenAPI operations and one authored Markdown page. Two collections consume the same OpenAPI source, with one selecting a single operation. Both arms share extraction within each snapshot. The reuse arm can also keep records across snapshots. The control disables that one option. Both use the same projection, provider and page assembly caches; both run the normal CLI build and publish Markdown, semantic and search artifacts.

## Reproduce

```sh
bun install --frozen-lockfile
bun run check
node scripts/competitive/source-cache.mjs /tmp/source-cache-results.json
```

Four paired rounds alternate launch order. Each arm starts a new Node process and a clean publication directory. A process first builds the project, then edits the prose without changing source inputs, then rebuilds without editing. The runner checks the number of documents in every generated scope. Every process must produce the same artifact inventory digest at each phase; the edit must change the digest and the unchanged rebuild must preserve it.

The timer covers capture, adapter extraction or revalidation, document assembly, index generation and publication. CPU includes user and system time for the Node process. RSS is resident memory sampled just after the build; peak RSS is the process high-water mark since launch. Installation, process startup and fixture preparation are outside the measured intervals. These are local measurements for a generated workspace running real TypeScript and OpenAPI adapters.

## Results

Each cell is the median of four fresh processes on Apple M2 Pro (10 logical CPUs), Node v26.10.0, at source revision `0e6c164d`.

| Phase          | Arm     | Wall ms |  CPU ms | RSS MiB | Peak RSS MiB |
| -------------- | ------- | ------: | ------: | ------: | -----------: |
| cold           | control | 1,821.2 | 1,814.7 |   351.0 |        351.9 |
| cold           | reuse   | 1,993.5 | 1,834.7 |   336.5 |        336.9 |
| unrelated-edit | control | 1,590.5 | 1,223.0 |   318.1 |        369.2 |
| unrelated-edit | reuse   |   843.7 |   556.8 |   341.8 |        351.2 |
| warm           | control |   856.3 |   739.9 |   313.1 |        379.1 |
| warm           | reuse   |   314.1 |   216.7 |   338.0 |        351.2 |

All 24 builds passed inventory equivalence. Each reuse process stored three sources on its first build and reused all three on both later builds. For the prose edit, median wall time changed from 1,590.5 ms to 843.7 ms. For the unchanged build it changed from 856.3 ms to 314.1 ms. Cold reuse incurs input tracking, validation of data shape and a copy of the records. The wall measurements span a shared machine with one-minute system load ranging from 19.0 to 23.5; CPU and memory medians are reported alongside them. This fixture does not establish a general percentage saving.

The [raw results](../scripts/competitive/source-cache-results.json) contain per-process measurements, source-cache counters and inventory digests. [Benchmark runner](../scripts/competitive/source-cache.mjs)
