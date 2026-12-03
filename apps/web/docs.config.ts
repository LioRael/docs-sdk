import { defineDimensions } from "@docs-sdk-dev/core"
import { defineConfig } from "@docs-sdk-dev/site/config"
import { products } from "./navigation.js"

export default defineConfig({
  dimensions: defineDimensions({
    framework: { kind: "preference", values: ["solid", "react", "next"], default: "solid" },
  }),
  site: {
    title: "Docs SDK",
    navigation: { sidebar: "auto", views: { products } },
    url: "https://docs-sdk.dev",
  },
})
