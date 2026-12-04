import "server-only"
import type { Labels } from "@docs-sdk-dev/web/internal/labels-runtime"
import { headers } from "next/headers.js"
import { connection } from "next/server.js"
import type { Metadata } from "next"
import { cache, createElement, type ReactNode } from "react"
import type { Document, ResolvedMetadata } from "@docs-sdk-dev/core"
import {
  localeAlternates,
  localeDimension,
  type SearchResult,
  type createSemanticReader,
} from "@docs-sdk-dev/core/reader"
import type { Manifest, PublishedMarkdownRead, createReader } from "@docs-sdk-dev/reader"
import {
  createPageContextPresenter,
  type NativePageModule,
  type PresentedPage,
} from "@docs-sdk-dev/react/server"
import type { createRequestContextSnapshot } from "@docs-sdk-dev/web/context-bridge"
import {
  publicResourceAssetResponse,
  resourceAssetHeaders,
  type WebResourceAsset,
} from "@docs-sdk-dev/node/internal/web-publication-reader"
import { isProviderAssetPath, isPublicationPath } from "@docs-sdk-dev/core"
import { isAccessPrefetch } from "@docs-sdk-dev/core/access"
import { selectIslandPreloads } from "@docs-sdk-dev/web/island-plan"
import { type IslandResource } from "@docs-sdk-dev/web/islands"
import { resourcePreviewCandidates } from "@docs-sdk-dev/web/resource-preview"
import {
  createDocsRuntime,
  createPublishedDocumentPresenter,
  type DocsRuntime,
  type RuntimeSearchOptions,
} from "@docs-sdk-dev/web/runtime"
import { toNextMetadata } from "./metadata.js"

type PageEntry = Manifest["documents"][number]
type Awaitable<T> = T | Promise<T>
type RequestPreferences = Parameters<typeof createRequestContextSnapshot>[1]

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

export interface DocsPublication {
  manifest: Manifest
  accessRequired?: boolean
  metadata?: Readonly<Record<string, ResolvedMetadata>>
  readDocument(page: PageEntry): Awaitable<Document>
  readLabels?(locale: string): Labels
  readContext?(page: PageEntry): PresentedPage["context"]
  readMarkdown?(page: PageEntry): Awaitable<string>
  readText?(path: string): Promise<string>
  hasNativeView?(page: PageEntry): Awaitable<boolean>
  readNativeView?(path: string): Awaitable<NativePageModule | undefined>
  readResource?(path: string): Awaitable<WebResourceAsset | undefined>
  readOgResource?(path: string, request?: Request): Awaitable<Response | undefined>
  reader?: ReturnType<typeof createReader>
  resolve?: ReturnType<typeof createSemanticReader>["resolve"]
  search?(text: string, options?: RuntimeSearchOptions): Awaitable<readonly SearchResult[]>
  serveMcp?(request: Request): Awaitable<Response>
}

/**
 * Under `devNext`, a refresh can read a new publication before Next recompiles the generated route that names its
 * revision. That route already imports the current source module, so only its revision lags, and Next refreshes the
 * page again once it compiles.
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

function index({ manifest }: DocsPublication, base?: string) {
  const routes = new Map(
    manifest.documents.map((page) => [route(routeParams(page.route).slug), page]),
  )
  const present = createPublishedDocumentPresenter(manifest)
  const presentContext = createPageContextPresenter(manifest, base)
  let languages: ReturnType<typeof localeAlternates> | undefined
  return {
    routes,
    present,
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
  result.set("cache-control", "private, no-store")
  const vary = new Set(
    result
      .get("vary")
      ?.toLowerCase()
      .split(/\s*,\s*/),
  )
  if (!vary.has("*")) {
    vary.add("authorization")
    vary.add("cookie")
    result.set("vary", [...vary].join(", "))
  }
  result.delete("etag")
  result.delete("last-modified")
  return new Response(body, { ...init, headers: result })
}

