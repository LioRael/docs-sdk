// Pause at the live pointer rename so the parent can terminate a real writer.
import fs from "node:fs/promises"
import { syncBuiltinESMExports } from "node:module"
import { join } from "node:path"
const [directory, expected, draft] = process.argv.slice(2)
const rollback = expected === "--rollback"
const staticSite = expected === "--site" || rollback
const pointer = join(directory, staticSite ? "dist/site" : "published")
const rename = fs.rename
fs.rename = async (from, to) => {
  if (to === pointer) {
    if (rollback) await rename(from, to)
    process.send(rollback ? "after-pointer" : "before-pointer")
    await new Promise(() => setInterval(() => {}, 60_000))
  }
  return rename(from, to)
}
syncBuiltinESMExports()
if (rollback) {
  const { rollbackPublication } = await import("../../packages/node/dist/publications.js")
  await rollbackPublication(directory, JSON.parse(draft))
} else if (staticSite) {
  const { buildSite } = await import("../../packages/cli/dist/operations.js")
  await buildSite(directory)
} else {
  const { createFileContentStore } = await import("@docs-sdk-dev/cli/store")
  await createFileContentStore(directory).publish(expected, { guide: draft })
}
