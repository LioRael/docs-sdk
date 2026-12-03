import { createElement } from "react"
import { IslandHead } from "./island-head.js"
import { selectIslandPreloads, type IslandPreloadBudget } from "@docs-sdk-dev/web/island-plan"
import { type IslandResource } from "@docs-sdk-dev/web/islands"

/** Hosts supply candidates from the public, resolved page in reading order. */
export function IslandResourceHints({
  candidates,
  budget,
}: {
  candidates: Iterable<IslandResource>
  budget?: Partial<IslandPreloadBudget>
}) {
  const files = selectIslandPreloads(candidates, budget)
  return files.length ? createElement(IslandHead, { files }) : null
}

export { resourcePreviewCandidates as eagerResourcePreviews } from "@docs-sdk-dev/web/resource-preview"
