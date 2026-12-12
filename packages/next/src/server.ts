import { applyPrivatePublicationHeaders } from "@docs-sdk-dev/node/publication"
import "server-only"
import type { Labels } from "@docs-sdk-dev/web/internal/labels-runtime"
import { headers } from "next/headers.js"
import { connection } from "next/server.js"
import type { Metadata } from "next"
import { cache, createElement, type ReactNode } from "react"
import {
  isSourceAssetPath,
  localeAlternates,
  pageOutline,
  type Document,
  type ResolvedMetadata,
} from "@docs-sdk-dev/core"
import {
  isPublicationPath,
  localeDimension,
  type Context,
  type Manifest,
} from "@docs-sdk-dev/reader"
import { type NativePageModule, type PresentedPage } from "@docs-sdk-dev/react/server"
import {
  createPageContextPresenter,
  type DocsRequestPreferences,
} from "@docs-sdk-dev/web/context-bridge"
import { createDocs as createDocsApplication } from "@docs-sdk-dev/web/application"
import {
  mountMarkdown,
  publicResourceAssetResponse,
  resourceAssetHeaders,
} from "@docs-sdk-dev/node/internal/web-serving"
import { isAccessPrefetch } from "@docs-sdk-dev/core/access"
import { selectIslandPreloads } from "@docs-sdk-dev/web/island-plan"
import { type IslandResource } from "@docs-sdk-dev/web/islands"
import { resourcePreviewCandidates } from "@docs-sdk-dev/web/resource-preview"
import {
  readAgentContext,
  prepareRequestPage,
  createDocsRuntime,
  type ResolvedDocument,
  type RuntimeReader,
} from "@docs-sdk-dev/web/runtime"
import { toNextMetadata } from "./metadata.js"

type PageEntry = Manifest["documents"][number]
type Awaitable<T> = T | Promise<T>

export { openAccessPublication, openPublication, publicPublication } from "./publication.js"
export { DocsMetadata, toNextMetadata } from "./metadata.js"

export interface NativeViews {
  revision: string
  modules: Readonly<Record<string, () => Promise<NativePageModule>>>
}

interface RouteView {
  revision: string
  module: string
  view: NativePageModule
}

export interface DocsPublication extends RuntimeReader {
  accessRequired?: boolean
  readDocument(page: PageEntry): Awaitable<Document>
  readLabels?(locale: string): Labels
  readNativeView?(path: string): Awaitable<NativePageModule | undefined>
  readOgResource?(path: string, request?: Request): Awaitable<Response | undefined>
  serveMcp?(request: Request): Awaitable<Response>
}

/**
 * Under `devNext`, generated routes follow the active publication. The route module and document must still agree
 * on the authored view, but pinning the whole publication would force Next to recompile unchanged entries.
 */
const followsDevBuilds = () =>
  process.env.NODE_ENV !== "production" && Boolean(process.env.DOCS_SDK_DEV_EVENTS)

function route(slug: readonly string[]) {
  const parts = slug.map((part) => encodeURIComponent(part))
  return parts.length ? "/" + parts.join("/") + "/" : "/"
}

function routeParams(path: string) {
  return { slug: path.split("/").filter(Boolean).map(decodeURIComponent) }
}

