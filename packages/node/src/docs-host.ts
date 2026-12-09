import { readFile, stat } from "node:fs/promises"
import type { Labels } from "@docs-sdk-dev/web/internal/labels-runtime"
import {
  isSourceAssetPath,
  localeAlternates,
  type Document,
  type ResolvedMetadata,
} from "@docs-sdk-dev/core"
import { isAccessPrefetch, type AccessDefinition } from "@docs-sdk-dev/core/access"
import {
  isPublicationPath,
  localeDimension,
  type Context,
  type Manifest,
} from "@docs-sdk-dev/reader"
import {
  createPageContextPresenter,
  type DocsRequestPreferences,
} from "@docs-sdk-dev/web/context-bridge"
import { createDocs as createDocsApplication } from "@docs-sdk-dev/web/application"
import { createCompiledPublication } from "@docs-sdk-dev/web/compiled-publication"
import { selectIslandPreloads } from "@docs-sdk-dev/web/island-plan"
import { type IslandResource } from "@docs-sdk-dev/web/islands"
import { resourcePreviewCandidates } from "@docs-sdk-dev/web/resource-preview"
import {
  readAgentContext,
  prepareRequestPage,
  createDocsRuntime,
  type RuntimeReader,
} from "@docs-sdk-dev/web/runtime"
import {
  applyPrivatePublicationHeaders,
  openWebPublicationView,
  publicResourceAssetResponse,
  resourceAssetHeaders,
  type WebPublication,
} from "./web-publication-reader.js"
import { createOgResourceHandler } from "./og-resource.js"

type PageEntry = Manifest["documents"][number]
type Awaitable<T> = T | Promise<T>

/** A revision-bound registry of native view modules, keyed by their project-relative path. */
export interface NativeViews<Native = unknown> {
  revision: string
  modules: Readonly<Record<string, () => Promise<Native>>>
}

/** A native view selected by a generated host route for exactly one publication revision. */
export interface RouteView<Native = unknown> {
  revision: string
  module: string
  view: Native
}

export interface DocsPublication<Native = unknown> extends RuntimeReader {
  accessRequired?: boolean
  readDocument(page: PageEntry): Awaitable<Document>
  readLabels?(locale: string): Labels
  readNativeView?(path: string): Awaitable<Native | undefined>
  readOgResource?(path: string, request?: Request): Awaitable<Response | undefined>
  serveMcp?(request: Request): Awaitable<Response>
}

/** A page prepared for a host renderer. Every field except `native` is serializable. */
export interface HostPage<Native = unknown> {
  document: Document
  navigation: unknown
  outline: readonly unknown[]
  locale?: string
  themeLabels?: Labels
  basePath: string
  native?: Native
  private?: true
  metadata?: ResolvedMetadata
  resourceBase?: string
  [context: string]: unknown
}

/** The metadata a host route reports for a public page without resolved publication metadata. */
export interface PageMetadataFallback {
  title: string
  description?: string
  canonical: string
  languages?: Readonly<Record<string, string>>
}

export interface MetadataPresenter<M> {
  resolved(metadata: ResolvedMetadata): M
  page(fallback: PageMetadataFallback): M
  /** Metadata for a request-scoped page that may not be indexed or shared. */
  restricted: M
  missing: M
}

export interface DocsHostOptions<Native, M> {
  publicPublication(): Awaitable<DocsPublication<Native>>
  /** Open a filtered publication for a verified host request and the current public revision. */
  accessPublication?(request: Request, publicRevision: string): Awaitable<DocsPublication<Native>>
  basePath?: string
  /** Resolve an application-owned, verified preference namespace for one request. */
  persistenceForRequest?(request: Request): Awaitable<DocsRequestPreferences | undefined>
}

export interface DocsHostAdapter<Native, M> {
  /** The host's name in errors, such as "Next" or "One". */
  name: string
  metadata: MetadataPresenter<M>
  /** Mark the current render as request-dependent before it reads request data. */
  enterRequest?(): Awaitable<void>
  /** Memoize the public publication for one render, when the host has a request-local cache. */
  renderCache?<T>(load: () => Promise<T>): () => Promise<T>
  /** Reject a native module the host cannot render in this position. */
  checkNative?(
    native: Native,
    options: { route: string; restricted: boolean; layout: boolean },
  ): void
  /** Return true when the default export of a native module can render a page. */
  hasView(native: Native): boolean
  /** Accept a generated route whose revision trails a development rebuild. */
  followsDevBuilds?(): boolean
}

