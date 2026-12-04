import { defineDimensions, fromNavigation } from "@docs-sdk-dev/core"
import { defineConfig } from "@docs-sdk-dev/site/config"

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
      values: fromNavigation("products", { role: "product" }),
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
    title: "Docs SDK",
    persistenceId: "dev.docs-sdk",
    navigation: { sidebar: "auto" },
    url: "https://docs-sdk.dev",
    githubUrl: "https://github.com/LioRael/docs-sdk",
  },
})
