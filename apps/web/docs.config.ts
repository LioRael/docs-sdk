import { defineDimensions } from "@docs-sdk-dev/core"
import { defineConfig } from "@docs-sdk-dev/site/config"
import { products } from "./navigation.js"

export default defineConfig({
  dimensions: defineDimensions({
    product: {
      kind: "preference",
      values: ["products/site", "products/framework", "products/sdk"],
      default: "products/site",
      url: false,
      persistence: "local",
    },
    framework: {
      kind: "preference",
      values: ["solid", "react", "next"],
      default: "solid",
      persistence: "local",
    },
  }),
  site: {
    title: "Docs SDK",
    persistenceId: "dev.docs-sdk",
    navigation: { sidebar: "auto", views: { products } },
    url: "https://docs-sdk.dev",
  },
})