export function createDocs(settings: {
  publicPublication(): Awaitable<DocsPublication>
  /** Open a filtered publication for a verified host request and the current public revision. */
  accessPublication?(request: Request, publicRevision: string): Awaitable<DocsPublication>
  /** Authorize the current request and return a publication containing only the pages the caller can see. */
  authorizePrivate?(): Awaitable<DocsPublication | null>
  basePath?: string
  /** Resolve an application-owned, verified preference namespace for one request. */
  persistenceForRequest?(
    request: Request,
  ): Awaitable<
    Pick<RequestPreferences, "namespace" | "account" | "adapters" | "migrations"> | undefined
  >
}) {
  const publicViewForRender = cache(async () => settings.publicPublication())
  const publicIndexes = new WeakMap<Manifest, ReturnType<typeof index>>()
  function publicIndex(publication: DocsPublication) {
    let lookup = publicIndexes.get(publication.manifest)
    if (!lookup) {
      lookup = index(publication, basePath(publication))
      publicIndexes.set(publication.manifest, lookup)
    }
    return lookup
  }
  function basePath(publication: DocsPublication) {
    return settings.basePath ?? publication.manifest.basePath ?? ""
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
      resources,
      routeView,
      metadata: resolvedMetadata,
      request,
    }: {
      private?: true
      resources?: false
      routeView?: RouteView
      metadata?: ResolvedMetadata
      request?: Request
    } = {},
  ): Promise<PresentedPage | null> {
    if (!entry) return null
    const document = await publication.readDocument(entry)
    if (entry.route !== document.route || entry.key !== document.key)
      throw new Error("The rendered document does not match the selected publication entry.")
    const context = publication.readContext?.(entry)
    const prepared =
      context &&
      (await lookup.presentContext(document.identity, context, {
        request,
        restricted,
        preferences: request && (await settings.persistenceForRequest?.(request)),
      }))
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
    const presentation = lookup.present(entry)
    return {
      document,
      ...presentation,
      themeLabels: publication.readLabels?.(presentation.locale ?? "en"),
      basePath: basePath(publication),
      ...(native?.default && { native }),
      ...pageContext,
      ...(restricted && { private: true }),
      ...(resolvedMetadata && { metadata: resolvedMetadata }),
      ...(resources !== false &&
        publication.readResource && { resourceBase: basePath(publication) }),
    }
  }

  async function contextFor(
    publication: DocsPublication,
    entry: PageEntry | undefined,
    section?: string,
  ): Promise<(PublishedMarkdownRead & { buildRevision: string }) | null> {
    if (!entry || !publication.reader) return null
    const excerpt = await publication.reader.read(entry.identity, section)
    if (!excerpt) return null
    return { ...excerpt, buildRevision: publication.manifest.buildRevision }
  }

  async function markdownFor(publication: DocsPublication, entry: PageEntry | undefined) {
    return entry && publication.readMarkdown ? publication.readMarkdown(entry) : undefined
  }

  function resourcePath(path: readonly string[]) {
    const name = ["resource-assets", ...path].join("/")
    return path.length && path.every((part) => !part.includes("/")) && isProviderAssetPath(name)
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
    const publicView = await settings.publicPublication()
    const publication =
      isAccessPrefetch(request) ||
      publicView.accessRequired === false ||
      !settings.accessPublication
        ? publicView
        : await settings.accessPublication(request, publicView.manifest.buildRevision)
    if (publication.manifest.buildRevision !== publicView.manifest.buildRevision)
      throw new Error("The request publication does not match the public build revision.")
    let lookup: ReturnType<typeof index> | undefined
    function entryFor(slug: readonly string[]) {
      lookup ??= index(publication, basePath(publication))
      return { lookup, entry: lookup.routes.get(route(slug)) }
    }
    let runtime: DocsRuntime | undefined
    function publicEntryFor(slug: readonly string[], entry: PageEntry | undefined) {
      if (!entry) return
      const publicEntry = publicIndex(publicView).routes.get(route(slug))
      return publicEntry?.key === entry.key ? publicEntry : undefined
    }
    return {
      manifest: publication.manifest,
      /** A runtime over the same filtered Reader and resource indexes as the page. */
      get runtime() {
        const { reader, readText, search } = publication
        if (!reader || !readText) return undefined
        return (runtime ??= createDocsRuntime({
          reader: {
            manifest: publication.manifest,
            reader,
            readText: readText.bind(publication),
            resolve: publication.resolve?.bind(publication),
            search:
              search &&
              (async (text, options) => [...(await search.call(publication, text, options))]),
          },
        }))
      },
      reader: publication.reader,
      async getPage(slug: readonly string[]) {
        const { lookup, entry } = entryFor(slug)
        const publicEntry = publicEntryFor(slug, entry)
        return present(publication, lookup, entry, {
          private: true,
          request,
          metadata: publicEntry && pageMetadata(publicView, publicEntry),
        })
      },
      getMetadata(slug: readonly string[]) {
        const publicEntry = publicEntryFor(slug, entryFor(slug).entry)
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
      getAgentContext(slug: readonly string[], section?: string) {
        return contextFor(publication, entryFor(slug).entry, section)
      },
      getMarkdown(slug: readonly string[]) {
        return markdownFor(publication, entryFor(slug).entry)
      },
      async resolveFact(...args: Parameters<NonNullable<DocsPublication["resolve"]>>) {
        return publication.resolve?.(...args) ?? { status: "not-found" as const }
      },
      async search(text: string, options?: Parameters<NonNullable<DocsPublication["search"]>>[1]) {
        return (await publication.search?.(text, options)) ?? []
      },
      getResourceAsset(path: readonly string[]) {
        return assetFor(publication, resourcePath(path), request, true)
      },
      getAsset(path: string) {
        return assetFor(publication, path, request, true)
      },
      async mcp() {
        const response = await publication.serveMcp?.(request)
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
        metadata: entry && pageMetadata(publication, entry),
      })
    },
    /** Read a bounded, navigation-only plan from the public publication. Request views cannot produce this plan. */
    async getIslandPreloadPlan(slug: readonly string[]): Promise<IslandResource | null> {
      const { publication, entry } = await publicPage(slug)
      if (!entry || !publication.readResource) return null
      const document = await publication.readDocument(entry)
      if (entry.route !== document.route || entry.key !== document.key)
        throw new Error("The rendered document does not match the selected publication entry.")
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
    async getPrivatePage(slug: readonly string[]) {
      await connection()
      const publication = await settings.authorizePrivate?.()
      if (!publication) return null
      const lookup = index(publication, basePath(publication))
      return present(publication, lookup, lookup.routes.get(route(slug)), {
        private: true,
        resources: false,
      })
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
    async getAgentContext(slug: readonly string[], section?: string) {
      const { publication, entry } = await publicPage(slug)
      return contextFor(publication, entry, section)
    },
    async resolveFact(...args: Parameters<NonNullable<DocsPublication["resolve"]>>) {
      return (
        (await settings.publicPublication()).resolve?.(...args) ?? { status: "not-found" as const }
      )
    },
    async search(text: string, options?: Parameters<NonNullable<DocsPublication["search"]>>[1]) {
      const publication = await settings.publicPublication()
      return (await publication.search?.(text, options)) ?? []
    },
    async getMarkdown(slug: readonly string[]) {
      const { publication, entry } = await publicPage(slug)
      return markdownFor(publication, entry)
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
