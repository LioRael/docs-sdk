import { createDocs, openPublication } from "@docs-sdk-dev/next/server"

export const docs = createDocs({
  publicPublication: () => openPublication(".docs-sdk/web-publication.json"),
})
