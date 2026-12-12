import { createReader, sharedPageContext, type Manifest } from "@docs-sdk-dev/reader"
import type { DeploymentPage } from "./markdown-delivery.js"

/** Use the same edition and preference resolution as the Site server. The manifest
 * contains only public, mounted paths. No request value becomes a file name. */
export function bindMarkdownContext(pages: Record<string, DeploymentPage>, manifest: Manifest) {
  const reader = createReader(manifest, async () => {
    throw new Error("Markdown selection does not read document bytes.")
  })
  const byPath = new Map(manifest.documents.map((document) => [document.markdown, document]))
  for (const page of Object.values(pages)) {
    const document = byPath.get(page.markdown)
    if (!document || !(document.when || document.contextVariants?.length)) continue
    page.select = (params) => {
      const { identity } = document
      const context = sharedPageContext(identity.dimensions, params.get("pm"), params)
      return reader.projection(identity, context)?.markdown
    }
  }
  return pages
}
