import { defineDimensions } from "@docs-sdk-dev/core"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  dimensions: defineDimensions({
    framework: { kind: "preference", values: ["solid", "react", "next"], default: "solid" },
  }),
  site: {
    title: "Docs SDK",
    url: "https://docs-sdk.dev",
  },
})
