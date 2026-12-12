import { designSystemDocs } from "@docs-sdk-dev/core/sources"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  site: { title: "Design token reference" },
  collections: [designSystemDocs({ title: "Site design tokens" })],
})
