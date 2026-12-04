import { defineExtension } from "@docs-sdk-dev/core/extensions"

export default defineExtension({
  id: "site/image-zoom",
  version: "1.0.0",
  siteThemes: [
    {
      id: "image-zoom",
      server: "@docs-sdk-dev/site/plugins/image-zoom",
      package: true,
      export: "imageZoom",
      factory: {},
    },
  ],
})
