import {
  createNavigation,
  documentParts,
  type Document,
  type NavigationOptions,
} from "@docs-sdk-dev/core"
import type { PublishedContext } from "@docs-sdk-dev/core/context"
import type { DocumentationEventData } from "@docs-sdk-dev/core/events"
import type { ResolvedMetadata } from "@docs-sdk-dev/core/metadata"
import {
  doc,
  createReader,
  createSemanticLoader,
  isPublicationPath,
  localeDimension,
  localizedTitles,
  type Context,
  type EntityVariant,
  type Identity,
  type Manifest,
  type OutlineProjection,
  type Resolution,
} from "@docs-sdk-dev/reader"
import {
  createSearch,
  type SearchIndex,
  type SearchQueryOptions,
  type SearchResult,
} from "@docs-sdk-dev/reader/search"
import { productSearchOptions } from "./product-search.js"
import { awaitOperation, createReadCache } from "./runtime-loading.js"

type NavigableDocument = Parameters<typeof createNavigation>[0][number]

export function createDocumentPresenter(
  documents: readonly NavigableDocument[],
  options?: NavigationOptions,
  outline?: Manifest["outlineView"],
) {
  let navigation: ReturnType<typeof createNavigation> | undefined
  return (document: Parameters<typeof documentParts>[0], requested?: Context) =>
    documentParts(
      document,
      (navigation ??= createNavigation(documents, options)),
      outline,
      requested,
    )
}

export function createPublishedDocumentPresenter(manifest: Manifest, options?: NavigationOptions) {
  const localeKey = localeDimension(manifest.dimensionPolicy)
  const presenters = new Map<string, ReturnType<typeof createDocumentPresenter>>()
  return (
    document: Parameters<ReturnType<typeof createDocumentPresenter>>[0],
    requested?: Context,
  ) => {
    const locale =
      document.identity.dimensions[localeKey] ?? manifest.dimensionPolicy?.defaultLocale ?? "en"
    let present = presenters.get(locale)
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
      presenters.set(locale, present)
    }
    return { ...present(document, requested), locale }
  }
}

type Awaitable<T> = T | Promise<T>
type PageEntry = Manifest["documents"][number]

export type RuntimeSearchOptions = SearchQueryOptions & { signal?: AbortSignal; product?: string }
export type LoadOptions = { signal?: AbortSignal }
export type PageReadOptions = LoadOptions & { heading?: string }
export type RuntimeVisibility = "public" | "protected"
export type RuntimeResource = { sha256: string; base64: string }

export interface DocsRouter {
  href?(route: string): string | undefined
  navigate?(href: string): void
}

/** A revision-pinned Reader or an explicit adapter for an already authorized view. */
export interface RuntimeReader {
  manifest: Manifest
  readText(path: string, options?: LoadOptions): Promise<string>
  reader?: ReturnType<typeof createReader>
  metadata?: Readonly<Record<string, ResolvedMetadata>>
  readDocument?(page: PageEntry, options?: LoadOptions): Awaitable<Document>
  readContext?(page: PageEntry): PublishedContext | undefined
  hasNativeView?(page: PageEntry, options?: LoadOptions): Awaitable<boolean>
  readResource?(path: string, options?: LoadOptions): Awaitable<RuntimeResource | undefined>
  resolve?(id: string, context?: Context): Awaitable<Resolution<EntityVariant>>
  search?(text: string, options?: RuntimeSearchOptions): Awaitable<readonly SearchResult[]>
}

type RuntimeEventName = "document.read" | "section.read" | "search.query" | "search.miss"
export interface RuntimeEvents {
  emit<N extends RuntimeEventName>(
    name: N,
    data: DocumentationEventData[N],
    delivery: { visibility: RuntimeVisibility; signal: AbortSignal },
  ): Promise<void>
}

export interface ReaderRuntimeOptions<R = undefined> {
  reader: RuntimeReader
  registry?: R
  navigation?: NavigationOptions
  search?: RuntimeReader["search"]
  context?: Context
  signal?: AbortSignal
  visibility?: RuntimeVisibility
  router?: DocsRouter
  events?: RuntimeEvents
}

/** A serializable descriptor. Opening a page never reads an artifact. */
export interface PageModel {
  document: PageEntry
  revision: string
  context: Context
  access: RuntimeVisibility
  metadata?: ResolvedMetadata
  capabilities: {
    markdown: true
    sections: boolean
    outline: boolean
    compiled: boolean
    native: "inspect" | "unavailable"
    semantic: boolean
    resources: boolean
  }
}

export type ResolvedDocument = ReturnType<typeof documentParts> &
  PageModel & {
    locale: string
    selectOutline(
      view?: OutlineProjection | string,
    ):
      | NonNullable<ReturnType<NonNullable<RuntimeReader["reader"]>["outline"]>>
      | ReturnType<typeof documentParts>["outline"]
    read(
      section?: string,
      options?: PageReadOptions,
    ): ReturnType<NonNullable<RuntimeReader["reader"]>["read"]>
    loadCompiledDocument(options?: { signal?: AbortSignal }): Promise<Document | undefined>
    hasNativeView(options?: { signal?: AbortSignal }): Promise<boolean>
    readContext(): PublishedContext | undefined
    resources: {
      read(path: string, options?: { signal?: AbortSignal }): Promise<RuntimeResource | undefined>
    }
    actions: { href?: string; navigate?: () => void }
    toJSON(): PageModel
  }

