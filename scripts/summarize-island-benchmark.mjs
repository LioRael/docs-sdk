import { readFile } from "node:fs/promises"

const files = process.argv.slice(2)
if (files.length === 0)
  throw new Error("Usage: node scripts/summarize-island-benchmark.mjs <trace.jsonl> [...]")

for (const file of files) {
  const groups = new Map()
  for (const line of (await readFile(file, "utf8")).trim().split("\n")) {
    const run = JSON.parse(line)
    const key = [run.target, run.scenario, run.network, run.cache].join("/")
    const row = groups.get(key) ?? []
    row.push(run)
    groups.set(key, row)
  }
  for (const [caseName, runs] of groups) {
    const activations = Object.fromEntries(
      runs[0].activation.map(({ trigger }, index) => [
        trigger,
        stats(runs.map((run) => run.activation[index].ms)),
      ]),
    )
    console.log(
      JSON.stringify({
        case: caseName,
        file,
        n: runs.length,
        browser: runs[0].browser,
        fcp: stats(runs.map((run) => run.fcp)),
        lcp: stats(runs.map((run) => run.lcp)),
        cls: stats(runs.map((run) => run.cls)),
        interactionMs: stats(runs.map((run) => run.interactionMs)),
        navigationMs: stats(runs.map((run) => run.navigationMs)),
        bytes: Object.fromEntries(
          Object.keys(runs[0].bytes).map((metric) => [
            metric,
            stats(runs.map((run) => run.bytes[metric])),
          ]),
        ),
        activations,
      }),
    )
  }
}

function stats(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b)
  if (!sorted.length) return null
  return {
    p50: sorted[Math.ceil(sorted.length * 0.5) - 1],
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
  }
}
