import { defineConfig } from "@docs-sdk-dev/site/config"
import { commandCatalog } from "./src/catalog.ts"

const catalogs = [
  commandCatalog({ executable: "lenso", scope: "lenso", source: "content/sources/lenso.json" }),
  commandCatalog({ executable: "acme", scope: "acme", source: "content/sources/acme.json" }),
]
export default defineConfig({
  site: { title: "External command reference" },
  sources: catalogs.map((catalog) => catalog.source),
  collections: catalogs.map((catalog) => catalog.reference()),
})
