import { preload, preloadModule } from "react-dom"
import { selectIslandPreloads, type IslandPreloadBudget, type IslandResource } from "@docs-sdk-dev/web/islands"

/** Hosts supply candidates from the public, resolved page in reading order. */
export function IslandResourceHints({ candidates, budget }: { candidates: Iterable<IslandResource>; budget?: Partial<IslandPreloadBudget> }) {
  for (const file of selectIslandPreloads(candidates, budget)) {
    if (file.kind === "module") preloadModule(file.href, { as: "script", crossOrigin: file.credentials ?? "anonymous" })
    else preload(file.href, { as: "style", crossOrigin: file.credentials, fetchPriority: "low" })
  }
  return null
}

export { resourcePreviewCandidates as eagerResourcePreviews } from "@docs-sdk-dev/web/resource-preview"
