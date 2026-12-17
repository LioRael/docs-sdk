/** Aggregate completed shell output and provider usage without exposing commands or model text. */
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { hash } from "./maintenance-fixture.mjs"

const [session, receiptPath] = process.argv.slice(2)
if (!session || !receiptPath)
  throw new Error("Pass the completed session directory and its archived receipt.")
const { trials } =
  /** @type {{ trials: { scenario: string, round: number, arm: string, traceSha256: string, usage: unknown[] }[] }} */ (
    JSON.parse(await readFile(receiptPath))
  )
const rows = []
for (const trial of trials) {
  const label = [trial.scenario, trial.round, trial.arm].join("-")
  const bytes = await readFile(join(session, label + ".jsonl"))
  assert.equal(hash(bytes), trial.traceSha256, label)
  const events = bytes
    .toString()
    .trim()
    .split("\n")
    .map(
      (line) =>
        /** @type {{ type?: string, usage?: unknown, item: { type?: string, command: string, aggregated_output?: string } }} */ (
          JSON.parse(line)
        ),
    )
  const usage = events
    .filter((event) => event.type === "turn.completed")
    .map((event) => event.usage)
  assert.deepEqual(usage, trial.usage, label)
  const shell = events.filter(
    (event) => event.type === "item.completed" && event.item.type === "command_execution",
  )
  let shellBytes = 0,
    largeCommands = 0,
    largeBytes = 0,
    sdkCommands = 0,
    sdkBytes = 0
  for (const { item } of shell) {
    const size = Buffer.byteLength(item.aggregated_output ?? "")
    shellBytes += size
    if (size >= 50000) {
      largeCommands++
      largeBytes += size
    }
    if (item.command.includes("node context.mjs ")) {
      sdkCommands++
      sdkBytes += size
    }
  }
  rows.push({
    scenario: trial.scenario,
    round: trial.round,
    arm: trial.arm,
    commands: shell.length,
    shellBytes,
    largeCommands,
    largeBytes,
    sdkCommands,
    sdkBytes,
    usage,
  })
}
console.log(JSON.stringify(rows, null, 2))
