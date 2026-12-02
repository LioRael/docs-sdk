import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"

const publication = "./.docs-sdk/next-publication.json"
const require = createRequire(import.meta.url)
const svelteLoader = require.resolve("./lib/svelte-loader.cjs")
const vueLoader = require.resolve("./lib/vue-loader.cjs")
const config = {
  output: "standalone",
  outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)),
  outputFileTracingIncludes: { "/**": [publication] },
  turbopack: { rules: { "*.svelte": { loaders: [svelteLoader], as: "*.js" }, "*.vue": { loaders: [vueLoader], as: "*.js" } } },
  webpack(config) {
    config.module.rules.push({ test: /\.svelte$/, use: [svelteLoader] }, { test: /\.vue$/, use: [vueLoader] })
    return config
  },
  async redirects() {
    const { manifest } = JSON.parse(await readFile(publication, "utf8"))
    return (manifest.redirects ?? []).map(({ from, to }) => ({
      source: from.replace(/\/$/, "") || "/", destination: to, permanent: true,
    }))
  },
}

export default config
