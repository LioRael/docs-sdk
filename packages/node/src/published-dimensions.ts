import { canonicalJson, editionPolicy } from "@docs-sdk-dev/core"
import { localeDimension } from "@docs-sdk-dev/reader"
import { createDimensionRegistry, type Manifest } from "@docs-sdk-dev/reader"
import type { ProjectDefinition } from "./load-config.js"

/** Both the Web and package publishers emit the same context contract. */
export function publishDimensions(
  manifest: Manifest,
  settings: Pick<ProjectDefinition, "dimensions" | "editions"> & {
    dimensionDeclarations?: Manifest["dimensionDeclarations"]
  },
) {
  const { dimensions } = settings
  const policy = editionPolicy(settings.editions)
  if (dimensions || Object.keys(policy).length)
    manifest.dimensionPolicy = {
      ...policy,
      order: dimensions ?? ["version", localeDimension(policy)],
      axes: policy.axes ?? {},
    }
  const declarations = [
    ...(settings.dimensionDeclarations ?? []),
    ...(manifest.dimensionDeclarations ?? []),
  ]
  if (
    !declarations.length &&
    !manifest.dimensionPolicy &&
    !manifest.documents.some(
      ({ identity, when }) => when || Object.keys(identity.dimensions).length,
    )
  )
    return
  const ordered = new Map(declarations.map((item) => [canonicalJson(item), item]))
  if (ordered.size)
    manifest.dimensionDeclarations = [...ordered.keys()].sort().map((key) => ordered.get(key)!)
  const registry = createDimensionRegistry(
    manifest.documents,
    manifest.dimensionDeclarations,
    manifest.dimensionPolicy,
  )
  manifest.dimensionGraph = registry.graph
  return declarations.length || manifest.dimensionPolicy ? registry : undefined
}

/** Each navigation-derived dimension uses the document's first published placement. */
export function publishDimensionPlacements(
  manifest: Pick<Manifest, "navigationViews" | "dimensionPlacements"> & {
    documents: readonly Pick<Manifest["documents"][number], "key" | "route">[]
  },
  sources: ProjectDefinition["derivedDimensionSources"],
  views = manifest.navigationViews,
) {
  if (!sources || !views) return
  const placements: Record<string, Record<string, string>> = {}
  const documents = new Map(manifest.documents.map((page) => [page.key, page]))
  for (const [name, source] of Object.entries(sources)) {
    for (const view of views) {
      if (view.name !== source.id) continue
      function visit(nodes: typeof view.nodes, placement?: string) {
        for (const node of nodes) {
          const current = node.kind === source.role && node.children ? node.id : placement
          const page = node.document && documents.get(node.document)
          if (current && page) {
            const context = (placements[page.route] ??= {})
            Object.setPrototypeOf(context, null)
            context[name] ??= current
          }
          if (node.children) visit(node.children, current)
        }
      }
      visit(view.nodes)
    }
  }
  if (Object.keys(placements).length) manifest.dimensionPlacements = placements
}
