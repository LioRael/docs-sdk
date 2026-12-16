import { createHash } from "node:crypto"
import { createReadStream } from "node:fs"
import { lstat, open, readFile, readdir, realpath, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { digest as sha256 } from "./digest.js"
import { canonicalJson, DocsError } from "@docs-sdk-dev/core"
import { type Manifest } from "@docs-sdk-dev/reader"
import {
  decodeArtifactInventory,
  diffArtifacts,
  isPublicationPath,
  type ArtifactInventory,
} from "@docs-sdk-dev/reader"

export const inventoryPath = "artifacts.json"
export { digest } from "./digest.js"
const invalid = (message: string, source = inventoryPath) =>
  new DocsError("DOCS_ARTIFACT_INTEGRITY", message, { source })

/** Publication order determines document navigation, including the default edition order. */
export function documentOrderDiffers(
  before: readonly { key: string }[],
  after: readonly { key: string }[],
) {
  return (
    before.length !== after.length ||
    after.some((document, position) => document.key !== before[position]!.key)
  )
}

export async function readArtifactRange(
  directory: string,
  path: string,
  offset: number,
  length: number,
  expected?: ArtifactInventory["files"][string],
) {
  const filename = resolve(directory, path)
  if (!expected) {
    const file = await open(filename, "r")
    try {
      const bytes = Buffer.alloc(length)
      let total = 0
      while (total < length) {
        const { bytesRead } = await file.read(bytes, total, length - total, offset + total)
        if (!bytesRead) break
        total += bytesRead
      }
      return bytes.subarray(0, total)
    } finally {
      await file.close()
    }
  }

  const selected = Buffer.alloc(Math.min(length, Math.max(0, expected.bytes - offset)))
  const hash = createHash("sha256")
  const mismatch = () => invalid("Artifact bytes differ from the pinned publication.", path)
  let position = 0
  for await (const chunk of createReadStream(filename) as AsyncIterable<Buffer>) {
    const end = position + chunk.length
    if (end > expected.bytes) throw mismatch()
    hash.update(chunk)
    const start = Math.max(position, offset)
    const stop = Math.min(end, offset + selected.length)
    if (start < stop) chunk.copy(selected, start - offset, start - position, stop - position)
    position = end
  }
  if (position !== expected.bytes || hash.digest("hex") !== expected.sha256) throw mismatch()
  return selected
}

async function scan(directory: string, buildRevision: string, captureManifest = false) {
  const files = Object.create(null) as ArtifactInventory["files"]
  const paths: string[] = []
  const directories = [""]
  async function visit(prefix: string) {
    for (const entry of await readdir(join(directory, prefix), { withFileTypes: true })) {
      const path = prefix + entry.name
      if (!isPublicationPath(path))
        throw invalid("Expected a relative publication artifact path.", path)
      if (path === inventoryPath && entry.isFile()) continue
      if (entry.isDirectory()) directories.push(path + "/")
      else if (entry.isFile()) paths.push(path)
      else throw invalid("Expected a regular artifact file.", path)
    }
  }
  // Static pages have many small sibling directories. List a bounded batch rather than serializing each syscall.
  let listed = 0
  while (listed < directories.length) {
    const batch = directories.slice(listed, listed + 16)
    listed += batch.length
    await Promise.all(batch.map(visit))
  }
  let manifestBytes: Buffer | undefined
  let cursor = 0
  async function worker() {
    const buffer = Buffer.allocUnsafe(64 * 1024)
    while (cursor < paths.length) {
      const path = paths[cursor++]!
      if (captureManifest && path === "manifest.json") {
        // Keep the exact manifest bytes accounted for by the inventory, for subsequent parsing.
        manifestBytes = await readFile(join(directory, path))
        files[path] = { bytes: manifestBytes.byteLength, sha256: sha256(manifestBytes) }
        continue
      }
      const digest = createHash("sha256")
      let bytes = 0
      const file = await open(join(directory, path), "r")
      try {
        for (;;) {
          const { bytesRead } = await file.read(buffer)
          if (!bytesRead) break
          bytes += bytesRead
          digest.update(buffer.subarray(0, bytesRead))
        }
      } finally {
        await file.close()
      }
      files[path] = { bytes, sha256: digest.digest("hex") }
    }
  }
  await Promise.all(Array.from({ length: Math.min(paths.length, 16) }, worker))
  const inventory: ArtifactInventory = { schemaVersion: 1, buildRevision, files }
  return { inventory, manifestBytes }
}

export async function sealArtifacts(directory: string, buildRevision: string) {
  const { inventory } = await scan(directory, buildRevision)
  const bytes = canonicalJson(inventory) + "\n"
  await writeFile(join(directory, inventoryPath), bytes, { flag: "wx" })
  return { inventory, revision: sha256(bytes) }
}

export async function verifyArtifacts(directory: string, expectedRevision?: string) {
  directory = await realpath(directory)
  const path = join(directory, inventoryPath)
  const stat = await lstat(path).catch((error) => {
    if (error.code === "ENOENT")
      throw new DocsError(
        "DOCS_ARTIFACT_INVENTORY_MISSING",
        "No artifact inventory. Rebuild with a version that writes artifacts.json.",
      )
    throw error
  })
  if (!stat.isFile()) throw invalid("Expected a regular artifact inventory.")
  const bytes = await readFile(path)
  const revision = sha256(bytes)
  if (expectedRevision !== undefined && revision !== expectedRevision)
    throw invalid("Inventory revision differs from the expected SHA-256.")
  const inventory = decodeArtifactInventory(bytes)
  const scanned = await scan(directory, inventory.buildRevision, true)
  const changes = diffArtifacts(inventory, scanned.inventory)
  const [changed] = [...changes.added, ...changes.modified, ...changes.removed]
  if (changed !== undefined)
    throw invalid(`Published bytes differ from the inventory: ${changed}.`, changed)
  if (!scanned.manifestBytes) throw invalid("Missing manifest.json.")
  let manifest: Manifest | null
  try {
    manifest = JSON.parse(scanned.manifestBytes.toString("utf8")) as Manifest | null
  } catch {
    throw invalid("Invalid manifest JSON.", "manifest.json")
  }
  if (manifest?.buildRevision !== inventory.buildRevision)
    throw invalid("Manifest and inventory name different builds.")
  return { revision, inventory, snapshot: manifest.snapshot }
}

export async function verifySite(
  root: string,
  options: { expectedRevision?: string; against?: string },
) {
  const current = await verifyArtifacts(resolve(root, "dist/site"), options.expectedRevision)
  const baseline = options.against
    ? await verifyArtifacts(resolve(root, options.against))
    : undefined
  return {
    buildRevision: current.inventory.buildRevision,
    inventoryRevision: current.revision,
    files: Object.keys(current.inventory.files).length,
    ...(baseline
      ? {
          against: baseline.revision,
          changes: diffArtifacts(baseline.inventory, current.inventory),
        }
      : {}),
  }
}