function route(slug: readonly string[]) {
  const parts = slug.map((part) => encodeURIComponent(part))
  return parts.length ? "/" + parts.join("/") + "/" : "/"
}

/** The catch-all parameter for a published route. */
export function routeParams(path: string) {
  return { slug: path.split("/").filter(Boolean).map(decodeURIComponent) }
}

function index<Native>(
  publication: DocsPublication<Native>,
  base?: string,
  runtime = createDocsRuntime({ reader: publication }),
) {
  const { manifest } = publication
  const routes = new Map(
    manifest.documents.map((page) => [route(routeParams(page.route).slug), page]),
  )
  const presentContext = createPageContextPresenter(manifest, base)
  let languages: ReturnType<typeof localeAlternates> | undefined
  return {
    routes,
    runtime,
    presentContext,
    languages: () =>
      (languages ??= localeAlternates(
        manifest.documents,
        localeDimension(manifest.dimensionPolicy),
        manifest.dimensionPolicy?.defaultLocale,
      )),
  }
}

function pageMetadata(publication: DocsPublication<unknown>, page: PageEntry) {
  const values = publication.metadata
  return values && Object.hasOwn(values, page.key) ? values[page.key] : undefined
}

export function privateResponse(body: BodyInit | null, init: ResponseInit = {}) {
  const result = new Headers(init.headers)
  applyPrivatePublicationHeaders(result)
  return new Response(body, { ...init, headers: result })
}

/**
 * Serve a compiled Web publication from a server-rendering host. The host supplies its request lifecycle, native view
 * checks and metadata shape. Pages, Markdown, search, Agent context, assets and access filtering stay identical across
 * hosts.
 */
