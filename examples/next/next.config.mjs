import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import {
  publicationBasePath,
  publicationDiscoveryRewrites,
  publicationRedirects,
} from "@docs-sdk-dev/next/build"

const publication = "./.docs-sdk/next-publication.json"
const require = createRequire(import.meta.url)
const svelteLoader = require.resolve("./lib/svelte-loader.cjs")
const vueLoader = require.resolve("./lib/vue-loader.cjs")
const config = {
  agentRules: false,
  basePath: await publicationBasePath(publication),
  htmlLimitedBots: /.*/,
  trailingSlash: true,
  skipTrailingSlashRedirect: true,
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
  rewrites: publicationDiscoveryRewrites,
}

export default config
