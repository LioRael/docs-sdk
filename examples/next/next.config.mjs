import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import { publicationRedirects } from "@docs-sdk-dev/next/build"

const publication = "./.docs-sdk/next-publication.json"
const require = createRequire(import.meta.url)
const svelteLoader = require.resolve("./lib/svelte-loader.cjs")
const vueLoader = require.resolve("./lib/vue-loader.cjs")
const config = {
  agentRules: false,
  output: "standalone",
  outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)),
  outputFileTracingIncludes: { "/**": [publication, "./.docs-sdk/next-private.json"] },
  turbopack: {
    rules: {
      "*.svelte": { loaders: [svelteLoader], as: "*.js" },
      "*.vue": { loaders: [vueLoader], as: "*.js" },
    },
  },
  webpack(config) {
    config.module.rules.push(
      { test: /\.svelte$/, use: [svelteLoader] },
      { test: /\.vue$/, use: [vueLoader] },
    )
    return config
  },
  redirects: () => publicationRedirects(publication),
}

export default config
