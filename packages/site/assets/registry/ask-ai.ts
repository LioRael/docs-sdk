import { defineExtension } from "@docs-sdk-dev/core/extensions"

export default defineExtension({
  id: "site/ask-ai",
  version: "1.0.0",
  siteThemes: [
    {
      id: "ask-ai",
      server: "@docs-sdk-dev/site/plugins/ask-ai",
      package: true,
      export: "askAi",
      factory: { options: { endpoint: "/api/ask" } },
    },
  ],
})
