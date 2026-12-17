/** node maintenance-report.mjs [receipt.json] or --capture <finished-session> <receipt.json> */
import assert from "node:assert/strict"
import { readFile, writeFile } from "node:fs/promises"
import { execFileSync } from "node:child_process"
import { join } from "node:path"
import { arms, expected, hash, scenarios } from "./maintenance-fixture.mjs"
import { grade, gradeFields } from "./maintenance-grade.mjs"

/**
 * @typedef {Record<string, number>} Usage
 * @typedef {{
 *   scenario: string, round: number, arm: string, code: number | null, timedOut: boolean,
 *   elapsedMs: number, rendered: unknown, renderMs: number, usage: Usage[], calls: unknown[],
 *   traceSha256: string, model: string, reasoning: string, timeoutMs: number
 * }} SessionResult
 * @typedef {{
 *   type?: string,
 *   item?: { type?: string, exit_code?: number, command?: string, aggregated_output?: string }
 * }} TraceEvent
 * @typedef {{ version: string, infoSnippets: unknown[], codeSnippets: unknown[] }} Context7Answer
 * @typedef {{
 *   scenario: string, round: number, arm: string, files: Record<string, string | null>,
 *   outside: string[], exitCode: number | null, timedOut: boolean, elapsedMs: number,
 *   rendered: unknown, renderMs: number, usage: Usage[], contextCalls: unknown[],
 *   explicitContext7Reads: number, traceSha256: string
 * }} Trial
 * @typedef {{ timeoutMs: number, content: Record<string, string>, trials: Trial[] }} Receipt
 */

async function capture(session) {
  const results = /** @type {SessionResult[]} */ (
    JSON.parse(await readFile(join(session, "results.json")))
  )
  const content = {},
    trials = []
  for (const result of results) {
    const label = [result.scenario, result.round, result.arm].join("-"),
      root = join(session, label)
    const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8" })
    const base = git(["rev-list", "--max-parents=0", "HEAD"]).trim()
    const changed = git(["diff", "--name-only", "-z", "--no-renames", base])
      .split("\0")
      .filter(Boolean)
    const created = git(["ls-files", "--others", "-z"]).split("\0").filter(Boolean)
    const truth = expected(result.scenario),
      files = {}
    for (const path of Object.keys(truth)) {
      const bytes = await readFile(join(root, path), "utf8").catch((error) => {
        if (error.code === "ENOENT") return null
        throw error
      })
      files[path] = bytes === null ? null : hash(bytes)
      if (bytes !== null) content[files[path]] = bytes
    }
    const outside = [...new Set([...changed, ...created])]
      .filter((path) => !Object.hasOwn(truth, path) && !path.startsWith(".context-requests/"))
      .sort()
    const raw = await readFile(join(session, label + ".jsonl"), "utf8")
    assert.equal(hash(raw), result.traceSha256)
    const events = raw
      .trim()
      .split("\n")
      .map((line) => /** @type {TraceEvent} */ (JSON.parse(line)))
    const explicitContext7Reads = events.filter(
      (e) =>
        e.type === "item.completed" &&
        e.item?.type === "command_execution" &&
        e.item.exit_code === 0 &&
        e.item.command?.includes("context7.json") &&
        /codeSnippets|infoSnippets|pageId|\/(?:vitejs|vitest-dev)\//.test(
          e.item.aggregated_output ?? "",
        ),
    ).length
    trials.push({
      scenario: result.scenario,
      round: result.round,
      arm: result.arm,
      files,
      outside,
      exitCode: result.code,
      timedOut: result.timedOut,
      elapsedMs: result.elapsedMs,
      rendered: result.rendered,
      renderMs: result.renderMs,
      usage: result.usage,
      contextCalls: result.calls,
      explicitContext7Reads,
      traceSha256: result.traceSha256,
    })
  }
  const c7 = /** @type {Record<string, Context7Answer>} */ (
    JSON.parse(await readFile(join(session, "context7.json")))
  )
  return {
    schemaVersion: 1,
    model: results[0].model,
    reasoning: results[0].reasoning,
    timeoutMs: results[0].timeoutMs,
    sources: /** @type {unknown} */ (JSON.parse(await readFile(join(session, "source-pins.json")))),
    context7: Object.fromEntries(
      Object.entries(c7).map(([key, value]) => [
        key,
        {
          served: value.version,
          passages: value.infoSnippets.length + value.codeSnippets.length,
          sha256: hash(JSON.stringify(value)),
        },
      ]),
    ),
    content,
    trials,
  }
}
const args = process.argv.slice(2)
const path = args[0] === "--capture" ? args[2] : args[0]
if (!path) throw Error("Supply a receipt path or use --capture <session-directory> <receipt-path>.")
if (args[0] === "--capture")
  await writeFile(path, JSON.stringify(await capture(args[1]), null, 2) + "\n")
const receipt = /** @type {Receipt} */ (JSON.parse(await readFile(path))),
  rows = []
assert.equal(receipt.trials.length, 20)
for (const [key, bytes] of Object.entries(receipt.content)) assert.equal(hash(bytes), key)
for (const scenario of scenarios)
  for (const arm of arms)
    for (const round of [1, 2]) {
      const matches = receipt.trials.filter(
        (t) => t.scenario === scenario && t.arm === arm && t.round === round,
      )
      assert.equal(matches.length, 1)
      const t = matches[0]
      const files = Object.fromEntries(
        Object.entries(t.files).map(([path, key]) => {
          assert.ok(key === null || Object.hasOwn(receipt.content, key))
          return [path, receipt.content[key] ?? null]
        }),
      )
      const score = grade(
        scenario,
        files,
        t.outside,
        t.rendered,
        t.exitCode === 0 && !t.timedOut && t.elapsedMs <= receipt.timeoutMs,
      )
      const sum = (field) =>
        t.usage.length ? t.usage.reduce((n, item) => n + item[field], 0) : null
      rows.push({
        scenario,
        arm,
        round,
        ...score,
        ms: t.elapsedMs,
        timeout: t.timedOut,
        facts: gradeFields(scenario, files),
        input: sum("input_tokens"),
        cached: sum("cached_input_tokens"),
        output: sum("output_tokens"),
        contextCalls: t.contextCalls.length,
        explicitContext7Reads: t.explicitContext7Reads,
      })
    }
console.log(JSON.stringify(rows, null, 2))
