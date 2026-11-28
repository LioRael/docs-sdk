import { defineConfig } from "@docs-sdk-dev/site/config"
import { referenceCollections } from "./content/reference-collections.ts"
import { contracts, redirects, site } from "./content/settings.ts"

export default defineConfig({ site, contracts, redirects, collections: read => Object.values(referenceCollections(read)) })
