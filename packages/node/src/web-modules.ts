import { exampleModuleKey, type Document, type ExampleModule } from "@docs-sdk-dev/core"

/** Public browser modules declared by a compiled Web publication. */
export type WebComponentModules = Readonly<
  Record<
    string,
    {
      module: string
      packageModule?: true
      export?: string
      framework?: "react" | "vue" | "svelte"
    }
  >
>

export function webModules(documents: readonly Document[]) {
  const examples = documents.flatMap((document) =>
    document.sections.flatMap((section) =>
      section.artifacts.flatMap((artifact) => [
        ...(artifact.example ? [artifact.example] : []),
        ...(artifact.embeddedExamples ?? []),
      ]),
    ),
  )
  const variants = examples.flatMap((asset): readonly ExampleModule[] => asset.variants ?? [asset])
  const components: Record<string, WebComponentModules[string]> = Object.create(null)
  for (const document of documents)
    for (const section of document.sections)
      for (const artifact of section.artifacts)
        for (const { name, module, packageModule, export: symbol, framework } of artifact.islands ??
          [])
          components[name] = { module, packageModule, export: symbol, framework }
  for (const asset of variants)
    if (asset.framework)
      components[exampleModuleKey(asset)] = {
        module: asset.controls?.source ?? asset.source,
        export: asset.controls?.export ?? asset.export,
        framework: asset.framework,
      }
  return {
    components,
    examplePreviews: Object.fromEntries(
      variants.flatMap((asset) =>
        !asset.resource &&
        asset.serverPreview !== false &&
        (!asset.framework || asset.framework === "react")
          ? [[asset.controls?.source ?? asset.source, asset.framework ?? "solid"] as const]
          : [],
      ),
    ),
    examples: variants
      .filter((asset) => !asset.framework && !asset.resource)
      .flatMap((asset) => [asset.source, ...(asset.controls ? [asset.controls.source] : [])]),
    exampleSources: examples.flatMap((asset) =>
      asset.variants
        ? asset.variants
            .filter((variant) => !variant.resource)
            .flatMap((variant) => variant.files ?? [variant.source])
        : asset.resource
          ? []
          : (asset.files ?? []),
    ),
    nativeViews: [
      ...new Set(documents.flatMap(({ nativeView }) => (nativeView ? [nativeView.module] : []))),
    ].sort(),
  }
}

export { islandRuntimeFile, islandRuntimeSource, isIslandFramework } from "./island-runtime.js"
