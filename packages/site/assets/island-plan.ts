import { resourcePreviewPlan } from "@docs-sdk-dev/web/resource-preview"
import { exampleModuleKey, type Document } from "@docs-sdk-dev/core"
import { resolveContext } from "@docs-sdk-dev/core/document-reader"
import { selectIslandPreloads } from "@docs-sdk-dev/web/island-plan"
import {
  type IslandResource,
  type IslandResourceFile,
  type createIslandPreloader,
} from "@docs-sdk-dev/web/islands"
import type { SitePageRenderInput } from "@docs-sdk-dev/node/internal/web-adapter"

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
  const components: SiteResources["components"] = Object.create(null)
  const examples: SiteResources["examples"] = Object.create(null)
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
        const locked = example.contextScope?.locked ?? []
        const fixedContext = {
          ...document.identity.dimensions,
          ...Object.fromEntries(
            locked.flatMap((key) => {
              const value = example.contextScope?.values[key]
              return value === undefined ? [] : [[key, value]]
            }),
          ),
        }
        const variants = example.variants ?? [example]
        const dimensions = new Set(
          variants.flatMap((variant) => Object.keys(variant.context ?? {})),
        )
        const initial =
          example.variants &&
          [...dimensions].every((key) => Object.hasOwn(fixedContext, key)) &&
          resolveContext(example.variants, fixedContext)
        const active = example.variants
          ? initial && initial.status === "exact" && initial.value
          : Object.entries(example.context ?? {}).every(
              ([key, value]) => fixedContext[key] === value,
            ) && example
        for (const variant of variants) {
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
