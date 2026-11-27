// Pause the real adapter immediately before it advances the live pointer. The parent kills this process.
import fs from "node:fs/promises"
import { syncBuiltinESMExports } from "node:module"
import { basename } from "node:path"
const rename = fs.rename
fs.rename = async (from, to) => {
  if (basename(to) === "published") {
    process.send("before-pointer")
    await new Promise(() => setInterval(() => {}, 60_000))
  }
  return rename(from, to)
}
syncBuiltinESMExports()
const { createFileContentStore } = await import("@docs-sdk-dev/cli/store")
const [directory, expected, draft] = process.argv.slice(2)
await createFileContentStore(directory).publish(expected, { guide: draft })
