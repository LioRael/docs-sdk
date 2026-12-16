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

export function webModules(documents: readonly Document[], renderer: "solid" | "react" = "solid") {
  const projections = documents.flatMap((document) => [
    document,
    ...(document.contextVariants?.map((variant) => variant.document) ?? []),
  ])
  const artifacts = projections.flatMap(({ sections }) =>
    sections.flatMap((section) => section.artifacts),
  )
  const examples = artifacts.flatMap((artifact) => [
    ...(artifact.example ? [artifact.example] : []),
    ...(artifact.embeddedExamples ?? []),
  ])
  const variants = examples.flatMap((asset): readonly ExampleModule[] => asset.variants ?? [asset])
  const runnable = variants.filter((asset) => asset.preview?.layout !== "code")
  const components = Object.create(null) as Record<string, WebComponentModules[string]>
  for (const artifact of artifacts)
    for (const { name, module, packageModule, export: symbol, framework } of artifact.islands ?? [])
      components[name] = { module, packageModule, export: symbol, framework }
  for (const asset of runnable)
    if (asset.framework || (renderer === "react" && !asset.resource))
      components[exampleModuleKey(asset)] = {
        module: asset.controls?.source ?? asset.source,
        export: asset.controls?.export ?? asset.export,
        framework: asset.framework,
      }
  return {
    artifacts,
    components,
    examplePreviews: Object.fromEntries(
      runnable.flatMap((asset) =>
        !asset.resource &&
        asset.serverPreview !== false &&
        !asset.preview?.isolated &&
        (!asset.framework || asset.framework === "react")
          ? [[asset.controls?.source ?? asset.source, asset.framework ?? "solid"] as const]
          : [],
      ),
    ),
    examples: runnable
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
      ...new Set(projections.flatMap(({ nativeView }) => (nativeView ? [nativeView.module] : []))),
    ].sort(),
  }
}

export { islandRuntimeFile, islandRuntimeSource, isIslandFramework } from "./island-runtime.js"
