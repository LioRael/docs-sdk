/** Compare CLI evidence acquisition against the same installations. Run from a built checkout. */
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { join, resolve } from "node:path"
import { apps, libraries, names, provider, relayGuides, scenarios } from "./maintenance-fixture.mjs"

const session = process.argv[2]
if (!session) throw new Error("Pass the directory of a completed maintenance benchmark session.")
const cli = resolve("packages/cli/dist/cli.js")
const from = apps.map((app) => "apps/" + app)
const queries = [
  ...libraries.map((name) => ({ package: name, export: names[name] })),
  ...relayGuides.map((name) => ({ package: provider, export: name })),
]
const report = {}
for (const scenario of scenarios) {
  const root = join(resolve(session), scenario + "-1-site-context")
  /** @param {string[]} args */
  const call = (args) =>
    execFileSync(process.execPath, [cli, "context", ...args, "--root", root], { encoding: "utf8" })
  /** @param {string} mode */
  function measure(mode) {
    const start = performance.now()
    let bytes = 0,
      /** @type {unknown[]} */
      results = []
    if (mode === "batch") {
      const out = call(["--batch", JSON.stringify({ from, queries })])
      const { consumers, evidence } =
        /** @type {{ consumers: { results: number[] }[], evidence: unknown[] }} */ (JSON.parse(out))
      bytes = Buffer.byteLength(out)
      results = consumers.flatMap((consumer) => consumer.results.map((i) => evidence[i]))
    } else {
      for (const directory of from)
        for (const query of queries) {
          const selector = ["--package", query.package, "--export", query.export]
          const out = call([...selector, "--from", directory])
          bytes += Buffer.byteLength(out)
          results.push(JSON.parse(out))
        }
    }
    return { results, ms: Math.round(performance.now() - start), bytes }
  }
  /** @type {Record<string, { ms: number, bytes: number }[]>} */
  const samples = { single: [], batch: [] }
  for (let i = 0; i < 4; i++) {
    /** @type {Record<string, unknown[]>} */
    const answers = {}
    for (const mode of i % 2 ? ["batch", "single"] : ["single", "batch"]) {
      const { results, ...metrics } = measure(mode)
      answers[mode] = results
      samples[mode].push(metrics)
    }
    assert.deepEqual(answers.batch, answers.single)
  }
  report[scenario] = samples
}
console.log(JSON.stringify(report, null, 2))
