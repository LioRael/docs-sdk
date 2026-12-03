import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { cpus } from "node:os"
import { resolve } from "node:path"
import { openPinnedReader } from "@docs-sdk-dev/reader"

// Run once per fresh Node process. Supply the inventory pin as a consumer would.
const [directory, pin] = process.argv.slice(2)
if (!directory || !/^[a-f0-9]{64}$/.test(pin ?? "")) {
  throw new Error(
    "Usage: node scripts/bench-pinned-snapshot.mjs <site-directory> <inventory-sha256>",
  )
}
const paths = []
let bytesRead = 0
const before = process.memoryUsage()
const start = performance.now()
const reader = await openPinnedReader(pin, {
  async readBytes(path) {
    const bytes = await readFile(resolve(directory, path))
    paths.push(path)
    bytesRead += bytes.length
    return bytes
  },
  sha256(bytes) {
    return createHash("sha256").update(bytes).digest("hex")
  },
})
const openMs = performance.now() - start
const after = process.memoryUsage()
console.log(
  JSON.stringify({
    node: process.version,
    cpu: cpus()[0]?.model,
    pin,
    documents: reader.manifest.documents.length,
    openMs: Number(openMs.toFixed(2)),
    heapDeltaBytes: after.heapUsed - before.heapUsed,
    rssDeltaBytes: after.rss - before.rss,
    bytesRead,
    paths,
  }),
)
