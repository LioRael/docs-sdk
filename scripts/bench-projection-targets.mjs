import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { cpus } from "node:os"
import { performance } from "node:perf_hooks"
import {
  defineProjectionTarget,
  parseContentMarkdown,
  projectTargets,
} from "@docs-sdk-dev/core/content"
import { isContentTree } from "@docs-sdk-dev/reader/content-schema"

const rounds = Number(process.argv[2] ?? 14)
if (!Number.isSafeInteger(rounds) || rounds < 2) throw Error("Supply at least two measured rounds.")
const paths = execFileSync("git", ["ls-files", "-z", "--", "apps/web/content/pages/*.md"], {
  encoding: "utf8",
})
  .split("\0")
  .filter(Boolean)
  .sort()
assert.ok(paths.length, "Missing guide corpus. Run from the repository root.")
const hash = createHash("sha256")
let sourceBytes = 0
const corpus = await Promise.all(
  paths.map(async (path) => {
    const bytes = await readFile(path)
    const content = parseContentMarkdown(bytes.toString("utf8")).content
    return { path, bytes, content, serialized: JSON.stringify(content) }
  }),
)
for (const { path, bytes } of corpus) {
  hash.update(path).update("\0").update(bytes).update("\0")
  sourceBytes += bytes.length
}

// This target delivers searchable visible text as a newline-terminated plain-text file.
const plainText = defineProjectionTarget("plainText", (input) => input.search.trimEnd() + "\n")
/** @satisfies {Parameters<typeof projectTargets>[1]} */
const targets = ["markdown", "html", "search"]
/** @param {string} serialized */
const structured = (serialized) => {
  /** @type {unknown} */
  const tree = JSON.parse(serialized)
  if (!isContentTree(tree)) throw Error("Invalid structured article")
  return tree
}
for (const { content, serialized } of corpus) {
  const full = projectTargets(content, targets).outputs
  const portable = projectTargets(content, ["markdown", "search"]).outputs
  assert.deepEqual(portable, { markdown: full.markdown, search: full.search })
  assert.deepEqual(projectTargets(content, ["markdown"]).outputs, { markdown: full.markdown })
  assert.deepEqual(projectTargets(content, ["search"]).outputs, { search: full.search })
  assert.deepEqual(projectTargets(content, [plainText]).outputs, {
    plainText: full.search.trimEnd() + "\n",
  })
  assert.deepEqual(structured(serialized), content)
}

/** @typedef {typeof targets[number] | typeof plainText} Target */
/** @type {{ name: string, targets?: Target[], observations: number[], outputUnits?: number }[]} */
const cases = [
  { name: "complete", targets, observations: [] },
  { name: "markdownAndSearch", targets: ["markdown", "search"], observations: [] },
  { name: "markdownOnly", targets: ["markdown"], observations: [] },
  { name: "searchOnly", targets: ["search"], observations: [] },
  { name: "customPlainText", targets: [plainText], observations: [] },
  { name: "structuredJsonRead", observations: [] },
]
const warmups = 3
for (let round = 0; round < rounds + warmups; round++) {
  // Rotate the first scenario so CPU warm-up and GC do not always favor one target.
  for (let offset = 0; offset < cases.length; offset++) {
    const scenario = cases[(round + offset) % cases.length]
    const { targets } = scenario
    let units = 0
    const start = performance.now()
    for (const { content, serialized } of corpus) {
      if (targets) {
        for (const value of Object.values(projectTargets(content, targets).outputs))
          units += value.length
      } else units += structured(serialized).blocks.length
    }
    const ms = performance.now() - start
    if (scenario.outputUnits !== undefined) assert.equal(units, scenario.outputUnits)
    else scenario.outputUnits = units
    if (round >= warmups) scenario.observations.push(ms)
  }
}
/**
 * @param {number[]} values
 * @param {number} p
 */
function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b)
  const position = (sorted.length - 1) * p,
    index = Math.floor(position)
  return Number(
    (sorted[index] + (sorted[Math.ceil(position)] - sorted[index]) * (position - index)).toFixed(2),
  )
}
console.log(
  JSON.stringify(
    {
      node: process.version,
      cpu: cpus()[0]?.model,
      corpusSha256: hash.digest("hex"),
      files: paths.length,
      sourceBytes,
      structuredBytes: corpus.reduce((n, item) => n + Buffer.byteLength(item.serialized), 0),
      blocks: corpus.reduce((n, item) => n + item.content.blocks.length, 0),
      warmups,
      rounds,
      scenarios: cases.map(({ name, observations, outputUnits }) => ({
        name,
        medianMs: percentile(observations, 0.5),
        p90Ms: percentile(observations, 0.9),
        outputUnits,
      })),
    },
    null,
    2,
  ),
)
