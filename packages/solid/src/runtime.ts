import { createContext, createMemo, useContext, type Accessor } from "solid-js"
import type { Identity } from "@docs-sdk-dev/core"
import { doc, createNavigation, createReader, createSearch, type SearchResult, type SearchIndex, documentParts, type Manifest, type NavigableDocument, type NavigationOptions, type Resolution } from "@docs-sdk-dev/core/reader"

export function createDocumentPresenter(documents: readonly NavigableDocument[], options?: NavigationOptions, outline?: Manifest["outlineView"]) {
  const navigation = createNavigation(documents, options)
  return (document: Parameters<typeof documentParts>[0]) => documentParts(document, navigation, outline)
}

export interface DocsRuntime {
  reader: ReturnType<typeof createReader>
  search(text: string, options?: Parameters<ReturnType<typeof createSearch>["query"]>[1]): Promise<SearchResult[]>
  present: ReturnType<typeof createDocumentPresenter>
}

export function createDocsRuntime(manifest: Manifest, readText: (path: string) => Promise<string>, options?: NavigationOptions): DocsRuntime {
  let index: Promise<ReturnType<typeof createSearch>> | undefined
  return {
    reader: createReader(manifest, readText),
    present: createDocumentPresenter(manifest.documents, options, manifest.outlineView),
    async search(text, options) {
      if (!manifest.search || !text.trim()) return []
      index ??= readText(manifest.search.path).then(raw => createSearch(JSON.parse(raw) as SearchIndex))
        .catch(error => { index = undefined; throw error })
      return (await index).query(text, options).results
    },
  }
}

export const DocsProvider = createContext<DocsRuntime>()

type Page = Manifest["documents"][number]
export type DocumentState = Exclude<Resolution<Page>, { status: "exact" }> | (ReturnType<typeof documentParts> & {
  status: "exact"
  document: Page
  read(section?: string): ReturnType<DocsRuntime["reader"]["read"]>
})

export function useDocument(identity: Accessor<Identity | string>): Accessor<DocumentState> {
  const runtime = useContext(DocsProvider)
  return createMemo(() => {
    const target = identity()
    const result = runtime.reader.resolve(typeof target === "string" ? doc(target) : target)
    if (result.status !== "exact") return result
    const document = result.value
    return { status: "exact", document, ...runtime.present(document),
      read: (section?: string) => runtime.reader.read(document.identity, section) }
  })
}


export function useDocsSearch() {
  return useContext(DocsProvider).search
}
