/** The SHA-256 of the exact published bytes of every file except the inventory itself. */
export interface ArtifactInventory {
  schemaVersion: 1
  buildRevision: string
  files: Record<string, { sha256: string; bytes: number }>
}

/** Stable paths, including assets only one publication contains. */
export function diffArtifacts(before: ArtifactInventory, after: ArtifactInventory) {
  const added: string[] = [], modified: string[] = [], removed: string[] = []
  for (const path of [...new Set([...Object.keys(before.files), ...Object.keys(after.files)])].sort()) {
    if (!Object.hasOwn(before.files, path)) added.push(path)
    else if (!Object.hasOwn(after.files, path)) removed.push(path)
    else if (before.files[path]!.sha256 !== after.files[path]!.sha256 || before.files[path]!.bytes !== after.files[path]!.bytes) modified.push(path)
  }
  return { added, modified, removed }
}
