import type { Document } from "@docs-sdk-dev/core"
import type { SitePageRenderInput, SiteStyleFeature } from "@docs-sdk-dev/node/internal/site-build"
import { planIslands } from "./island-plan.ts"

export function planPageResources(
  document: Pick<Document, "sections" | "identity">,
  assets: SitePageRenderInput["assets"],
  options: {
    native?: { module: string; interactive?: boolean }
    customRenderers: boolean
    restricted: boolean
    inlineExamples: boolean
  },
) {
  const features = new Set<SiteStyleFeature>()
  const availableFeatures = Object.values(assets.featureStyles ?? {})
  const customFeatures = availableFeatures.filter((feature) => feature !== "code-lines")
  let diagram = false
  if (options.native || options.customRenderers)
    for (const feature of customFeatures) features.add(feature)
  if (availableFeatures.length || assets.diagramScript)
    for (const { artifacts } of document.sections) {
      for (const artifact of artifacts) {
        if (artifact.islands?.length || artifact.example || artifact.embeddedExamples?.length)
          for (const feature of customFeatures) features.add(feature)
        if (artifact.html.includes("data-docs-decorated-code")) features.add("code-lines")
        if (
          artifact.codeAnnotations ||
          (assets.compileCode !== false && artifact.html.includes("<pre data-docs-twoslash"))
        )
          features.add("twoslash")
        if (artifact.html.includes(" data-docs-image-zoom")) features.add("image-zoom")
        if (artifact.html.includes(" data-docs-page-actions")) features.add("page-actions")
        if (artifact.html.includes(" data-docs-ask-ai")) features.add("ask-ai")
        if (
          /\sdata-docs-(?:api-endpoint|callout|cards|steps|table|type-table)(?:[\s=>])/.test(
            artifact.html,
          )
        )
          features.add("document-components")
        if (assets.diagramScript && artifact.html.includes('<pre><code class="language-mermaid">'))
          diagram = true
      }
    }

  return {
    styles: assets.styles.flatMap((href) => {
      const feature = assets.featureStyles?.[href]
      const enabled =
        feature === "theme"
          ? !features.has("document-components")
          : !feature || features.has(feature)
      return enabled ? [{ href, feature }] : []
    }),
    nativeStyles: options.native ? assets.nativeStyles?.[options.native.module] : undefined,
    nativeScript: options.native?.interactive ? assets.nativeScript : undefined,
    script: assets.script,
    diagramScript: assets.script && diagram ? assets.diagramScript : undefined,
    islands:
      assets.script && !options.restricted && assets.islandResources
        ? planIslands(document, assets.islandResources, options.inlineExamples)
        : undefined,
  }
}
