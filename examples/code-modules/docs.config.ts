import { defineConfig } from "@docs-sdk-dev/site/config"
import { codeModuleCatalog } from "./src/catalog.ts"

const directory = codeModuleCatalog({
  scope: "code-modules",
  source: "content/sources/lenso.modules.toml",
})
export default defineConfig({
  site: { title: "Lenso Code modules" },
  providers: [directory.provider],
  collections: (_read, entities) => [directory.reference(entities)],
})
