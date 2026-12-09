import type { ResolvedMetadata } from "@docs-sdk-dev/core"
import {
  createDocsHost,
  type DocsHostOptions,
  type HostPage,
  type PageMetadataFallback,
} from "@docs-sdk-dev/node/internal/docs-host"
import type { PresentedPage } from "@docs-sdk-dev/react/server"
import { metadataHead, type MetadataHeadEntry } from "@docs-sdk-dev/web/metadata"

export {
  openAccessPublication,
  openPublication,
  publicPublication,
} from "@docs-sdk-dev/node/internal/docs-host"
export type { MetadataHeadEntry } from "@docs-sdk-dev/web/metadata"

/** The native view a generated One route imports for exactly one publication revision. */
export interface OneRouteView {
  revision: string
  module: string
}

/** Serializable loader data for a documentation route. */
export interface OneDocsPage {
  page: PresentedPage
  head: MetadataHeadEntry[]
}

export type { DocsLoaderData } from "./client.js"
import type { DocsLoaderData } from "./client.js"

/** One imports native views in generated routes, so the publication only records which module a route owns. */
type NativeMarker = { module: string }

function fallbackHead({ title, description, canonical, languages }: PageMetadataFallback) {
  const head: MetadataHeadEntry[] = [{ tag: "title", text: title }]
  if (description)
    head.push({ tag: "meta", attributes: { name: "description", content: description } })
  head.push({ tag: "link", attributes: { rel: "canonical", href: canonical } })
  for (const [hreflang, href] of Object.entries(languages ?? {}))
    head.push({ tag: "link", attributes: { rel: "alternate", hreflang, href } })
  return head
}

const restrictedHead: MetadataHeadEntry[] = [
  { tag: "meta", attributes: { name: "robots", content: "noindex, nofollow, noarchive" } },
]

const loaderData = (page: OneDocsPage) => page as unknown as DocsLoaderData

function presented(page: HostPage<NativeMarker> | null): PresentedPage | null {
  if (!page) return null
  const { native, ...rest } = page
  return rest as unknown as PresentedPage
}

/**
 * Serve a compiled publication from One route loaders and API routes. Loader results are plain data, so the same page
 * renders during static generation, on request and after a soft navigation.
 */
export function createDocs(
  settings: DocsHostOptions<NativeMarker, MetadataHeadEntry[]> & {
    /**
     * Mark the publication as a loader input, such as `() => watchFile(file)` from `one`. `one dev` then refetches
     * open pages in place after the publication is rebuilt.
     */
    watch?(): void
  },
) {
  const host = createDocsHost<NativeMarker, MetadataHeadEntry[]>(settings, {
    name: "One",
    hasView: () => true,
    // A content edit rewrites the generated routes after the publication, so a route may briefly name the prior build.
    followsDevBuilds: () => process.env.NODE_ENV !== "production",
    metadata: {
      resolved: metadataHead,
      page: fallbackHead,
      restricted: restrictedHead,
      missing: [],
    },
  })
  const routeView = (view?: OneRouteView) => view && { ...view, view: { module: view.module } }
  async function head(page: PresentedPage, slug: readonly string[]) {
    return page.metadata ? metadataHead(page.metadata as ResolvedMetadata) : host.getMetadata(slug)
  }
  return {
    ...host,
    async getPage(slug: readonly string[], view?: OneRouteView) {
      return presented(await host.getPage(slug, routeView(view)))
    },
    async getPageForRequest(slug: readonly string[], request: Request, view?: OneRouteView) {
      return presented(await host.getPageForRequest(slug, request, routeView(view)))
    },
    /** Read a public page and its head entries for a static or server-rendered route loader. */
    async loadPage(slug: readonly string[], view?: OneRouteView): Promise<DocsLoaderData | null> {
      settings.watch?.()
      const page = presented(await host.getPage(slug, routeView(view)))
      return page && loaderData({ page, head: await head(page, slug) })
    },
    /**
     * Read a page for one request. With an `accessPublication`, the page comes from the request's filtered view and
     * the response must stay private.
     */
    async loadPageForRequest(
      slug: readonly string[],
      request: Request,
    ): Promise<DocsLoaderData | null> {
      settings.watch?.()
      if (!settings.accessPublication) {
        const page = presented(await host.getPageForRequest(slug, request))
        return page && loaderData({ page, head: await head(page, slug) })
      }
      const view = await host.forRequest(request)
      try {
        const page = presented(await view.getPage(slug))
        return page && loaderData({ page, head: await view.getMetadata(slug) })
      } finally {
        view.dispose()
      }
    },
  }
}
