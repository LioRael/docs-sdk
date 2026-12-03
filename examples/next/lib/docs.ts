import { createDocs, openAccessPublication, publicPublication } from "@docs-sdk-dev/next/server"
import { access } from "./access"

const openProtected = openAccessPublication(".docs-sdk/next-private.json", access)

export const docs = createDocs({
  publicPublication: publicPublication(".docs-sdk/next-publication.json"),
  async accessPublication(request, revision) {
    const publication = await openProtected(request, revision)
    return {
      ...publication,
      readNativeView: (path) =>
        path === "content/pages/private/guide/confidential.tsx"
          ? import("../content/pages/private/guide/confidential")
          : undefined,
    }
  },
})
