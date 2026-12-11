import { defineDimensions } from "@docs-sdk-dev/core"

export const readingDimensions = defineDimensions({
  runtime: { kind: "preference", values: ["node", "browser"], default: "node" },
})

// URLs that moved. Each gets a static redirect page; `docs impact` lists old URLs that would otherwise break.
export const redirects = [{ from: "/guide/start/", to: "/guide/getting-started/" }]

// The site's name (page titles, header, llms.txt) and deployed URL (sitemap.xml and canonical links).
// The sample collections show what the presets generate; they do not document Docs SDK itself, so their sections say so.
export const site = {
  theme: { navigationPreset: "sidebar" as const },
  url: "https://docs-sdk.dev",
  title: "Docs SDK",
  persistenceId: "dev.docs-sdk.playground",
  editUrl: "https://github.com/LioRael/docs-sdk/edit/main/{path}",
  navigation: {
    titles: {
      cli: "CLI",
      components: { en: "Sample components", fr: "Composants d’exemple" },
      reference: "Sample API",
      releases: "Sample releases",
    },
  },
}

// Documentation contracts: this reference project treats an undocumented prop as a build error.
export const contracts = {
  "prop-has-description": { severity: "error" },
} as const
