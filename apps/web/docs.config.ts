import { defineDimensions } from "@docs-sdk-dev/core"
import { defineConfig } from "@docs-sdk-dev/site/config"
import { zhCN } from "./localization.js"
import { products } from "./navigation.js"

export default defineConfig({
  dimensions: defineDimensions({
    locale: {
      values: ["en", "zh-CN"],
      default: "en",
      presentation: { regions: ["header"] },
    },
    framework: { kind: "preference", values: ["solid", "react", "next"], default: "solid" },
  }),
  urls: { editions: "values", omitDefaults: true },
  site: {
    labels: { "zh-CN": zhCN },
    title: "Docs SDK",
    navigation: { sidebar: "auto", views: { products } },
    url: "https://docs-sdk.dev",
    githubUrl: "https://github.com/LioRael/docs-sdk",
  },
})
