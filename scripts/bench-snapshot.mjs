import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { arch, cpus, platform, tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { summarize } from "./bench-samples.mjs"

const checkouts = process.argv.slice(2).map((path) => resolve(path))
if (!checkouts.length || checkouts.length > 2)
  throw new Error("Usage: node scripts/bench-snapshot.mjs <built checkout> [candidate checkout]")

/** @type {Pick<typeof import("../packages/node/dist/project.js"), "capture" | "materializeSnapshot">[]} */
const implementations = await Promise.all(
  checkouts.map((root) => import(pathToFileURL(join(root, "packages/node/dist/project.js")).href)),
)
const fixture = await mkdtemp(join(tmpdir(), "docs-sdk-snapshot-benchmark-"))
const files = 3001
const repetitions = 7
/** @type {number[][]} */
const readSamples = checkouts.map(() => [])
/** @type {number[][]} */
const writeSamples = checkouts.map(() => [])
/** @type {Set<string>} */
const revisions = new Set()

try {
  const prose = "# Capture and stage fixture\n\n" + "Markdown content. ".repeat(58) + "\n"
  for (let group = 0; group < 30; group++) {
    const folder = join(fixture, "content/pages", "part-" + group)
    await mkdir(folder, { recursive: true })
    await Promise.all(
      Array.from({ length: 100 }, (_, page) =>
        writeFile(join(folder, "doc-" + page + ".md"), prose + page + "\n"),
      ),
    )
  }
  await mkdir(join(fixture, "public"))
  await writeFile(join(fixture, "public/sample.bin"), Buffer.from([0, 1, 255, 128]))

  // One warm-up per checkout. Alternate the remaining order to reduce drift from background work.
  for (let round = 0; round <= repetitions; round++) {
    const order = implementations.map((_, index) => index)
    if (round % 2) order.reverse()
    for (const index of order) {
      const { capture, materializeSnapshot } = implementations[index]
      const stage = await mkdtemp(join(tmpdir(), "docs-sdk-snapshot-stage-"))
      try {
        const captureStart = performance.now()
        const snapshot = await capture(fixture)
        const captureMs = Number((performance.now() - captureStart).toFixed(2))
        assert.equal(snapshot.files.size, files)
        revisions.add(snapshot.revision)

        const writeStart = performance.now()
        await materializeSnapshot(stage, snapshot)
        const materializeMs = Number((performance.now() - writeStart).toFixed(2))
        assert.equal((await capture(stage)).revision, snapshot.revision)
        if (round) {
          readSamples[index].push(captureMs)
          writeSamples[index].push(materializeMs)
        }
      } finally {
        await rm(stage, { recursive: true, force: true })
      }
    }
  }

  assert.equal(revisions.size, 1, "Every run must preserve the exact captured inputs")
  console.log(
    JSON.stringify(
      {
        node: process.version,
        platform: platform(),
        architecture: arch(),
        processor: cpus()[0]?.model,
        files,
        repetitions,
        revision: [...revisions][0],
        results: checkouts.map((checkout, index) => ({
          checkout,
          captureMs: summarize(readSamples[index]),
          materializeMs: summarize(writeSamples[index]),
        })),
      },
      null,
      2,
    ),
  )
} finally {
  await rm(fixture, { recursive: true, force: true })
}
