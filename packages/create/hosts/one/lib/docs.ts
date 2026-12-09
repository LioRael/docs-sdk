import { watchFile } from "one"
import { createDocs, publicPublication } from "@docs-sdk-dev/one/server"

const publication = ".docs-sdk/web-publication.json"

export const docs = createDocs({
  publicPublication: publicPublication(publication),
  watch: () => watchFile(publication),
})
