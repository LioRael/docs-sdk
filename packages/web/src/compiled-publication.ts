import { createThemeLabelReader, type ThemeLabelOverrides } from "./theme-labels.js"
import { documentMarkdown, sectionMarkdown } from "@docs-sdk-dev/core/internal/reading"
import type { Document } from "@docs-sdk-dev/core"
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
  type MarkdownProjection = { key: string; variant?: number; section?: string }
  let paths: Map<string, MarkdownProjection> | undefined

  function markdownPaths() {
    if (paths) return paths
    const entries = new Map<string, MarkdownProjection>()
    for (const record of manifest.documents) {
      const alternatives = record.contextVariants ?? []
      for (const [index, projection] of [record, ...alternatives].entries()) {
        const location = { key: record.key, ...(index && { variant: index - 1 }) }
        entries.set(projection.markdown, location)
        for (const section of projection.sections)
          entries.set(section.markdown, { ...location, section: section.id })
      }
    }
    return (paths = entries)
  }

  function pageFor(key: string): Document {
    const page = documents().get(key)
    if (!page) throw new Error("Missing compiled document: " + key)
    return page
  }

  function readDocument(entry: { key: string; markdown?: string }): Document {
    const page = pageFor(entry.key)
    if (!entry.markdown || !page.contextVariants?.length) return page
    const projection = markdownPaths().get(entry.markdown)
    return projection?.key === entry.key &&
      projection.section === undefined &&
      projection.variant !== undefined
      ? page.contextVariants[projection.variant]!.document
      : page
  }

  async function readText(path: string) {
    const projection = markdownPaths().get(path)
    if (!projection) throw new Error("Missing publication Markdown: " + path)
    const page = pageFor(projection.key)
    const document =
      projection.variant === undefined ? page : page.contextVariants![projection.variant]!.document
    if (projection.section === undefined) return transformMarkdown(documentMarkdown(document))
    const target = document.sections.find((item) => item.id === projection.section)
    if (!target) throw new Error("Missing compiled section: " + projection.section)
    return transformMarkdown(sectionMarkdown(target))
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
