import { defineExtension } from "@docs-sdk-dev/core/extensions"

export default defineExtension({
  id: "site/page-actions",
  version: "1.0.0",
  siteThemes: [
    {
      id: "page-actions",
      server: "@docs-sdk-dev/site/plugins/page-actions",
      package: true,
      export: "pageActions",
      factory: { options: { targets: ["copy"] } },
    },
  ],
})
