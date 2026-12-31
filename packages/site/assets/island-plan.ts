import { resourcePreviewPlan } from "@docs-sdk-dev/web/resource-preview"
import { exampleModuleKey, type Document } from "@docs-sdk-dev/core"
import { selectedPageExample } from "@docs-sdk-dev/web/page-resource-plan"
import { selectIslandPreloads } from "@docs-sdk-dev/web/island-plan"
import {
  type IslandResource,
  type IslandResourceFile,
  createIslandPreloader,
} from "@docs-sdk-dev/web/islands"
import type { SitePageRenderInput } from "@docs-sdk-dev/node/internal/site-build"

export { createIslandPreloader }

type SiteResources = NonNullable<SitePageRenderInput["assets"]["islandResources"]>

interface PageResourceManifest {
  revision: string
  files: IslandResourceFile[]
  components: Record<string, number[]>
  examples: Record<string, number[]>
}

function compactResources(
  revision: string,
  components: SiteResources["components"],
  examples: SiteResources["examples"],
): PageResourceManifest {
  const files: IslandResourceFile[] = []
  const known = new Map<string, number>()
  const index = (resource: IslandResource) =>
    resource.files.map((file) => {
      const key = JSON.stringify([file.href, file.kind, file.credentials])
      const existing = known.get(key)
      if (existing !== undefined) return existing
      const next = files.push(file) - 1
      known.set(key, next)
      return next
    })
  const entries = (resources: Record<string, IslandResource>) =>
    Object.fromEntries(Object.entries(resources).map(([name, resource]) => [name, index(resource)]))
  return { revision, files, components: entries(components), examples: entries(examples) }
}

export interface IslandScheduling {
  resources: SiteResources
  preloader: ReturnType<typeof createIslandPreloader>
}

export function planIslands(
  document: Pick<Document, "sections" | "identity">,
  resources: SiteResources,
  inlineExamples: boolean,
) {
  const components = Object.create(null) as SiteResources["components"]
  const examples = Object.create(null) as SiteResources["examples"]
  const candidates: IslandResource[] = []
  let precedingText = 0

  function include(
    blank: Record<string, IslandResource>,
    inventory: Record<string, IslandResource>,
    key: string,
    early: boolean,
  ) {
    if (!Object.hasOwn(inventory, key)) return
    const resource = inventory[key]!
    blank[key] = resource
    if (early) candidates.push(resource)
  }

  for (const section of document.sections)
    for (const artifact of section.artifacts) {
      // Render order and amount of preceding text are a conservative screen-position estimate.
      const nearStart = (offset?: number) =>
        precedingText + (offset ?? artifact.markdown.length) < 800
      const ordered = [...(artifact.islands ?? [])].sort(
        (left, right) => (left.offset ?? Infinity) - (right.offset ?? Infinity),
      )
      for (const island of ordered) {
        const early =
          island.preload === "eager" ||
          ((!island.preload || island.preload === "auto") &&
            (island.activation === "eager" ||
              island.activation === "immediate" ||
              (nearStart(island.offset) &&
                (!island.activation || island.activation === "visible"))))
        include(components, resources.components, island.name, early)
      }
      for (const example of [
        ...(artifact.embeddedExamples ?? []),
        ...(artifact.example ? [artifact.example] : []),
      ]) {
        const variants = example.variants ?? [example]
        const active = selectedPageExample(example, document.identity.dimensions)
        for (const variant of variants) {
          if (variant.preview?.layout === "code") continue
          const early =
            variant === active &&
            (variant.preload === "eager" ||
              ((!variant.preload || variant.preload === "auto") &&
                nearStart(example.offset) &&
                (inlineExamples ||
                  !!variant.resource ||
                  (!!variant.framework && !variant.controls))))
          if (variant.resource) {
            const preview =
              early &&
              resourcePreviewPlan(variant.resource, (path) =>
                path.split("/").map(encodeURIComponent).join("/"),
              )
            if (preview) candidates.push(preview)
          } else if (variant.framework)
            include(components, resources.components, exampleModuleKey(variant), early)
          else
            include(examples, resources.examples, variant.controls?.source ?? variant.source, early)
        }
      }
      precedingText += artifact.markdown.length
    }
  return {
    resources:
      Object.keys(components).length || Object.keys(examples).length
        ? compactResources(resources.revision, components, examples)
        : undefined,
    hints: selectIslandPreloads(candidates),
  }
}

/** Build paths remain mount-relative in the page plan and are resolved by each delivery. */
export function mountedIslandResource(root: string, resource: IslandResource): IslandResource {
  const base = root.replace(/\/$/, "")
  return {
    ...resource,
    files: resource.files.map((file) => ({ ...file, href: base + "/" + file.href })),
  }
}

export function readIslandResources(document: globalThis.Document): SiteResources | undefined {
  const json = document.head.querySelector("[data-docs-island-resources]")?.textContent
  if (!json) return
  const { revision, files, components, examples } = JSON.parse(json) as PageResourceManifest
  const expand = (entries: Record<string, number[]>) =>
    Object.fromEntries(
      Object.entries(entries).map(([id, indexes]) => [
        id,
        { revision, files: indexes.map((index) => files[index]!) },
      ]),
    )
  return { revision, components: expand(components), examples: expand(examples) }
}
