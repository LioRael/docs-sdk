import { defineConfig } from "@docs-sdk-dev/site/config"
import { storybookCatalog } from "./src/catalog.ts"

const catalog = storybookCatalog({
  scope: "lenso-ui",
  index: "content/sources/storybook-index.json",
  url: "http://127.0.0.1:6006/",
})

export default defineConfig({
  site: { title: "Lenso UI Storybook reference" },
  providers: [catalog.provider],
  collections: (_read, entities) => [
    catalog.reference(entities, [
      "components-overlays-alertdialog--docs",
      "components-overlays-alertdialog--default",
    ]),
  ],
})
