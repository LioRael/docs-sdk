import { defineDimensions, fromNavigation } from "@docs-sdk-dev/core"
import { defineConfig } from "@docs-sdk-dev/site/config"
import { frameworkDimension, integrationDimension } from "./content/contexts/framework.context.js"
import { defaultSelectorStyle } from "./site/reader-appearance/preferences.js"

export default defineConfig({
  dimensions: defineDimensions({
    locale: {
      values: ["en", "zh-CN"],
      default: "en",
      derivation: { from: "en", track: "authored" },
      persistence: { adapter: "local", sync: true },
    },
    product: {
      kind: "preference",
      values: fromNavigation("products", { role: "product" }),
      default: "products/site",
      url: false,
      persistence: "local",
    },
    packageManager: {
      kind: "preference",
      values: ["npm", "pnpm", "yarn", "bun"],
      default: "npm",
      persistence: "local",
    },
    framework: frameworkDimension,
    integration: integrationDimension,
  }),
  urls: { editions: "values", omitDefaults: true },
  redirects: ["", "/zh-CN"].flatMap((locale) =>
    [
      ["core-reader", "reader"],
      ["web", "web-runtime"],
      ["react", "react-server"],
      ["react-validation", "web-content-anchors"],
      ["solid-agent", "web-agent"],
      ["solid-anchor-navigation", "web-anchor-navigation"],
      ["solid-content-reference", "web-reference"],
      ["solid-island-adapter", "web-island-adapter"],
      ["solid-publication", "web-compiled-publication"],
      ["solid-scroll-spy", "web-scroll-spy"],
      ["core-collection", "reader-collection"],
      ["core-document-reader", "reader"],
      ["solid-legacy-site", "site-adapter"],
      ["solid-workbench", "site-workbench-bundle"],
      ["solid-theme-definition", "solid-theme"],
    ].map(([from, to]) => ({
      from: `${locale}/reference/api/${from}/`,
      to: `${locale}/reference/api/${to}/`,
    })),
  ),
  site: {
    theme: {
      palette: "green",
      tokens: { colors: { focus: { light: "#204fd6", dark: "#a8bbff" } } },
      chrome: {
        tree: { view: "products", depth: 2 },
        regions: {
          brand: [{ view: "products", presentation: "brand" }],
          primary: [{ view: "products", depth: 1, presentation: "tabs" }],
        },
        selectors: ["locale", "framework", "integration"],
        footer: "hidden",
        selectorStyle: defaultSelectorStyle,
      },
    },
    title: "Docs SDK",
    agent: true,
    persistenceId: "dev.docs-sdk",
    navigation: { sidebar: "all" },
    url: "https://docs-sdk.dev",
    githubUrl: "https://github.com/LioRael/docs-sdk",
  },
})
