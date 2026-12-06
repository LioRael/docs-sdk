import { defineConfig } from "tsdown"
import solid from "unplugin-solid/rolldown"

const self = /^@docs-sdk-dev\/solid(?:\/|$)/

export default defineConfig([
  {
    deps: { neverBundle: [self] },
    plugins: [solid({ ssr: true, include: /\.tsx$/ })],
  },
  {
    // Both targets use the same relative runtime and context modules.
    deps: { neverBundle: [self, /^\.\.?\//] },
    entry: ["src/**/*.tsx"],
    platform: "browser",
    outExtensions: () => ({ js: ".browser.js" }),
    plugins: [solid({ solid: { hydratable: true }, include: /\.tsx$/ })],
  },
])
