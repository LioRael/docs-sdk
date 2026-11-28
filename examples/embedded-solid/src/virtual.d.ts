declare module "virtual:product-help" {
  const index: Parameters<typeof import("@docs-sdk-dev/core/reader").createSemanticReader>[0]
  export default index
}
