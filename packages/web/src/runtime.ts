import { productSearchOptions } from "./product-search.js"
import { localeDimension } from "@docs-sdk-dev/core/reader"
import type { Context, EntityVariant, Identity } from "@docs-sdk-dev/core"
import {
  doc,
  createNavigation,
  createReader,
  createSearch,
  createSemanticLoader,
  type SearchQueryOptions,
  type SearchResult,
  type SearchIndex,
  documentParts,
  localizedTitles,
  type Manifest,
  type OutlineProjection,
  type NavigableDocument,
  type NavigationOptions,
  type Resolution,
} from "@docs-sdk-dev/core/reader"

export function createDocumentPresenter(
  documents: readonly NavigableDocument[],
  options?: NavigationOptions,
  outline?: Manifest["outlineView"],
) {
  const navigation = createNavigation(documents, options)
  return (document: Parameters<typeof documentParts>[0]) =>
    documentParts(document, navigation, outline)
}

export function createPublishedDocumentPresenter(manifest: Manifest, options?: NavigationOptions) {
  const localeKey = localeDimension(manifest.dimensionPolicy)
  const presenters = new Map<string, ReturnType<typeof createDocumentPresenter>>()
  return (document: Parameters<ReturnType<typeof createDocumentPresenter>>[0]) => {
    const locale =
      document.identity.dimensions[localeKey] ?? manifest.dimensionPolicy?.defaultLocale ?? "en"
    const key = locale
    let present = presenters.get(key)
    if (!present) {
      present = createDocumentPresenter(
        manifest.documents,
        {
          views: manifest.navigationViews,
          declarations: manifest.dimensionDeclarations,
          editions: manifest.dimensionPolicy,
          dimensions: manifest.dimensionPolicy?.order,
          labels: localizedTitles(
            manifest.navigationTitles,
            locale,
            manifest.dimensionPolicy?.defaultLocale,
          ),
          ...options,
        },
        manifest.outlineView,
      )
      presenters.set(key, present)
    }
    return { ...present(document), locale }
  }
}

export type RuntimeSearchOptions = SearchQueryOptions & { signal?: AbortSignal; product?: string }

export interface DocsRuntime {
  reader: ReturnType<typeof createReader>
  search(text: string, options?: RuntimeSearchOptions): Promise<SearchResult[]>
  present: ReturnType<typeof createDocumentPresenter>
}

/** A pinned Reader or an explicit adapter owned by the host. */
export interface RuntimeReader {
  manifest: Manifest
  reader: DocsRuntime["reader"]
  readText(path: string): Promise<string>
  resolve?(
    id: string,
    context?: Context,
  ): Resolution<EntityVariant> | Promise<Resolution<EntityVariant>>
  search?(text: string, options?: RuntimeSearchOptions): SearchResult[] | Promise<SearchResult[]>
}

export interface ReaderRuntimeOptions<R = undefined> {
  reader: RuntimeReader
  registry?: R
  navigation?: NavigationOptions
  search?: DocsRuntime["search"]
}

type RuntimeFacts = { resolve(id: string, context?: Context): Promise<Resolution<EntityVariant>> }

export function createDocsRuntime<R>(
  options: ReaderRuntimeOptions<R> & { registry: R },
): DocsRuntime & {
  registry: R
  facts: RuntimeFacts
}
export function createDocsRuntime<R = undefined>(
  options: ReaderRuntimeOptions<R>,
): DocsRuntime & {
  registry: R | undefined
  facts: RuntimeFacts
}
export function createDocsRuntime(
  manifest: Manifest,
  readText: (path: string) => Promise<string>,
  navigation?: NavigationOptions,
): DocsRuntime
export function createDocsRuntime<R>(
  source: Manifest | ReaderRuntimeOptions<R>,
  readText?: (path: string) => Promise<string>,
  navigation?: NavigationOptions,
) {
  const options = "reader" in source ? source : undefined
  const publication: RuntimeReader =
    "reader" in source
      ? source.reader
      : {
          manifest: source,
          reader: createReader(source, readText!),
          readText: readText!,
        }
  const { manifest } = publication
  const search = options?.search ?? publication.search?.bind(publication)
  let index: Promise<ReturnType<typeof createSearch>> | undefined
  let facts: ReturnType<typeof createSemanticLoader> | undefined
  return {
    registry: options?.registry,
    reader: publication.reader,
    facts: {
      async resolve(id: string, context: Context = {}) {
        if (publication.resolve) return publication.resolve(id, context)
        if (!manifest.semantic) return { status: "not-found" as const }
        facts ??= createSemanticLoader(manifest.semantic, (path) => publication.readText(path))
        return facts.resolve(id, context)
      },
    },
    present: createPublishedDocumentPresenter(manifest, options?.navigation ?? navigation),
    async search(text: string, queryOptions?: Parameters<DocsRuntime["search"]>[1]) {
      queryOptions?.signal?.throwIfAborted()
      if (search) {
        const hits = await search(text, productSearchOptions(manifest, queryOptions))
        queryOptions?.signal?.throwIfAborted()
        return hits
      }
      if (!manifest.search || !text.trim()) return []
      index ??= publication
        .readText(manifest.search.path)
        .then((raw) => createSearch(JSON.parse(raw) as SearchIndex))
        .catch((error) => {
          index = undefined
          throw error
        })
      // An abandoned query does not cancel a shared index load used by other consumers.
      const loaded = await index
      queryOptions?.signal?.throwIfAborted()
      return loaded.query(text, productSearchOptions(manifest, queryOptions)).results
    },
  }
}

type Page = Manifest["documents"][number]
export type DocumentState =
  | Exclude<Resolution<Page>, { status: "exact" }>
  | (ReturnType<typeof documentParts> & {
      status: "exact"
      document: Page
      selectOutline(
        view?: OutlineProjection | string,
      ):
        | NonNullable<ReturnType<DocsRuntime["reader"]["outline"]>>
        | ReturnType<typeof documentParts>["outline"]
      read(section?: string): ReturnType<DocsRuntime["reader"]["read"]>
    })

export function resolveDocument(runtime: DocsRuntime, target: Identity | string): DocumentState {
  const result = runtime.reader.resolve(typeof target === "string" ? doc(target) : target)
  if (result.status !== "exact") return result
  const document = result.value
  const presented = runtime.present(document)
  return {
    status: "exact",
    document,
    ...presented,
    selectOutline: (view) =>
      view === undefined
        ? presented.outline
        : (runtime.reader.outline(document.identity, view) ?? []),
    read: (section?: string) => runtime.reader.read(document.identity, section),
  }
}
