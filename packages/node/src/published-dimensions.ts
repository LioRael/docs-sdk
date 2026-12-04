import { canonicalJson, editionPolicy } from "@docs-sdk-dev/core"
import { localeDimension } from "@docs-sdk-dev/reader"
import {
  createDimensionRegistry,
  dimensionDeclarationsFor,
  type Manifest,
} from "@docs-sdk-dev/reader"
import type { ProjectDefinition } from "./load-config.js"

/** Both the Web and package publishers emit the same context contract. */
export function publishDimensions(
  manifest: Manifest,
  settings: Pick<ProjectDefinition, "dimensions" | "editions" | "preferences"> & {
    dimensionDeclarations?: Manifest["dimensionDeclarations"]
  },
) {
  const { dimensions, preferences } = settings
  const policy = editionPolicy(settings.editions)
  if (dimensions || Object.keys(policy).length)
    manifest.dimensionPolicy = {
      ...policy,
      order: dimensions ?? ["version", localeDimension(policy)],
      axes: policy.axes ?? {},
    }
  if (preferences) manifest.preferences = preferences
  const declarations = [
    ...(settings.dimensionDeclarations ?? []),
    ...(manifest.dimensionDeclarations ?? []),
  ]
  if (!declarations.length) return
  const ordered = new Map(declarations.map((item) => [canonicalJson(item), item]))
  manifest.dimensionDeclarations = [...ordered.keys()].sort().map((key) => ordered.get(key)!)
  return createDimensionRegistry(
    manifest.documents,
    dimensionDeclarationsFor(manifest),
    manifest.dimensionPolicy,
  )
}
