declare module "virtual:docs/publication" {
  const publication: import("@docs-sdk-dev/node/publication").WebPublication
  export default publication
}

declare module "virtual:docs/manifest" {
  const manifest: import("@docs-sdk-dev/reader").Manifest
  export default manifest
}

declare module "virtual:docs/modules" {
  type Loader = () => Promise<Record<string, unknown>>
  export const components: Readonly<
    Record<
      string,
      {
        load: () => Promise<unknown>
        framework?: import("@docs-sdk-dev/core").ComponentFramework
      }
    >
  >
  export const islands: Readonly<Record<string, import("@docs-sdk-dev/web/islands").IslandLoader>>
  export const examples: Readonly<Record<string, Loader>>
  export const exampleSources: Readonly<Record<string, () => Promise<{ default: string }>>>
  export const nativeViews: Readonly<Record<string, Loader>>
}
