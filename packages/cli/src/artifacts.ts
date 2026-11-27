import { createHash } from "node:crypto"
import { createReadStream } from "node:fs"
import { lstat, readFile, readdir, realpath, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { canonicalJson, DocsError } from "@docs-sdk-dev/core"
import { diffArtifacts, type ArtifactInventory } from "@docs-sdk-dev/core/reader"

export const inventoryPath = "artifacts.json"
const sha256 = (bytes: string | Uint8Array) => createHash("sha256").update(bytes).digest("hex")
const invalid = (message: string, source = inventoryPath) => new DocsError("DOCS_ARTIFACT_INTEGRITY", message, { source })

async function scan(directory: string, buildRevision: string): Promise<ArtifactInventory> {
  const files: ArtifactInventory["files"] = Object.create(null)
  const paths: string[] = []
  async function visit(prefix: string) {
    for (const entry of await readdir(join(directory, prefix), { withFileTypes: true })) {
      const path = prefix + entry.name
      if (path === inventoryPath && entry.isFile()) continue
      if (entry.isDirectory()) await visit(path + "/")
      else if (entry.isFile()) paths.push(path)
      else throw invalid("Expected a regular artifact file.", path)
    }
  }
  await visit("")
  let cursor = 0
  async function worker() {
    while (cursor < paths.length) {
      const path = paths[cursor++]!
      const digest = createHash("sha256")
      let bytes = 0
      for await (const chunk of createReadStream(join(directory, path))) {
        bytes += chunk.length
        digest.update(chunk)
      }
      files[path] = { bytes, sha256: digest.digest("hex") }
    }
  }
  await Promise.all(Array.from({ length: Math.min(paths.length, 16) }, worker))
  return { schemaVersion: 1, buildRevision, files }
}

export async function sealArtifacts(directory: string, buildRevision: string) {
  const inventory = await scan(directory, buildRevision)
  const bytes = canonicalJson(inventory) + "\n"
  await writeFile(join(directory, inventoryPath), bytes, { flag: "wx" })
  return { inventory, revision: sha256(bytes) }
}

export async function verifyArtifacts(directory: string, expectedRevision?: string) {
  directory = await realpath(directory)
  const path = join(directory, inventoryPath)
  const stat = await lstat(path).catch(error => {
    if (error.code === "ENOENT") throw new DocsError("DOCS_ARTIFACT_INVENTORY_MISSING", "No artifact inventory. Rebuild with a version that writes artifacts.json.")
    throw error
  })
  if (!stat.isFile()) throw invalid("Expected a regular artifact inventory.")
  const bytes = await readFile(path)
  const revision = sha256(bytes)
  if (expectedRevision !== undefined && revision !== expectedRevision) throw invalid("Inventory revision differs from the expected SHA-256.")
  let inventory: ArtifactInventory
  try { inventory = JSON.parse(bytes.toString("utf8")) } catch { throw invalid("Invalid artifact inventory JSON.") }
  if (inventory?.schemaVersion !== 1 || typeof inventory.buildRevision !== "string" || !inventory.files || typeof inventory.files !== "object"
    || Array.isArray(inventory.files) || !Object.values(inventory.files).every(item => item && typeof item.sha256 === "string" && /^[0-9a-f]{64}$/.test(item.sha256)
      && Number.isSafeInteger(item.bytes) && item.bytes >= 0)) throw invalid("Invalid artifact inventory schema.")
  const changes = diffArtifacts(inventory, await scan(directory, inventory.buildRevision))
  const [changed] = [...changes.added, ...changes.modified, ...changes.removed]
  if (changed !== undefined) throw invalid(`Published bytes differ from the inventory: ${changed}.`, changed)
  if (!Object.hasOwn(inventory.files, "manifest.json")) throw invalid("Missing manifest.json.")
  const manifestText = await readFile(join(directory, "manifest.json"), "utf8")
  let manifest
  try { manifest = JSON.parse(manifestText) } catch { throw invalid("Invalid manifest JSON.", "manifest.json") }
  if (manifest?.buildRevision !== inventory.buildRevision) throw invalid("Manifest and inventory name different builds.")
  return { revision, inventory }
}

export async function verifySite(root: string, options: { expectedRevision?: string; against?: string }) {
  const current = await verifyArtifacts(resolve(root, "dist/site"), options.expectedRevision)
  const baseline = options.against ? await verifyArtifacts(resolve(root, options.against)) : undefined
  return { buildRevision: current.inventory.buildRevision, inventoryRevision: current.revision,
    files: Object.keys(current.inventory.files).length, ...(baseline ? { against: baseline.revision,
      changes: diffArtifacts(baseline.inventory, current.inventory) } : {}) }
}
