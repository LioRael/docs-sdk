import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createDocumentPresenter } from "@docs-sdk-dev/web/runtime"
import { DocsPage } from "@docs-sdk-dev/react/server"
import type { Document } from "@docs-sdk-dev/core"
import type { Manifest } from "@docs-sdk-dev/reader"

export function renderNativePage(document: Document, manifest: Manifest) {
  const present = createDocumentPresenter(
    manifest.documents,
    {
      views: manifest.navigationViews,
      declarations: manifest.dimensionDeclarations,
      editions: manifest.dimensionPolicy,
      dimensions: manifest.dimensionPolicy?.order,
    },
    manifest.outlineView,
  )
  const entry = manifest.documents.find((page) => page.key === document.key)
  if (!entry) throw new Error("The document does not belong to the publication.")
  return renderToStaticMarkup(createElement(DocsPage, { page: { document, ...present(entry) } }))
}
