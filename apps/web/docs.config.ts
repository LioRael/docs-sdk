import { packageManager } from "./content/contexts/package-manager.context.js"
import { defineDimensions, fromNavigation } from "@docs-sdk-dev/core"
import { defineConfig } from "@docs-sdk-dev/site/config"
import {
  defaultFramework,
  framework,
  frameworkValues,
} from "./content/contexts/framework.context.js"

export default defineConfig({
  dimensions: defineDimensions({
    locale: {
      values: ["en", "zh-CN"],
      default: "en",
      derivation: { from: "en", track: "authored" },
      persistence: { adapter: "local", sync: true },
      presentation: { regions: ["header"] },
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
      values: packageManager.values,
      default: packageManager.default,
      contextKey: packageManager.id,
      persistence: "local",
    },
    framework: {
      kind: "preference",
      values: frameworkValues,
      default: defaultFramework,
      contextKey: framework.id,
      persistence: "local",
      when: { product: "products/framework" },
      label: "Framework",
      presentation: {
        regions: ["header"],
        valueLabels: { solid: "SolidJS", react: "React", next: "Next.js" },
      },
    },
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
    title: "Docs SDK",
    persistenceId: "dev.docs-sdk",
    navigation: { sidebar: "auto" },
    url: "https://docs-sdk.dev",
    githubUrl: "https://github.com/LioRael/docs-sdk",
  },
})
