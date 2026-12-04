import { createDocs, openAccessPublication } from "@docs-sdk-dev/next/server"
import { access } from "./access"
import { openPublicDocs } from "./public-docs"

const openProtected = openAccessPublication(".docs-sdk/next-private.json", access)

export const docs = createDocs({
  publicPublication: openPublicDocs,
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
