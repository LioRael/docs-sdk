import { DocsError } from "./model.js"

const decoder = new TextDecoder(undefined, { fatal: true })
export const decodePublicationText = (bytes: Uint8Array) => decoder.decode(bytes)

export function artifactIntegrity(message: string, source = "artifacts.json") {
  return new DocsError("DOCS_ARTIFACT_INTEGRITY", message, { source })
}

/** The SHA-256 of the exact published bytes of every file except the inventory itself. */
export interface ArtifactInventory {
  schemaVersion: 1
  buildRevision: string
  files: Record<string, { sha256: string; bytes: number }>
}

/** Raw publication filenames are relative to one host-owned directory. URL hosts encode the individual segments. */
export function isPublicationPath(path: string) {
  return (
    typeof path === "string" &&
    path === path.trimStart() &&
    !/[\\:\x00-\x1f]|%(?:25|2e|2f|5c)/i.test(path) &&
    path.split("/").every((part) => !!part && part !== "." && part !== "..")
  )
}

/** Stable paths, including assets only one publication contains. */
export function diffArtifacts(before: ArtifactInventory, after: ArtifactInventory) {
  const added: string[] = [],
    modified: string[] = [],
    removed: string[] = []
  for (const path of [
    ...new Set([...Object.keys(before.files), ...Object.keys(after.files)]),
  ].sort()) {
    if (!Object.hasOwn(before.files, path)) added.push(path)
    else if (!Object.hasOwn(after.files, path)) removed.push(path)
    else if (
      before.files[path]!.sha256 !== after.files[path]!.sha256 ||
      before.files[path]!.bytes !== after.files[path]!.bytes
    )
      modified.push(path)
  }
  return { added, modified, removed }
}

/** Decode the v1 inventory used by both complete-directory verification and on-demand reads. */
export function decodeArtifactInventory(bytes: Uint8Array): ArtifactInventory {
  let inventory: ArtifactInventory
  try {
    inventory = JSON.parse(decodePublicationText(bytes)) as ArtifactInventory
  } catch {
    throw artifactIntegrity("Invalid artifact inventory JSON.")
  }
  if (
    inventory?.schemaVersion !== 1 ||
    typeof inventory.buildRevision !== "string" ||
    !inventory.files ||
    typeof inventory.files !== "object" ||
    Array.isArray(inventory.files) ||
    Object.hasOwn(inventory.files, "artifacts.json") ||
    !Object.entries(inventory.files).every(
      ([path, item]) =>
        isPublicationPath(path) &&
        item &&
        typeof item.sha256 === "string" &&
        /^[0-9a-f]{64}$/.test(item.sha256) &&
        Number.isSafeInteger(item.bytes) &&
        item.bytes >= 0,
    )
  )
    throw artifactIntegrity("Invalid artifact inventory schema.")
  return inventory
}
