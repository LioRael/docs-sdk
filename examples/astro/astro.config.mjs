import { defineConfig } from "astro/config"
import node from "@astrojs/node"
import react from "@astrojs/react"
import solid from "@astrojs/solid-js"
import svelte from "@astrojs/svelte"
import vue from "@astrojs/vue"
import { docsAstro } from "@docs-sdk-dev/astro"

const authorized = process.env.DOCS_ASTRO_PRIVATE === "1"
const server = process.env.DOCS_ASTRO_OUTPUT === "server" || authorized

export default defineConfig({
  base: "/handbook",
  site: "https://example.test",
  trailingSlash: "always",
  output: server ? "server" : "static",
  adapter: server ? node({ mode: "standalone" }) : undefined,
  integrations: [
    {
      name: "field-guide-dev",
      hooks: {
        "astro:config:setup": ({ command, updateConfig }) => {
          if (command === "dev") updateConfig({ output: "server" })
        },
      },
    },
    docsAstro({ root: "./docs", ...(authorized && { privateOutput: ".docs-sdk/private.json" }) }),
    react({ include: ["**/react-*.tsx"] }),
    solid({ include: ["**/solid-*.tsx"] }),
    svelte(),
    vue(),
  ],
})