export function createDocsHost<Native, M>(
  settings: DocsHostOptions<Native, M>,
  adapter: DocsHostAdapter<Native, M>,
) {
  const application = createDocsApplication({
    publication: settings.publicPublication,
    host: {
      async access(request, publicView) {
        if (
          isAccessPrefetch(request) ||
          publicView.accessRequired === false ||
          !settings.accessPublication
        )
          return { publication: publicView }
        const publication = await settings.accessPublication(
          request,
          publicView.manifest.buildRevision,
        )
        return { publication }
      },
      persistence: settings.persistenceForRequest,
    },
  })
  const loadPublic = async () => settings.publicPublication()
  const publicViewForRender = adapter.renderCache?.(loadPublic) ?? loadPublic
  const publicIndexes = new WeakMap<DocsPublication<Native>, ReturnType<typeof index<Native>>>()
  function publicIndex(publication: DocsPublication<Native>) {
    let lookup = publicIndexes.get(publication)
    if (!lookup) {
      lookup = index(publication, basePath(publication))
      publicIndexes.set(publication, lookup)
    }
    return lookup
  }
  function basePath(publication: DocsPublication<Native>) {
    return settings.basePath ?? publication.manifest.basePath ?? ""
  }
  function metadata(publication: DocsPublication<Native>, page: PageEntry | undefined): M {
    if (!page) return adapter.metadata.missing
    const resolved = pageMetadata(publication, page)
    if (resolved) return adapter.metadata.resolved(resolved)
    const base = basePath(publication)
    const alternates = publicIndex(publication).languages().get(page.key)
    return adapter.metadata.page({
      title: page.title,
      ...(page.description && { description: page.description }),
      canonical: base + page.route,
      ...(alternates && {
        languages: Object.fromEntries(alternates.map((item) => [item.locale, base + item.route])),
      }),
    })
  }
  async function publicPage(slug: readonly string[]) {
    const publication = await publicViewForRender()
    const lookup = publicIndex(publication)
    return { publication, lookup, entry: lookup.routes.get(route(slug)) }
  }
  async function present(
    publication: DocsPublication<Native>,
    lookup: ReturnType<typeof index<Native>>,
    entry: PageEntry | undefined,
    {
      private: restricted,
      routeView,
      metadata: resolvedMetadata,
      request,
      preferences,
      selected,
    }: {
      private?: true
      routeView?: RouteView<Native>
      metadata?: ResolvedMetadata
      request?: Request
      preferences?: () => Awaitable<DocsRequestPreferences | undefined>
      selected?: Awaited<ReturnType<typeof pageFor>>
    } = {},
  ): Promise<HostPage<Native> | null> {
    if (!entry) return null
    const { page, presentation: prepared } =
      selected ??
      (await pageFor(publication, lookup, entry, {
        request,
        restricted,
        preferences: await preferences?.(),
      }))
    if (!page) return null
    const document = await page.loadCompiledDocument({ signal: request?.signal })
    if (!document) return null
    const { personalized, ...pageContext } = prepared ?? {}
    if (
      routeView &&
      ((routeView.revision !== publication.manifest.buildRevision &&
        !adapter.followsDevBuilds?.()) ||
        routeView.module !== document.nativeView?.module)
    )
      return null
    const native =
      routeView?.view ??
      (document.nativeView && (await publication.readNativeView?.(document.nativeView.module)))
    const hasView = native !== undefined && adapter.hasView(native)
    if (document.nativeView && !hasView && !restricted)
      throw new Error(`No native view in this publication for ${entry.route}.`)
    if (native !== undefined && hasView)
      adapter.checkNative?.(native, {
        route: entry.route,
        restricted: !!restricted,
        layout: document.nativeView?.layout === "custom",
      })
    return {
      document,
      navigation: page.navigation,
      outline: page.outline,
      locale: page.locale,
      themeLabels: publication.readLabels?.(page.locale),
      basePath: basePath(publication),
      ...(hasView && { native }),
      // Serializing hosts require ordinary object prototypes for the compiled Context policy.
      ...structuredClone(pageContext),
      ...(restricted && { private: true as const }),
      ...(resolvedMetadata && { metadata: resolvedMetadata }),
      ...(page.capabilities.resources && { resourceBase: basePath(publication) }),
    }
  }

  function pageFor(
    publication: DocsPublication<Native>,
    lookup: ReturnType<typeof index<Native>>,
    entry: PageEntry,
    options?: Parameters<typeof lookup.presentContext>[2],
    context?: Context,
  ) {
    return prepareRequestPage(
      lookup.runtime,
      entry,
      publication.readContext?.(entry),
      lookup.presentContext,
      options,
      context,
    )
  }

  function resourcePath(path: readonly string[]) {
    const name = ["resource-assets", ...path].join("/")
    return path.length && path.every((part) => !part.includes("/")) && isSourceAssetPath(name)
      ? name
      : undefined
  }

  async function assetFor(
    publication: DocsPublication<Native>,
    name: string | undefined,
    request: Request | undefined,
    isPrivate: boolean,
  ) {
    const missing = () =>
      isPrivate ? privateResponse(null, { status: 404 }) : new Response(null, { status: 404 })
    if (!name || !isPublicationPath(name)) return missing()
    const asset = await publication.readResource?.(name)
    if (!asset)
      return (!isPrivate && (await publication.readOgResource?.(name, request))) || missing()
    if (!isPrivate) return publicResourceAssetResponse(name, asset, request)
    return privateResponse(
      request?.method === "HEAD" ? null : Buffer.from(asset.base64, "base64"),
      {
        headers: {
          ...resourceAssetHeaders(name),
          "content-security-policy": "sandbox; default-src 'none'",
        },
      },
    )
  }

  async function forRequest(request: Request) {
    await adapter.enterRequest?.()
    const scope = await application.forRequest(request)
    const { publicView, publication, runtime } = scope
    // This host always serves a filtered view, even when it contains no eligible pages.
    if (!publication || !runtime)
      throw new Error(`The ${adapter.name} documentation request scope was denied.`)
    let lookup: ReturnType<typeof index<Native>> | undefined
    function entryFor(slug: readonly string[]) {
      scope.signal.throwIfAborted()
      lookup ??= index(publication!, basePath(publication!), runtime)
      return { lookup, entry: lookup.routes.get(route(slug)) }
    }
    const selections = new Map<string, ReturnType<typeof pageFor>>()
    async function selectionFor(slug: readonly string[], context?: Context) {
      const { lookup, entry } = entryFor(slug)
      if (!entry) return { lookup, entry, selected: undefined }
      let pending = context === undefined ? selections.get(entry.key) : undefined
      if (!pending) {
        pending = scope
          .preferences()
          .then((preferences) =>
            pageFor(
              publication!,
              lookup,
              entry,
              { request, restricted: true, preferences },
              context,
            ),
          )
        if (context === undefined) selections.set(entry.key, pending)
      }
      return { lookup, entry, selected: await pending }
    }
    function publicEntryFor(slug: readonly string[], entry: PageEntry | undefined) {
      if (!entry) return
      const publicEntry = publicIndex(publicView).routes.get(route(slug))
      return publicEntry?.key === entry.key ? publicEntry : undefined
    }
    return {
      manifest: publication.manifest,
      /** A runtime over the same filtered Reader and resource indexes as the page. */
      runtime,
      signal: scope.signal,
      dispose: scope.dispose,
      reader: runtime.reader,
      async getPage(slug: readonly string[]) {
        const { lookup, entry, selected } = await selectionFor(slug)
        const publicEntry = publicEntryFor(slug, selected?.page?.document)
        return present(publication, lookup, entry, {
          private: true,
          request,
          selected,
          metadata: publicEntry && pageMetadata(publicView, publicEntry),
        })
      },
      async getMetadata(slug: readonly string[]) {
        const { selected } = await selectionFor(slug)
        const publicEntry = publicEntryFor(slug, selected?.page?.document)
        return publicEntry ? metadata(publicView, publicEntry) : adapter.metadata.restricted
      },
      getRedirect(slug: readonly string[]) {
        if (!entryFor(slug).entry)
          return publication.manifest.redirects?.find((item) => item.from === route(slug))?.to
      },
      async getAgentContext(slug: readonly string[], section?: string) {
        const { selected } = await selectionFor(slug)
        return selected?.page ? readAgentContext(selected.page, section) : null
      },
      async getMarkdown(slug: readonly string[], context?: Context) {
        const { selected } = await selectionFor(slug, context)
        return (await selected?.page?.read())?.markdown
      },
      async resolveFact(...args: Parameters<NonNullable<DocsPublication["resolve"]>>) {
        return runtime.facts.resolve(...args)
      },
      async search(text: string, options?: Parameters<NonNullable<DocsPublication["search"]>>[1]) {
        return runtime.search(text, options)
      },
      getResourceAsset(path: readonly string[]) {
        scope.signal.throwIfAborted()
        return assetFor(publication, resourcePath(path), request, true)
      },
      getAsset(path: string) {
        scope.signal.throwIfAborted()
        return assetFor(publication, path, request, true)
      },
      async mcp() {
        scope.signal.throwIfAborted()
        const response = await publication.serveMcp?.(request)
        scope.signal.throwIfAborted()
        if (!response || response.status === 304) return privateResponse(null, { status: 404 })
        return privateResponse(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers: response.headers,
        })
      },
      response: privateResponse,
    }
  }

  return {
    forRequest,
    async getPage(slug: readonly string[], routeView?: RouteView<Native>) {
      const { publication, lookup, entry } = await publicPage(slug)
      return present(publication, lookup, entry, {
        routeView,
        metadata: entry && pageMetadata(publication, entry),
      })
    },
    /** Render a cookie-aware public page without placing its HTML in a shared cache. */
    async getPageForRequest(
      slug: readonly string[],
      request: Request,
      routeView?: RouteView<Native>,
    ) {
      await adapter.enterRequest?.()
      const { publication, lookup, entry } = await publicPage(slug)
      return present(publication, lookup, entry, {
        routeView,
        request,
        preferences: () => settings.persistenceForRequest?.(request),
        metadata: entry && pageMetadata(publication, entry),
      })
    },
    /** Select public metadata with the same request preferences as getPageForRequest. */
    async getMetadataForRequest(slug: readonly string[], request: Request) {
      await adapter.enterRequest?.()
      const { publication, lookup, entry } = await publicPage(slug)
      if (!entry) return adapter.metadata.missing
      const { page } = await pageFor(publication, lookup, entry, {
        request,
        preferences: await settings.persistenceForRequest?.(request),
      })
      return page ? metadata(publication, page.document) : adapter.metadata.missing
    },
    /** Read a bounded, navigation-only plan from the public publication. Request views cannot produce this plan. */
    async getIslandPreloadPlan(slug: readonly string[]): Promise<IslandResource | null> {
      const { publication, entry, lookup } = await publicPage(slug)
      if (!publication.readResource) return null
      if (!entry) return null
      const { page } = await pageFor(publication, lookup, entry)
      const document = await page?.loadCompiledDocument()
      if (!document) return null
      const files = selectIslandPreloads(
        resourcePreviewCandidates(document, basePath(publication), true),
        {
          bytes: 64 * 1024,
          requests: 6,
        },
      )
      return files.length ? { revision: publication.manifest.buildRevision, files } : null
    },
    /** The build revision of the public publication this render reads. */
    async getBuildRevision() {
      return (await publicViewForRender()).manifest.buildRevision
    },
    async getMetadata(slug: readonly string[]) {
      const { publication, entry } = await publicPage(slug)
      return metadata(publication, entry)
    },
    async generateStaticParams({ excludeNative = false }: { excludeNative?: boolean } = {}) {
      const publication = await settings.publicPublication()
      const pages = publication.manifest.documents
      if (!excludeNative) return pages.map((entry) => routeParams(entry.route))
      const eligible = await Promise.all(
        pages.map(async (entry) =>
          entry.route !== "/" &&
          !(publication.hasNativeView
            ? await publication.hasNativeView(entry)
            : (await publication.readDocument(entry)).nativeView)
            ? routeParams(entry.route)
            : undefined,
        ),
      )
      return eligible.filter((entry) => entry !== undefined)
    },
    async getResourceAsset(path: readonly string[], request?: Request) {
      return assetFor(await settings.publicPublication(), resourcePath(path), request, false)
    },
    async getDiscoveryAsset(path: string, request?: Request) {
      const name = /^(?:robots\.txt|sitemap(?:-[1-9][0-9]*)?\.xml)$/.test(path) ? path : undefined
      return assetFor(await settings.publicPublication(), name, request, false)
    },
    async getRedirect(slug: readonly string[]) {
      const { publication, entry } = await publicPage(slug)
      if (!entry)
        return publication.manifest.redirects?.find((item) => item.from === route(slug))?.to
    },
    async getAgentContext(slug: readonly string[], section?: string, context?: Context) {
      const { publication, lookup, entry } = await publicPage(slug)
      if (!entry) return null
      const { page } = await pageFor(publication, lookup, entry, undefined, context)
      return page ? readAgentContext(page, section) : null
    },
    async resolveFact(...args: Parameters<NonNullable<DocsPublication["resolve"]>>) {
      return publicIndex(await settings.publicPublication()).runtime.facts.resolve(...args)
    },
    async search(text: string, options?: Parameters<NonNullable<DocsPublication["search"]>>[1]) {
      return publicIndex(await settings.publicPublication()).runtime.search(text, options)
    },
    async getMarkdown(slug: readonly string[], context?: Context) {
      const { publication, lookup, entry } = await publicPage(slug)
      if (!entry) return
      const { page } = await pageFor(publication, lookup, entry, undefined, context)
      return (await page?.read())?.markdown
    },
  }
}

