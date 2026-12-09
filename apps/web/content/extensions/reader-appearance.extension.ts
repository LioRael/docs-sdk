import { defineExtension } from "@docs-sdk-dev/core/extensions"

export default defineExtension({
  id: "official/reader-appearance",
  version: "1.0.0",
  siteThemes: [
    {
      id: "reader-appearance",
      server: "site/reader-appearance/theme.tsx",
      client: "site/reader-appearance/client.tsx",
      clientStyles: "self-contained",
    },
  ],
})
