import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { performance } from "node:perf_hooks"
import type { RetrievalCitation } from "@docs-sdk-dev/reader/retrieval"

const root = resolve(process.argv[2] ?? "apps/web")
const cli = resolve("packages/cli/dist/cli.js")
interface Expectation {
  section?: string | string[]
  source?: string
  entry?: string
  client?: boolean
}
interface Journey {
  id: string
  question: string
  context?: Record<string, string>
  expect: Expectation
}
interface ContextHit {
  route: string
  citation: RetrievalCitation
  markdown: string
  truncated: boolean
  fallback?: readonly unknown[]
}
interface Response {
  inventoryRevision: string
  results: ContextHit[]
}
const dataset = JSON.parse(readFileSync(resolve(root, "content/evals/retrieval.json"), "utf8")) as {
  k: number
  questions: Journey[]
}
const frameworkCases = [
  { framework: "solid", context: {}, entry: "@docs-sdk-dev/solid/content/choices" },
  {
    framework: "react",
    context: { integration: "next" },
    entry: "@docs-sdk-dev/react/content/client",
  },
] as const
const cases: Journey[] = [
  ...dataset.questions,
  ...frameworkCases.map(({ framework, context, entry }) => ({
    id: `segmented-${framework}`,
    question: "SegmentedControl usage source code",
    context: { framework, locale: "en", ...context },
    expect: {
      entry,
      client: framework === "react",
      source: "content/pages/framework/components/disclosure/segmented-control.mdx",
    },
  })),
]
const evidence = ({ route, citation, markdown, truncated, fallback }: ContextHit) => ({
  route,
  citation,
  markdown,
  truncated,
  ...(fallback && { fallback }),
})
const run = ({ question, context, expect }: Journey, compact: boolean) => {
  const start = performance.now()
  const r = spawnSync(
    process.execPath,
    [
      cli,
      "context",
      question,
      JSON.stringify(context ?? {}),
      "--root",
      root,
      "--limit",
      expect.entry ? "1" : String(dataset.k),
      "--no-project-code",
      "--json",
      ...(compact ? ["--compact"] : []),
    ],
    { encoding: "utf8" },
  )
  assert.equal(r.status, 0, r.stderr)
  return {
    output: JSON.parse(r.stdout) as Response,
    bytes: Buffer.byteLength(r.stdout),
    ms: performance.now() - start,
  }
}
function correct(result: ContextHit, expect: Expectation) {
  return (
    (!expect.section ||
      [expect.section]
        .flat()
        .some(
          (section) =>
            result.citation.section === section ||
            result.citation.section.startsWith(section + "@"),
        )) &&
    (!expect.source || result.citation.sources.includes(expect.source)) &&
    (!expect.entry ||
      (result.markdown.includes(expect.entry) &&
        result.markdown.includes('"use client"') === expect.client))
  )
}
const rows = cases.map((task, index) => {
  const [first, second] = index % 2 ? [true, false] : [false, true]
  const pair = [run(task, first), run(task, second)]
  const full = pair[first ? 1 : 0]!
  const compact = pair[first ? 0 : 1]!
  assert.equal(full.output.inventoryRevision, compact.output.inventoryRevision, task.id)
  assert.deepEqual(full.output.results.map(evidence), compact.output.results, task.id)
  const rank = full.output.results.findIndex((result) => correct(result, task.expect)) + 1
  return {
    id: task.id,
    rank,
    full: { bytes: full.bytes, ms: full.ms },
    compact: { bytes: compact.bytes, ms: compact.ms },
  }
})
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}
const summary = Object.fromEntries(
  (["full", "compact"] as const).map((lane) => [
    lane,
    {
      bytes: rows.reduce((sum, row) => sum + row[lane].bytes, 0),
      medianProcessMs: Math.round(median(rows.map((row) => row[lane].ms)) * 10) / 10,
    },
  ]),
)
console.log(
  JSON.stringify(
    {
      measurement:
        "Actual CLI subprocess output bytes and wall time, not model tokens or model one-shot success.",
      cases: rows.length,
      rank1: rows.filter(({ rank }) => rank === 1).length,
      citationHits: rows.filter(({ rank }) => rank > 0).length,
      identicalEvidence: rows.length,
      summary,
      rows,
    },
    null,
    2,
  ),
)
if (rows.some(({ id, rank }) => id.startsWith("segmented-") && rank !== 1)) process.exitCode = 1
