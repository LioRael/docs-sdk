import { createThemeLabelReader, type ThemeLabelOverrides } from "./theme-labels.js"
import type { Context, Document, EntityVariant, SemanticIndex } from "@docs-sdk-dev/core"
import { createReader, documentMarkdown, sectionMarkdown } from "@docs-sdk-dev/core/document-reader"
import type { PublishedContext } from "@docs-sdk-dev/core/context"
import {
  createSearch,
  createSemanticReader,
  type Manifest,
  type Resolution,
  type SearchIndex,
} from "@docs-sdk-dev/core/reader"
import { productSearchOptions } from "./product-search.js"
import type { RuntimeSearchOptions } from "./runtime.js"

export interface CompiledPublication {
  manifest: Manifest
  themeLabels?: ThemeLabelOverrides
  documents: readonly Document[]
  search?: SearchIndex
  semantic?: SemanticIndex
  contexts?: Readonly<Record<string, PublishedContext>>
  resources?: Readonly<Record<string, { sha256: string; base64: string }>>
}

/** Open a compiled publication already scoped by the host for this request. */
export function createCompiledPublication({
  manifest,
  documents,
  themeLabels,
  search,
  semantic,
  contexts,
  resources,
}: CompiledPublication) {
  const pages = new Map(documents.map((page) => [page.key, page]))
  function readDocument(entry: { key: string }): Document {
    const page = pages.get(entry.key)
    if (!page) throw new Error("Missing compiled document: " + entry.key)
    return page
  }
  const markdown = new Map<string, () => string>()
  for (const record of manifest.documents) {
    markdown.set(record.markdown, () => documentMarkdown(readDocument(record)))
    for (const section of record.sections)
      markdown.set(section.markdown, () => {
        const selected = readDocument(record).sections.find((item) => item.id === section.id)
        if (!selected) throw new Error("Missing compiled section: " + section.id)
        return sectionMarkdown(selected)
      })
  }
  async function readText(path: string) {
    const read = markdown.get(path)
    if (!read) throw new Error("Missing publication Markdown: " + path)
    return read()
  }
  const reader = createReader(manifest, readText)
  let labels: ReturnType<typeof createThemeLabelReader> | undefined
  let searcher: ReturnType<typeof createSearch> | undefined
  let facts: ReturnType<typeof createSemanticReader> | undefined
  return {
    manifest,
    readDocument,
    readLabels: (locale: string) => (labels ??= createThemeLabelReader(themeLabels))(locale),
    readText,
    reader,
    hasNativeView: (entry: { key: string }) => pages.get(entry.key)?.nativeView !== undefined,
    readContext: (page: { key: string }) =>
      contexts && Object.hasOwn(contexts, page.key) ? contexts[page.key] : undefined,
    ...(resources && {
      readResource: (path: string) =>
        Object.hasOwn(resources, path) ? resources[path] : undefined,
    }),
    readMarkdown: (page: { key: string }) => documentMarkdown(readDocument(page)),
    search: (text: string, options?: RuntimeSearchOptions) =>
      search
        ? (searcher ??= createSearch(search)).query(text, productSearchOptions(manifest, options))
            .results
        : [],
    resolve: (id: string, context?: Context): Resolution<EntityVariant> =>
      semantic
        ? (facts ??= createSemanticReader(semantic)).resolve(id, context)
        : { status: "not-found" },
  }
}
