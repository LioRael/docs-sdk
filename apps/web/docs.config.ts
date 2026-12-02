import { defineDimensions } from "@docs-sdk-dev/core"
import { defineConfig } from "@docs-sdk-dev/site/config"
import { promptContext } from "./content/templates/quick-start.template.ts"
import { referenceCollections } from "./reference.ts"
import { redirects } from "./redirects.ts"

export default defineConfig({
  dimensions: defineDimensions({ framework: { kind: "preference", values: ["solid", "react", "next"], default: "solid" } }),
  site: {
    title: "Docs SDK",
    url: "https://docs-sdk.dev",
    context: promptContext,
  },
  redirects,
  collections: () => referenceCollections(),
})
