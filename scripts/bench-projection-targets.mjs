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
const paths = execFileSync("git", ["ls-files", "-z", "--", "content/pages/*.md"], {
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
const targets = ["markdown", "html", "search"]
const select = (content, names) => projectTargets(content, names).outputs
const structured = (serialized) => {
  const tree = JSON.parse(serialized)
  if (!isContentTree(tree)) throw Error("Invalid structured article")
  return tree
}
for (const { content, serialized } of corpus) {
  const full = select(content, targets)
  const portable = select(content, ["markdown", "search"])
  assert.deepEqual(portable, { markdown: full.markdown, search: full.search })
  assert.deepEqual(select(content, ["markdown"]), { markdown: full.markdown })
  assert.deepEqual(select(content, ["search"]), { search: full.search })
  assert.deepEqual(select(content, [plainText]), { plainText: full.search.trimEnd() + "\n" })
  assert.deepEqual(structured(serialized), content)
}

const cases = [
  { name: "complete", targets },
  { name: "markdownAndSearch", targets: ["markdown", "search"] },
  { name: "markdownOnly", targets: ["markdown"] },
  { name: "searchOnly", targets: ["search"] },
  { name: "customPlainText", targets: [plainText] },
  { name: "structuredJsonRead" },
]
const observations = new Map(cases.map((item) => [item.name, []]))
const outputUnits = new Map()
const warmups = 3
for (let round = 0; round < rounds + warmups; round++) {
  // Rotate the first scenario so CPU warm-up and GC do not always favor one target.
  for (let offset = 0; offset < cases.length; offset++) {
    const { name, targets } = cases[(round + offset) % cases.length]
    let units = 0
    const start = performance.now()
    for (const { content, serialized } of corpus) {
      if (targets) {
        for (const value of Object.values(select(content, targets))) units += value.length
      } else units += structured(serialized).blocks.length
    }
    const ms = performance.now() - start
    if (outputUnits.has(name)) assert.equal(units, outputUnits.get(name))
    else outputUnits.set(name, units)
    if (round >= warmups) observations.get(name).push(ms)
  }
}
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
      scenarios: cases.map(({ name }) => ({
        name,
        medianMs: percentile(observations.get(name), 0.5),
        p90Ms: percentile(observations.get(name), 0.9),
        outputUnits: outputUnits.get(name),
      })),
    },
    null,
    2,
  ),
)
