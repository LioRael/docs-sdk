import { defineDimensions } from "@docs-sdk-dev/core"
import { defineConfig } from "@docs-sdk-dev/site/config"
import { referenceCollections } from "./content/reference-collections.ts"
import { contracts, readingDimensions, redirects, site } from "./content/settings.ts"

export default defineConfig({
  dimensions: readingDimensions,
  scopes: {
    components: {
      dimensions: defineDimensions({
        locale: { values: ["en", "fr"], default: "en", fallback: "en" },
      }),
    },
  },
  site,
  contracts,
  redirects: [
    ...redirects,
    { from: "/components/", to: "/components/version/v1/locale/en/disclosure/" },
  ],
  collections: (read) => Object.values(referenceCollections(read)),
})
