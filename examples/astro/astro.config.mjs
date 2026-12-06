import { defineConfig } from "astro/config"
import node from "@astrojs/node"
import react from "@astrojs/react"
import solid from "@astrojs/solid-js"
import svelte from "@astrojs/svelte"
import vue from "@astrojs/vue"
import { docsAstro } from "@docs-sdk-dev/astro"

const server = process.env.DOCS_ASTRO_OUTPUT === "server"

export default defineConfig({
  base: "/handbook",
  site: "https://example.test",
  trailingSlash: "always",
  output: server ? "server" : "static",
  adapter: server ? node({ mode: "standalone" }) : undefined,
  integrations: [
    docsAstro({ root: "./docs" }),
    react({ include: ["**/react-*.tsx"] }),
    solid({ include: ["**/solid-*.tsx"] }),
    svelte(),
    vue(),
  ],
})
