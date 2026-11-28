import { createContext, createMemo, useContext, type Accessor } from "solid-js"
import type { Identity } from "@docs-sdk-dev/core"
import { createNavigation, createReader, documentParts, type Manifest, type NavigableDocument, type NavigationOptions, type Resolution } from "@docs-sdk-dev/core/reader"

export function createDocumentPresenter(documents: readonly NavigableDocument[], options?: NavigationOptions) {
  const navigation = createNavigation(documents, options)
  return (document: Parameters<typeof documentParts>[0]) => documentParts(document, navigation)
}

export interface DocsRuntime {
  reader: ReturnType<typeof createReader>
  present: ReturnType<typeof createDocumentPresenter>
}

export function createDocsRuntime(manifest: Manifest, readText: (path: string) => Promise<string>, options?: NavigationOptions): DocsRuntime {
  return { reader: createReader(manifest, readText), present: createDocumentPresenter(manifest.documents, options) }
}

export const DocsProvider = createContext<DocsRuntime>()

type Page = Manifest["documents"][number]
export type DocumentState = Exclude<Resolution<Page>, { status: "exact" }> | (ReturnType<typeof documentParts> & {
  status: "exact"
  document: Page
  read(section?: string): ReturnType<DocsRuntime["reader"]["read"]>
})

export function useDocument(identity: Accessor<Identity>): Accessor<DocumentState> {
  const runtime = useContext(DocsProvider)
  return createMemo(() => {
    const result = runtime.reader.resolve(identity())
    if (result.status !== "exact") return result
    const document = result.value
    return { status: "exact", document, ...runtime.present(document),
      read: (section?: string) => runtime.reader.read(document.identity, section) }
  })
}
