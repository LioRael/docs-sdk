import { defineExtension } from "@docs-sdk-dev/core/extensions"

export default defineExtension({
  id: "site/twoslash",
  version: "1.0.0",
  siteThemes: [
    {
      id: "twoslash",
      server: "@docs-sdk-dev/site/plugins/twoslash",
      package: true,
      export: "twoslash",
      factory: {},
    },
  ],
})
