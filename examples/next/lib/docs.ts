import { cookies } from "next/headers"
import { createDocs, openPublication, publicPublication } from "@docs-sdk-dev/next/server"

export const docs = createDocs({
  publicPublication: publicPublication(".docs-sdk/next-publication.json"),
  async authorizePrivate() {
    const token = (await cookies()).get("docs-session")?.value
    if (!process.env.DOCS_PRIVATE_FIXTURE_TOKEN || token !== process.env.DOCS_PRIVATE_FIXTURE_TOKEN) return null
    const file = process.env.DOCS_PRIVATE_FIXTURE_FILE
    return file ? openPublication(file) : null
  },
})
