import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createReferenceReader, type ExternalReference } from "@docs-sdk-dev/core/reader"

/** A portal displays a pinned API operation from another team's independently published documentation. */
export async function renderApiReference(reader: ReturnType<typeof createReferenceReader>, reference: ExternalReference) {
  const result = await reader.resolve(reference)
  if (result.status !== "exact") return renderToStaticMarkup(h("p", null, reference.project, " · ", result.status))
  const data = result.value.data
  if (!data || typeof data !== "object" || !("method" in data) || typeof data.method !== "string"
    || !("path" in data) || typeof data.path !== "string") throw new Error("Expected an API operation.")
  return renderToStaticMarkup(h("figure", null, h("figcaption", null, reference.project),
    h("code", null, data.method, " ", data.path)))
}
