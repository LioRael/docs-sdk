import { createThemeLabelReader, type ThemeLabelOverrides } from "./theme-labels.js"
import { documentMarkdown, sectionMarkdown, type Document } from "@docs-sdk-dev/core"
import type { PublishedContext } from "@docs-sdk-dev/core/context"
import { createSearch, type SearchIndex } from "@docs-sdk-dev/reader/search"
import {
  createReader,
  createSemanticReader,
  type Context,
  type EntityVariant,
  type Manifest,
  type Resolution,
  type SemanticIndex,
} from "@docs-sdk-dev/reader"
import { productSearchOptions } from "./product-search.js"
import type { RuntimeResource, RuntimeSearchOptions } from "./runtime.js"
import type { ResolvedMetadata } from "@docs-sdk-dev/core/metadata"

export interface CompiledPublication {
  manifest: Manifest
  themeLabels?: ThemeLabelOverrides
  documents: readonly Document[]
  search?: SearchIndex
  semantic?: SemanticIndex
  contexts?: Readonly<Record<string, PublishedContext>>
  resources?: Readonly<Record<string, RuntimeResource>>
  metadata?: Readonly<Record<string, ResolvedMetadata>>
}

/** Open a compiled publication already scoped by the host for this request. */
export function createCompiledPublication(
  source: CompiledPublication,
  {
    transformMarkdown = (text: string) => text,
  }: { transformMarkdown?: (text: string) => string } = {},
) {
  const { manifest, themeLabels, contexts, resources, metadata } = source
  let pages: Map<string, Document> | undefined
  const documents = () => (pages ??= new Map(source.documents.map((page) => [page.key, page])))
  const markdown = new Map<string, () => string>()
  const projections = new Map<string, number>()
  function readDocument(entry: { key: string; markdown?: string }): Document {
    const page = documents().get(entry.key)
    if (!page) throw new Error("Missing compiled document: " + entry.key)
    const position = entry.markdown === undefined ? undefined : projections.get(entry.markdown)
    return position === undefined ? page : page.contextVariants![position]!.document
  }
  for (const record of manifest.documents) {
    const alternatives = record.contextVariants ?? []
    for (const [index, projection] of [record, ...alternatives].entries()) {
      if (index) projections.set(projection.markdown, index - 1)
      const selected = { key: record.key, markdown: projection.markdown }
      markdown.set(projection.markdown, () => documentMarkdown(readDocument(selected)))
      for (const section of projection.sections)
        markdown.set(section.markdown, () => {
          const target = readDocument(selected).sections.find((item) => item.id === section.id)
          if (!target) throw new Error("Missing compiled section: " + section.id)
          return sectionMarkdown(target)
        })
    }
  }
  async function readText(path: string) {
    const read = markdown.get(path)
    if (!read) throw new Error("Missing publication Markdown: " + path)
    return transformMarkdown(read())
  }
  const reader = createReader(manifest, readText)
  let labels: ReturnType<typeof createThemeLabelReader> | undefined
  let searcher: ReturnType<typeof createSearch> | undefined
  let facts: ReturnType<typeof createSemanticReader> | undefined
  return {
    manifest,
    readDocument,
    ...(metadata && { metadata }),
    readLabels: (locale: string) => (labels ??= createThemeLabelReader(themeLabels))(locale),
    readText,
    reader,
    hasNativeView: (entry: { key: string }) => documents().get(entry.key)?.nativeView !== undefined,
    readContext: (page: { key: string }) =>
      contexts && Object.hasOwn(contexts, page.key) ? contexts[page.key] : undefined,
    ...(resources && {
      readResource: (path: string) =>
        Object.hasOwn(resources, path) ? resources[path] : undefined,
    }),
    search: (text: string, options?: RuntimeSearchOptions) => {
      const { search } = source
      if (!searcher && search) searcher = createSearch(search)
      return searcher?.query(text, productSearchOptions(manifest, options)).results ?? []
    },
    resolve: (id: string, context?: Context): Resolution<EntityVariant> => {
      const { semantic } = source
      if (!facts && semantic) facts = createSemanticReader(semantic)
      return facts?.resolve(id, context) ?? { status: "not-found" }
    },
  }
}
