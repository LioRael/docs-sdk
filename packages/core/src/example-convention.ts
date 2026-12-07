import type { ComponentDefinition } from "./components.js"
import type { DefinedExample } from "./source-reference.js"
import { DocsError } from "./model.js"
import { isSourceAssetPath } from "./source-path.js"

export function conventionExampleFile(file: string) {
  if (file.split("/").some((part) => /^[._]/.test(part))) return
  const match = /^(.*)\.(solid|react|vue|svelte|next)\.(?:jsx?|tsx?|vue|svelte)$/.exec(file)
  if (match) return { stem: match[1]!, framework: match[2]! }
}

const relativeExampleAssets = new WeakMap<
  ReadonlyMap<string, DefinedExample>,
  Map<string, DefinedExample | null>
>()

export function resolveExampleAsset(
  assets: ComponentDefinition["exampleAssets"],
  ref: string,
  location: { source: string; section?: string; line?: number },
) {
  if (!assets || !ref.startsWith("./")) return assets?.get(ref)
  const { source } = location
  const relative = ref.slice(2)
  if (!isSourceAssetPath(source) || !isSourceAssetPath(relative)) return
  const path = source.slice(0, source.lastIndexOf("/") + 1) + relative
  let bySource = relativeExampleAssets.get(assets)
  if (!bySource) {
    bySource = new Map()
    for (const asset of assets.values()) {
      const files = (asset.example.variants ?? [asset.example]).map((module) =>
        conventionExampleFile(module.source),
      )
      const logicalStems = new Set(
        files.map((file) =>
          file?.stem
            .split("/")
            .filter((part) => !part.startsWith("@"))
            .join("/"),
        ),
      )
      for (const file of files) {
        if (!file) continue
        const existing = bySource.get(file.stem)
        const sameOwner = logicalStems.size === 1 && (existing === undefined || existing === asset)
        bySource.set(file.stem, sameOwner ? asset : null)
      }
    }
    relativeExampleAssets.set(assets, bySource)
  }
  const result = bySource.get(path)
  if (result === null)
    throw new DocsError(
      "DOCS_EXAMPLE_AMBIGUOUS",
      "Several registered example sources match " + ref + ". Choose an explicit ID.",
      location,
    )
  return result
}
