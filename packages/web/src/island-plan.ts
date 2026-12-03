import type { IslandResource, IslandResourceFile } from "@docs-sdk-dev/core"

export interface IslandPreloadBudget {
  bytes: number
  requests: number
  concurrency: number
}

export const defaultIslandPreloadBudget: IslandPreloadBudget = {
  bytes: 192 * 1024,
  requests: 12,
  concurrency: 4,
}
export const estimatedIslandFileBytes = (file: IslandResourceFile) =>
  Number.isFinite(file.bytes) && file.bytes! >= 0 ? file.bytes! : 48 * 1024
export const islandFileKey = (file: IslandResourceFile, href = file.href) =>
  JSON.stringify([file.kind, file.credentials ?? (file.kind === "module" ? "anonymous" : ""), href])

/** Choose complete, deduplicated candidates in document order within the host's head budget. */
export function selectIslandPreloads(
  candidates: Iterable<IslandResource>,
  budget?: Partial<IslandPreloadBudget>,
) {
  const limits = { ...defaultIslandPreloadBudget, ...budget }
  const selected = new Map<string, IslandResourceFile>()
  let bytes = 0
  for (const resource of candidates) {
    const files = new Map(resource.files.map((file) => [islandFileKey(file), file]))
    for (const key of files.keys()) if (selected.has(key)) files.delete(key)
    const additional = [...files.values()].reduce(
      (total, file) => total + estimatedIslandFileBytes(file),
      0,
    )
    if (bytes + additional > limits.bytes || selected.size + files.size > limits.requests) continue
    for (const [key, file] of files) selected.set(key, file)
    bytes += additional
  }
  return [...selected.values()]
}
