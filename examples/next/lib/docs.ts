import { createDocs, openAccessPublication, publicPublication } from "@docs-sdk-dev/next/server"
import { access } from "./access"

export const docs = createDocs({
  publicPublication: publicPublication(".docs-sdk/next-publication.json"),
  accessPublication: openAccessPublication(".docs-sdk/next-private.json", access),
})
