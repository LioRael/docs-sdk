import { renderToStream } from "@solidjs/web"
import type { Identity } from "@docs-sdk-dev/core"
import type { Manifest } from "@docs-sdk-dev/core/reader"
import type { openPinnedReader } from "@docs-sdk-dev/core/document-reader"
import { ProductHelp } from "./help.tsx"

export async function renderHelp(manifest: Manifest, readText: (path: string) => Promise<string>, identity: Identity,
  href?: (route: string) => string | undefined) {
  return await renderToStream(() => <main><ProductHelp manifest={manifest} readText={readText} identity={identity} href={href} /></main>)
}

type Publication = Awaited<ReturnType<typeof openPinnedReader>>
const privateHeaders = { "Cache-Control": "private, no-store", Vary: "Authorization, Cookie" }

/** Mount a help panel on host-owned routes against the pinned publication selected for this request. */
export function createPrivateHelpHandler(host: {
  identity(pathname: string): Identity | undefined
  href(route: string): string | undefined
  authorize(request: Request): Promise<Publication | null>
  fallback(request: Request): Promise<Response>
}) {
  return async (request: Request) => {
    const identity = host.identity(new URL(request.url).pathname)
    if (!identity) return host.fallback(request)
    if (request.method !== "GET" && request.method !== "HEAD")
      return new Response(null, { status: 405, headers: { ...privateHeaders, Allow: "GET, HEAD" } })
    const publication = await host.authorize(request)
    if (!publication) return new Response(null, { status: 403, headers: privateHeaders })
    if (publication.reader.resolve(identity).status !== "exact")
      return new Response(null, { status: 404, headers: privateHeaders })
    const headers = { ...privateHeaders, "Content-Type": "text/html; charset=utf-8" }
    if (request.method === "HEAD") return new Response(null, { headers })
    const html = await renderHelp(publication.manifest, publication.readText, identity, host.href)
    return new Response("<!doctype html>" + html, { headers })
  }
}
