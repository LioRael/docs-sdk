import { mkdir, writeFile, readFile, mkdtemp, rm } from "node:fs/promises"
import { join, resolve } from "node:path"
import { decodeArtifactInventory } from "@docs-sdk-dev/reader"
import { buildSite } from "../packages/cli/dist/operations.js"

const size = Number(process.argv[2] ?? 100)
if (!Number.isSafeInteger(size) || size < 1)
  throw new Error("Supply a positive integer page count.")
const scratch = resolve(".docs-sdk")
await mkdir(scratch, { recursive: true })

for (const web of [true, false]) {
  const root = await mkdtemp(join(scratch, "publication-bench-"))
  try {
    const folder = join(root, "content/pages/guide")
    await mkdir(folder, { recursive: true })
    for (let i = 0; i < size; i++) {
      await writeFile(
        join(folder, "item" + i + ".md"),
        "# Item " + i + "\n\nUsage for item " + i + ".\n",
      )
    }
    if (!web)
      await writeFile(
        join(root, "docs.config.ts"),
        'export default { publication: { targets: ["markdown", "semantic"] } }',
      )
    for (const pass of ["first", "repeat"]) {
      const start = performance.now()
      const build = await buildSite(root)
      const ms = Math.round(performance.now() - start)
      const inventory = decodeArtifactInventory(
        await readFile(join(root, build.directory, "artifacts.json")),
      )
      const files = Object.values(inventory.files)
      console.log(
        JSON.stringify({
          size,
          web,
          pass,
          ms,
          files: files.length,
          bytes: files.reduce((n, f) => n + f.bytes, 0),
        }),
      )
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}
