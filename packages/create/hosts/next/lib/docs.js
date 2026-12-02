import { createDocs, publicPublication } from "@docs-sdk-dev/next/server"

export const docs = createDocs({
  publicPublication: publicPublication(".docs-sdk/web-publication.json"),
})
