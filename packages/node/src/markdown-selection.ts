import { createReader, sharedPageContext, type Manifest } from "@docs-sdk-dev/reader"

/** Select from published projections only. The host reads the resulting artifact. */
export function createMarkdownSelector(manifest: Manifest) {
  const byPath = new Map(manifest.documents.map((page) => [page.markdown, page]))
  const reader = createReader(manifest, async () => {
    throw new Error("Markdown selection cannot read artifacts.")
  })
  return (path: string, url: URL) => {
    const page = byPath.get(path)
    if (!page) return
    const context = sharedPageContext(
      page.identity.dimensions,
      url.searchParams.get("pm"),
      url.searchParams,
    )
    return reader.projection(page.identity, context)?.markdown
  }
}
