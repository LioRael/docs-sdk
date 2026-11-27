// Pause the real adapter immediately before it advances the live pointer. The parent kills this process.
import fs from "node:fs/promises"
import { syncBuiltinESMExports } from "node:module"
import { join } from "node:path"
const [directory, expected, draft] = process.argv.slice(2)
const staticSite = expected === "--site"
const pointer = join(directory, staticSite ? "dist/site" : "published")
const rename = fs.rename
fs.rename = async (from, to) => {
  if (to === pointer) {
    process.send("before-pointer")
    await new Promise(() => setInterval(() => {}, 60_000))
  }
  return rename(from, to)
}
syncBuiltinESMExports()
if (staticSite) {
  const { buildSite } = await import("../../packages/cli/dist/operations.js")
  await buildSite(directory)
} else {
  const { createFileContentStore } = await import("@docs-sdk-dev/cli/store")
  await createFileContentStore(directory).publish(expected, { guide: draft })
}
