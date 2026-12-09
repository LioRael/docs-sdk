import "server-only"
import { headers } from "next/headers.js"
import { connection } from "next/server.js"
import type { Metadata } from "next"
import { cache, createElement, type ReactNode } from "react"
import { type NativePageModule, type PresentedPage } from "@docs-sdk-dev/react/server"
import {
  createDocsHost,
  type DocsHostOptions,
  type DocsPublication as HostPublication,
  type NativeViews as HostNativeViews,
  type RouteView,
} from "@docs-sdk-dev/node/internal/docs-host"
import { toNextMetadata } from "./metadata.js"

export { openAccessPublication, openPublication, publicPublication } from "./publication.js"
export { DocsMetadata, toNextMetadata } from "./metadata.js"

export type NativeViews = HostNativeViews<NativePageModule>
export type DocsPublication = HostPublication<NativePageModule>

/**
 * Under `devNext`, a refresh can read a new publication before Next recompiles the generated route that names its
 * revision. That route already imports the current source module, so only its revision lags, and Next refreshes the
 * page again once it compiles.
 */
const followsDevBuilds = () =>
  process.env.NODE_ENV !== "production" && Boolean(process.env.DOCS_SDK_DEV_EVENTS)

const clientReference = (component: unknown) =>
  Reflect.get(component as object, "$$typeof") === Symbol.for("react.client.reference")

const protectedMetadata: Metadata = {
  title: null,
  description: null,
  alternates: null,
  openGraph: null,
  twitter: null,
  robots: { index: false, follow: false, noarchive: true },
}

export function createDocs(settings: DocsHostOptions<NativePageModule, Metadata>) {
  const host = createDocsHost<NativePageModule, Metadata>(settings, {
    name: "Next",
    enterRequest: connection,
    renderCache: (load) => cache(load),
    followsDevBuilds,
    hasView: (native) => Boolean(native.default),
    checkNative(native, { route, restricted, layout }) {
      if (restricted && clientReference(native.default))
        throw new Error(`The protected native view for ${route} must be a Server Component.`)
      if (layout && (!native.Layout || clientReference(native.Layout)))
        throw new Error(
          `The native Layout for ${route} must be a Server Component. Place "use client" components inside the layout instead.`,
        )
    },
    metadata: {
      resolved: toNextMetadata,
      page: ({ title, description, canonical, languages }) => ({
        title,
        description,
        alternates: { canonical, ...(languages && { languages }) },
      }),
      restricted: protectedMetadata,
      missing: {},
    },
  })
  type Page = PresentedPage | null
  const forRequest = async (request: Request) => {
    const view = await host.forRequest(request)
    return {
      ...view,
      getPage: async (slug: readonly string[]) => (await view.getPage(slug)) as Page,
    }
  }
  // React's server cache is request-local, so page metadata and body share an authorization decision.
  const pageView = cache(async (href: string) =>
    forRequest(new Request(href, { headers: await headers() })),
  )
  return {
    ...host,
    forRequest,
    /** Use the incoming Next headers with a URL from the application's trusted origin. */
    forPage(url: URL) {
      return pageView(url.href)
    },
    async getPage(slug: readonly string[], routeView?: RouteView<NativePageModule>) {
      return (await host.getPage(slug, routeView)) as Page
    },
    async getPageForRequest(
      slug: readonly string[],
      request: Request,
      routeView?: RouteView<NativePageModule>,
    ) {
      return (await host.getPageForRequest(slug, request, routeView)) as Page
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
