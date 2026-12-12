import { defineConfig } from "tsdown"
import site from "../site/package.json" with { type: "json" }

// The standalone creator has no runtime dependency on Site.
export default defineConfig({
  define: { __SITE_VITE_VERSION__: JSON.stringify(site.dependencies.vite) },
})
