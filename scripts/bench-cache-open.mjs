import { execFileSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import { constants } from "node:fs"
import { copyFile, mkdtemp, rm } from "node:fs/promises"
import { arch, cpus, platform, tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

const [base, candidate, ...extra] = process.argv.slice(2)
if (!base || !candidate || extra.length)
  throw new Error("Usage: node scripts/bench-cache-open.mjs <built baseline> <built candidate>")

const modulePath = "packages/node/dist/projection-cache.js"
const baseCopy = resolve(candidate, "packages/node/dist", `.bench-cache-${randomUUID()}.mjs`)
const root = await mkdtemp(join(tmpdir(), "docs-sdk-cache-open-"))
const modules = [baseCopy, resolve(candidate, modulePath)]
const repetitions = 11
const measurements = [[], []]
const ratios = []

const probe = `
const [module, root, mode] = process.argv.slice(1)
const { openBuildCache } = await import(module)
const started = performance.now()
const opened = await openBuildCache(root, "fingerprints", value => typeof value === "string")
const ms = +(performance.now() - started).toFixed(3)
if (!opened) throw new Error("Failed to open cache.")
if (mode === "seed") {
  opened.cache.set("fixture", "identical revision")
  await opened.save()
} else if (opened.cache.get("fixture") !== "identical revision") {
  throw new Error("Compiler fingerprint changed.")
}
console.log(JSON.stringify({ ms, peakRSSKiB: process.resourceUsage().maxRSS }))
`

function summarize(samples) {
  const ordered = [...samples].sort((left, right) => left - right)
  return {
    median: ordered[Math.floor(ordered.length / 2)],
    min: ordered[0],
    max: ordered.at(-1),
    samples,
  }
}

function run(module, mode) {
  return JSON.parse(
    execFileSync(
      process.execPath,
      ["--input-type=module", "--eval", probe, pathToFileURL(module).href, root, mode],
      { encoding: "utf8" },
    ),
  )
}

try {
  // The fingerprint includes paths resolved from the module. Hold the installed host and compiler constant.
  await copyFile(resolve(base, modulePath), baseCopy, constants.COPYFILE_EXCL)
  run(modules[0], "seed")
  for (let round = 0; round <= repetitions; round++) {
    const order = round % 2 ? [1, 0] : [0, 1]
    const paired = []
    for (const index of order) paired[index] = run(modules[index], "check")
    if (round) {
      for (const [index, sample] of paired.entries()) measurements[index].push(sample)
      ratios.push(paired[1].ms / paired[0].ms)
    }
  }
  console.log(
    JSON.stringify(
      {
        node: process.version,
        platform: platform(),
        architecture: arch(),
        processor: cpus()[0]?.model,
        repetitions,
        results: [base, candidate].map((checkout, index) => ({
          checkout: resolve(checkout),
          openMs: summarize(measurements[index].map((sample) => sample.ms)),
          peakRSSKiB: summarize(measurements[index].map((sample) => sample.peakRSSKiB)),
        })),
        pairedRatio: summarize(ratios),
      },
      null,
      2,
    ),
  )
} finally {
  await Promise.all([rm(baseCopy, { force: true }), rm(root, { recursive: true, force: true })])
}