export type DocumentState =
  Exclude<Resolution<PageEntry>, { status: "exact" }> | (ResolvedDocument & { status: "exact" })

export interface PageRequest {
  identity: Identity | string
  context?: Context
  fallback?: Context
  match?: "edition" | "exact"
}

export type PageResolution =
  DocumentState | { status: "denied" } | (ResolvedDocument & { status: "fallback" })

export interface DocsRuntime<R = unknown> {
  manifest: Manifest
  reader: NonNullable<RuntimeReader["reader"]>
  signal: AbortSignal
  readonly router?: DocsRouter
  registry: R
  facts: { resolve(id: string, context?: Context): Promise<Resolution<EntityVariant>> }
  search(text: string, options?: RuntimeSearchOptions): Promise<SearchResult[]>
  present: ReturnType<typeof createDocumentPresenter>
  resolvePage(request: PageRequest): Exclude<PageResolution, { status: "denied" }>
  prefetch(
    request: PageRequest,
    options?: {
      signal?: AbortSignal
      section?: string
      resources?: readonly string[]
      format?: "markdown" | "compiled"
    },
  ): Promise<PageResolution["status"]>
  dispose(): void
}

export function createDocsRuntime<T extends ReaderRuntimeOptions<unknown>>(
  options: T,
): DocsRuntime<T["registry"]> {
  const { reader: publication, visibility = "public", router, events } = options
  const { manifest } = publication
  const lifetime = new AbortController()
  const signal = options.signal
    ? AbortSignal.any([lifetime.signal, options.signal])
    : lifetime.signal
  const reader =
    publication.reader ?? createReader(manifest, (path) => publication.readText(path, { signal }))
  const search = options.search ?? publication.search?.bind(publication)
  const contextual = manifest.documents.some(
    (page) => page.availability || page.contextVariants?.length,
  )
  const present = createPublishedDocumentPresenter(manifest, options.navigation)
  const readCache = createReadCache(signal)
  let index: Promise<ReturnType<typeof createSearch>> | undefined
  let facts: ReturnType<typeof createSemanticLoader> | undefined

  function readMarkdown(
    document: PageEntry,
    section?: string,
    { signal: request, heading }: PageReadOptions = {},
    requested?: Context,
  ) {
    return readCache.load(
      JSON.stringify(["markdown", document.markdown, section, heading]),
      () => reader.read(document.identity, section, heading, requested),
      request,
    )
  }

  function page(document: PageEntry, requested?: Context): ResolvedDocument {
    let presentation: ReturnType<typeof present> | undefined
    const parts = () => (presentation ??= present(document, requested))
    async function loadCompiledDocument({ signal: request }: { signal?: AbortSignal } = {}) {
      if (!publication.readDocument) return
      return readCache.load(
        "compiled:" + document.markdown,
        async () => {
          const body = await publication.readDocument!(document, { signal })
          if (document.key !== body.key || document.route !== body.route)
            throw new Error("The rendered document does not match the selected publication entry.")
          return body
        },
        request,
      )
    }
    const model: PageModel = {
      document,
      revision: manifest.buildRevision,
      context: requested ?? document.identity.dimensions,
      access: visibility,
      metadata:
        publication.metadata && Object.hasOwn(publication.metadata, document.key)
          ? publication.metadata[document.key]
          : undefined,
      capabilities: {
        markdown: true,
        sections: document.sections.length > 0,
        outline: document.sections.length > 0,
        compiled: !!publication.readDocument,
        native: publication.hasNativeView || publication.readDocument ? "inspect" : "unavailable",
        semantic: !!(manifest.semantic || publication.resolve),
        resources: !!publication.readResource,
      },
    }
    return {
      ...model,
      get locale() {
        return (
          document.identity.dimensions[localeDimension(manifest.dimensionPolicy)] ??
          manifest.dimensionPolicy?.defaultLocale ??
          "en"
        )
      },
      get navigation() {
        return parts().navigation
      },
      get outline() {
        return parts().outline
      },
      selectOutline: (view) =>
        view === undefined
          ? parts().outline
          : (reader.outline(document.identity, view, requested) ?? []),
      async read(section, { signal: request, heading } = {}) {
        const value = await readMarkdown(document, section, { signal: request, heading }, requested)
        if (events && value) {
          const subject = {
            document: document.key,
            revision: model.revision,
            context: model.context,
          }
          const delivery = {
            visibility,
            signal: request ? AbortSignal.any([signal, request]) : signal,
          }
          if (section === undefined) void events.emit("document.read", { subject }, delivery)
          else void events.emit("section.read", { subject: { ...subject, section } }, delivery)
        }
        return value
      },
      loadCompiledDocument,
      async hasNativeView({ signal: request }: { signal?: AbortSignal } = {}) {
        return readCache.load(
          "native:" + document.key,
          async () =>
            publication.hasNativeView
              ? publication.hasNativeView(document, { signal })
              : !!(await loadCompiledDocument())?.nativeView,
          request,
        )
      },
      readContext() {
        signal.throwIfAborted()
        return publication.readContext?.(document)
      },
      resources: {
        read: (path, { signal: request } = {}) =>
          readCache.load(
            "resource:" + path,
            () =>
              isPublicationPath(path) ? publication.readResource?.(path, { signal }) : undefined,
            request,
          ),
      },
      get actions() {
        const route = (manifest.basePath ?? "") + document.route
        const href = router?.href ? router.href(route) : route
        return {
          href,
          ...(href !== undefined &&
            router?.navigate && {
              navigate: () => {
                signal.throwIfAborted()
                router.navigate!(href)
              },
            }),
        }
      },
      toJSON: () => model,
    }
  }

  function resolvePage({ identity, context, fallback, match }: PageRequest) {
    signal.throwIfAborted()
    const target: Identity = typeof identity === "string" ? doc(identity) : identity
    const dimensions =
      match === "exact"
        ? { ...target.dimensions, ...context }
        : { ...options.context, ...target.dimensions, ...context }
    const resolve: typeof reader.resolveEdition =
      match === "exact" ? reader.resolve : reader.resolveEdition
    const keys =
      contextual && match === "exact"
        ? new Set(
            reader
              .context(target)
              .definitions.filter((axis) => axis.kind === "preference")
              .map((axis) => axis.name),
          )
        : undefined
    const select = (values: Context) =>
      resolve({
        ...target,
        dimensions: keys
          ? Object.fromEntries(Object.entries(values).filter(([key]) => !keys.has(key)))
          : values,
      })
    const selection = select(dimensions)
    const retry = selection.status === "unsupported-context" && fallback !== undefined
    const requested = retry ? { ...dimensions, ...fallback } : dimensions
    const result = retry ? select(requested) : selection
    if (result.status !== "exact") return result
    const effective = contextual
      ? reader.context(result.value.identity, {
          requested,
          edition: result.value.identity.dimensions,
        }).effective
      : undefined
    const projection = effective
      ? reader.projection(result.value.identity, effective)
      : result.value
    if (!projection)
      return {
        status: "unsupported-context" as const,
        available: [result.value.availability ?? result.value.identity.dimensions],
      }
    const view = page(projection, effective)
    return Object.assign(view, {
      status:
        retry || result.resolution?.status === "fallback"
          ? ("fallback" as const)
          : ("exact" as const),
    })
  }

  return {
    manifest,
    signal,
    router,
    registry: options.registry,
    reader,
    facts: {
      async resolve(id, context: Context = options.context ?? {}) {
        return awaitOperation(signal, () => {
          if (publication.resolve) return publication.resolve(id, context)
          if (!manifest.semantic) return { status: "not-found" as const }
          facts ??= createSemanticLoader(manifest.semantic, (path) =>
            publication.readText(path, { signal }),
          )
          return facts.resolve(id, context)
        })
      },
    },
    present,
    resolvePage,
    async prefetch(target, { signal: request, section, resources = [], format = "markdown" } = {}) {
      request?.throwIfAborted()
      const result = resolvePage(target)
      if (result.status !== "exact" && result.status !== "fallback") return result.status
      await Promise.all([
        format === "compiled" && result.capabilities.compiled
          ? result.loadCompiledDocument({ signal: request })
          : readMarkdown(
              result.document,
              section,
              { signal: request },
              contextual ? result.context : undefined,
            ),
        ...resources.map((path) => result.resources.read(path, { signal: request })),
      ])
      return result.status
    },
    async search(text, queryOptions) {
      const request = queryOptions?.signal ? AbortSignal.any([signal, queryOptions.signal]) : signal
      request.throwIfAborted()
      if (!text.trim()) return []
      const filters = productSearchOptions(manifest, {
        ...queryOptions,
        context: { ...options.context, ...queryOptions?.context },
        signal: request,
      })
      if (events) void events.emit("search.query", {}, { visibility, signal: request })
      const results = await awaitOperation(request, async () => {
        if (search) return [...(await search(text, filters))]
        if (!manifest.search) return []
        index ??= publication
          .readText(manifest.search.path, { signal })
          .then((raw) => createSearch(JSON.parse(raw) as SearchIndex))
          .catch((error) => {
            index = undefined
            throw error
          })
        return (await index).query(text, filters).results
      })
      if (events && !results.length)
        void events.emit("search.miss", {}, { visibility, signal: request })
      return results
    },
    dispose() {
      lifetime.abort()
      index = undefined
      facts = undefined
    },
  }
}

/** Strict resolution for document primitives supplied with an exact identity. */
export function resolveDocument(runtime: DocsRuntime, target: Identity | string): DocumentState {
  const view = runtime.resolvePage({ identity: target, match: "exact" })
  return view.status === "fallback" ? Object.assign(view, { status: "exact" as const }) : view
}
