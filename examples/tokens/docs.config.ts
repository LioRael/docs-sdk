import { defineConfig } from "@docs-sdk-dev/site/config"
import { designTokenCatalog } from "./src/catalog.ts"

const catalog = designTokenCatalog({
  scope: "tokens",
  source: "content/sources/site.tokens.json",
  title: "Site design tokens",
})
export default defineConfig({
  site: { title: "Design token reference" },
  providers: [catalog.provider],
  collections: (_read, entities) => [catalog.reference(entities)],
})
