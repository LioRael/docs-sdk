import { defineConfig } from "@docs-sdk-dev/site/config"
import { commandCatalog } from "./src/catalog.ts"

const catalogs = [
  commandCatalog({ executable: "lenso", scope: "lenso", source: "content/sources/lenso.json" }),
  commandCatalog({ executable: "acme", scope: "acme", source: "content/sources/acme.json" }),
]
export default defineConfig({
  site: { title: "External command reference" },
  providers: catalogs.map((catalog) => catalog.provider),
  collections: (_read, entities) => catalogs.map((catalog) => catalog.reference(entities)),
})
