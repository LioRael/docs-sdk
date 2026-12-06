import { resolve } from "node:path"
import node from "@astrojs/node"
import { defineConfig } from "astro/config"
import { prepareDeployment } from "@docs-sdk-dev/node/internal/deployment"
import { docsSiteDev } from "./src/dev.ts"

const { DOCS_ASTRO_SITE_ROOT, DOCS_ASTRO_SITE_STATIC } = process.env
if (!DOCS_ASTRO_SITE_ROOT) throw new Error("Set DOCS_ASTRO_SITE_ROOT to the Docs Site project.")
const staticOutput = DOCS_ASTRO_SITE_STATIC === "1"
const root = resolve(DOCS_ASTRO_SITE_ROOT)
const deployment = staticOutput ? await prepareDeployment(root, { target: "static" }) : undefined

export default defineConfig({
  output: staticOutput ? "static" : "server",
  adapter: staticOutput ? undefined : node({ mode: "standalone" }),
  srcDir: staticOutput ? "./static" : "./src",
  publicDir: deployment ? resolve(deployment.directory, "public") : "./empty-public",
  trailingSlash: "ignore",
  integrations: staticOutput ? [] : [docsSiteDev(root)],
  vite: {
    ssr: { external: ["@docs-sdk-dev/site"] },
  },
})