/** Reuse only an application-designated public release. Request-authorized loaders can open an independent publication. */
export function publicPublication<Native = unknown>(
  file: string,
  nativeViews?: NativeViews<Native>,
) {
  let current: { revision: string; publication: Promise<DocsPublication<Native>> } | undefined
  return async () => {
    const info = await stat(file, { bigint: true })
    const revision = [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join(":")
    if (current?.revision !== revision) {
      const publication = openPublication(file, nativeViews)
      current = { revision, publication }
      void publication.catch(() => {
        if (current?.publication === publication) current = undefined
      })
    }
    return current.publication
  }
}

export async function openPublication<Native = unknown>(
  file: string,
  nativeViews?: NativeViews<Native>,
): Promise<DocsPublication<Native>> {
  const publication: WebPublication = JSON.parse(await readFile(file, "utf8"))
  return {
    ...docsPublication(publication, nativeViews),
    ...(publication.og && { readOgResource: createOgResourceHandler(publication.og) }),
  }
}

export function openAccessPublication<Native = unknown>(
  file: string,
  access: AccessDefinition,
  nativeViews?: NativeViews<Native>,
) {
  return async (request: Request, publicRevision: string): Promise<DocsPublication<Native>> =>
    docsPublication(
      await openWebPublicationView(file, access, request, publicRevision),
      nativeViews,
    )
}

function docsPublication<Native>(
  publication: WebPublication,
  nativeViews?: NativeViews<Native>,
): DocsPublication<Native> {
  return {
    ...createCompiledPublication(publication),
    accessRequired: publication.accessRequired === true,
    metadata: publication.metadata,
    ...(nativeViews?.revision === publication.manifest.buildRevision && {
      readNativeView: (path: string) =>
        Object.hasOwn(nativeViews.modules, path) ? nativeViews.modules[path]!() : undefined,
    }),
    async serveMcp(request: Request) {
      const { servePublicationMcp } = await import("./publication-mcp.js")
      return servePublicationMcp(request, publication)
    },
  }
}
