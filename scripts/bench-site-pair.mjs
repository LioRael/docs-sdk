// Feed the same edits to two long-running real builders, switching order each round.
import { spawn } from "node:child_process"
import { randomUUID } from "node:crypto"
import { constants } from "node:fs"
import { once } from "node:events"
import { copyFile, mkdir, rm } from "node:fs/promises"
import { resolve } from "node:path"
import { createInterface } from "node:readline"

const [left, right, corpus = left, count = "6", kind = "edit"] = process.argv.slice(2)
const rounds = Number(count)
const budget = process.env.DOCS_BENCH_MAX_SLOWDOWN
const slowdown = budget === undefined ? undefined : Number(budget)
if (slowdown !== undefined && (!Number.isFinite(slowdown) || slowdown < 1 || rounds < 5))
  throw new Error(
    "A regression gate requires five or more rounds and a slowdown ratio of at least 1.",
  )
if (
  !left ||
  !right ||
  !Number.isSafeInteger(rounds) ||
  rounds < 2 ||
  !["edit", "warm", "clean"].includes(kind)
)
  throw new Error(
    "Usage: node scripts/bench-site-pair.mjs <baseline-checkout> <candidate-checkout> [fixture-checkout] [rounds] [edit|warm|clean]",
  )

const workers = []
const ratios = []
const runners = []
async function start(checkout) {
  const dir = resolve(checkout, ".docs-sdk")
  await mkdir(dir, { recursive: true })
  // The runner's source imports are relative to one level below the checkout.
  const runner = resolve(dir, `paired-runner-${randomUUID()}.ts`)
  await copyFile(resolve(checkout, "scripts/bench-site.ts"), runner, constants.COPYFILE_EXCL)
  runners.push(runner)
  const child = spawn(
    process.execPath,
    [
      "--import",
      "tsx",
      runner,
      "--fixture-root",
      resolve(corpus),
      "--step-stdin",
      kind,
      "--verify-clean",
      "1000",
    ],
    { cwd: resolve(checkout), stdio: ["pipe", "pipe", "inherit"] },
  )
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  const exited = once(child, "exit")
  const worker = {
    child,
    exited,
    async read(event) {
      for (;;) {
        const next = await lines.next()
        if (next.done) throw new Error(`Benchmark exited before ${event} (${checkout}).`)
        if (!next.value.startsWith("{")) continue
        const record = JSON.parse(next.value)
        if (event ? record.event === event : typeof record.cleanInventory === "string")
          return record
      }
    },
  }
  workers.push(worker)
  await worker.read("ready")
}
try {
  await start(left)
  await start(right)
  for (let round = 0; round < rounds; round++) {
    const times = []
    for (const index of round % 2 ? [1, 0] : [0, 1]) {
      workers[index].child.stdin.write(`Paired benchmark edit ${round + 1}.\n`)
      const report = await workers[index].read("step")
      times[index] = report.ms
      console.log(
        JSON.stringify({
          round: round + 1,
          variant: index ? "candidate" : "baseline",
          ...report,
        }),
      )
    }
    ratios.push(times[1] / times[0])
  }
  for (const [index, worker] of workers.entries()) {
    worker.child.stdin.end()
    const { cleanInventory } = await worker.read(undefined)
    const [code] = await worker.exited
    if (code !== 0 || !cleanInventory) throw new Error("Clean verification failed.")
    console.log(JSON.stringify({ variant: index ? "candidate" : "baseline", cleanInventory }))
  }
  ratios.sort((a, b) => a - b)
  const middle = Math.floor(ratios.length / 2)
  const medianRatio = ratios.length % 2 ? ratios[middle] : (ratios[middle - 1] + ratios[middle]) / 2
  console.log(JSON.stringify({ event: "performance", medianRatio, slowdown, rounds, kind }))
  if (slowdown !== undefined && medianRatio > slowdown) process.exitCode = 1
} finally {
  for (const worker of workers) worker.child.stdin.end()
  await Promise.all(workers.map((worker) => worker.exited))
  await Promise.all(runners.map((path) => rm(path, { force: true })))
}
