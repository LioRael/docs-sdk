import { defineDimensions } from "@docs-sdk-dev/core"
import { defineConfig } from "@docs-sdk-dev/site/config"
import { zhCN } from "./localization.js"
import { products } from "./navigation.js"

export default defineConfig({
  dimensions: defineDimensions({
    locale: {
      values: ["en", "zh-CN"],
      default: "en",
      persistence: { adapter: "local", sync: true },
      presentation: { regions: ["header"] },
    },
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
  urls: { editions: "values", omitDefaults: true },
  site: {
    labels: { "zh-CN": zhCN },
    title: "Docs SDK",
    persistenceId: "dev.docs-sdk",
    navigation: { sidebar: "auto", views: { products } },
    url: "https://docs-sdk.dev",
    githubUrl: "https://github.com/LioRael/docs-sdk",
  },
})