function index(
  publication: DocsPublication,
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

function metadata(
  publication: DocsPublication,
  page: PageEntry | undefined,
  base: string,
  languages: ReturnType<typeof index>["languages"],
): Metadata {
  if (!page) return {}
  const resolved = pageMetadata(publication, page)
  if (resolved) return toNextMetadata(resolved)
  const alternates = languages().get(page.key)
  return {
    title: page.title,
    description: page.description,
    alternates: {
      canonical: base + page.route,
      ...(alternates && {
        languages: Object.fromEntries(alternates.map((item) => [item.locale, base + item.route])),
      }),
    },
  }
}

function pageMetadata(publication: DocsPublication, page: PageEntry) {
  const values = publication.metadata
  return values && Object.hasOwn(values, page.key) ? values[page.key] : undefined
}

const protectedMetadata: Metadata = {
  title: null,
  description: null,
  alternates: null,
  openGraph: null,
  twitter: null,
  robots: { index: false, follow: false, noarchive: true },
}

function privateResponse(body: BodyInit | null, init: ResponseInit = {}) {
  const result = new Headers(init.headers)
  applyPrivatePublicationHeaders(result)
  return new Response(body, { ...init, headers: result })
}

export function createDocs(settings: {
  publicPublication(): Awaitable<DocsPublication>
  /** Open a filtered publication for a verified host request and the current public revision. */
  accessPublication?(request: Request, publicRevision: string): Awaitable<DocsPublication>
  basePath?: string
  /** Resolve an application-owned, verified preference namespace for one request. */
  persistenceForRequest?(request: Request): Awaitable<DocsRequestPreferences | undefined>
}) {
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
  const publicViewForRender = cache(async () => settings.publicPublication())
  const publicIndexes = new WeakMap<DocsPublication, ReturnType<typeof index>>()
  function publicIndex(publication: DocsPublication) {
    let lookup = publicIndexes.get(publication)
    if (!lookup) {
      lookup = index(publication, basePath(publication))
      publicIndexes.set(publication, lookup)
    }
    return lookup
  }
  function basePath(publication: DocsPublication) {
    return settings.basePath ?? publication.manifest.basePath ?? ""
  }
  // Resolve the excerpt before rewriting links so Reader offsets stay publication-relative.
  async function mountedContext(
    publication: DocsPublication,
    page: ResolvedDocument | undefined,
    section?: string,
  ): ReturnType<typeof readAgentContext> {
    if (!page) return null
    const result = await readAgentContext(page, section)
    const base = basePath(publication)
    return base && result ? { ...result, markdown: mountMarkdown(result.markdown, base) } : result
  }
  async function publicPage(slug: readonly string[]) {
    const publication = await publicViewForRender()
    const lookup = publicIndex(publication)
    return { publication, lookup, entry: lookup.routes.get(route(slug)) }
  }
  async function present(
    publication: DocsPublication,
    lookup: ReturnType<typeof index>,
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
      routeView?: RouteView
      metadata?: ResolvedMetadata
      request?: Request
      preferences?: () => Awaitable<DocsRequestPreferences | undefined>
      selected?: Awaited<ReturnType<typeof pageFor>>
    } = {},
  ): Promise<PresentedPage | null> {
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
      ((routeView.revision !== publication.manifest.buildRevision && !followsDevBuilds()) ||
        routeView.module !== document.nativeView?.module)
    )
      return null
    const native =
      routeView?.view ??
      (document.nativeView && (await publication.readNativeView?.(document.nativeView.module)))
    if (document.nativeView && !native?.default && !restricted)
      throw new Error(`No native view in this publication for ${entry.route}.`)
    if (
      restricted &&
      native?.default &&
      Reflect.get(native.default, "$$typeof") === Symbol.for("react.client.reference")
    )
      throw new Error(`The protected native view for ${entry.route} must be a Server Component.`)
    if (
      native &&
      document.nativeView?.layout === "custom" &&
      (!native.Layout ||
        Reflect.get(native.Layout, "$$typeof") === Symbol.for("react.client.reference"))
    )
      throw new Error(
        `The native Layout for ${entry.route} must be a Server Component. Place "use client" components inside the layout instead.`,
      )
    return {
      document,
      navigation: page.navigation,
      outline: pageOutline(
        document,
        (document.outlineView === undefined
          ? publication.manifest.outlineView
          : document.outlineView) ?? undefined,
      ),
      locale: page.locale,
      themeLabels: publication.readLabels?.(page.locale),
      basePath: basePath(publication),
      ...(native?.default && { native }),
      // React Flight requires ordinary object prototypes for the compiled Context policy.
      ...structuredClone(pageContext),
      ...(restricted && { private: true }),
      ...(resolvedMetadata && { metadata: resolvedMetadata }),
      ...(page.capabilities.resources && { resourceBase: basePath(publication) }),
    }
  }

  function pageFor(
    publication: DocsPublication,
    lookup: ReturnType<typeof index>,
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
    publication: DocsPublication,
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
    await connection()
    const scope = await application.forRequest(request)
    const { publicView, publication, runtime } = scope
    // This host always serves a filtered view, even when it contains no eligible pages.
    if (!publication || !runtime)
      throw new Error("The Next documentation request scope was denied.")
    let lookup: ReturnType<typeof index> | undefined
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
        return publicEntry
          ? metadata(
              publicView,
              publicEntry,
              basePath(publicView),
              publicIndex(publicView).languages,
            )
          : protectedMetadata
      },
      getRedirect(slug: readonly string[]) {
        if (!entryFor(slug).entry)
          return publication.manifest.redirects?.find((item) => item.from === route(slug))?.to
      },
      async getAgentContext(slug: readonly string[], section?: string) {
        const { selected } = await selectionFor(slug)
        return mountedContext(publication, selected?.page, section)
      },
      async getMarkdown(slug: readonly string[], context?: Context) {
        const { selected } = await selectionFor(slug, context)
        return (await mountedContext(publication, selected?.page))?.markdown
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

  // React's server cache is request-local, so page metadata and body share an authorization decision.
  const pageView = cache(async (href: string) =>
    forRequest(new Request(href, { headers: await headers() })),
  )

  return {
    forRequest,
    /** Use the incoming Next headers with a URL from the application's trusted origin. */
    forPage(url: URL) {
      return pageView(url.href)
    },
    async getPage(slug: readonly string[], routeView?: RouteView) {
      const { publication, lookup, entry } = await publicPage(slug)
      return present(publication, lookup, entry, {
        routeView,
        metadata: entry && pageMetadata(publication, entry),
      })
    },
    /** Render a cookie-aware public page without placing its HTML in an ISR cache. */
    async getPageForRequest(slug: readonly string[], request: Request, routeView?: RouteView) {
      await connection()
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
      await connection()
      const { publication, lookup, entry } = await publicPage(slug)
      if (!entry) return {}
      const { page } = await pageFor(publication, lookup, entry, {
        request,
        preferences: await settings.persistenceForRequest?.(request),
      })
      return page
        ? metadata(publication, page.document, basePath(publication), lookup.languages)
        : {}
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
      const { publication, entry, lookup } = await publicPage(slug)
      return metadata(publication, entry, basePath(publication), lookup.languages)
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
      return mountedContext(publication, page, section)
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
      return (await mountedContext(publication, page))?.markdown
    },
  }
}

/**
 * Refresh open pages in place after `devNext` rebuilds the publication. Render it once in the root layout. It renders
 * nothing in production or outside `devNext`, and production builds leave its client code out.
 */
export async function DocsDevRefresh({
  docs,
}: {
  docs: Pick<ReturnType<typeof createDocs>, "getBuildRevision">
}): Promise<ReactNode> {
  // Compare with the literal so bundlers drop the dev-only client module from production output.
  if (process.env.NODE_ENV !== "production") {
    const url = process.env.DOCS_SDK_DEV_EVENTS
    if (url) {
      const { DevRefresh } = await import("./dev-refresh.js")
      return createElement(DevRefresh, { url, revision: await docs.getBuildRevision() })
    }
  }
  return null
}
