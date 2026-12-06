import { renderToStream } from "@solidjs/web"
import type { Identity } from "@docs-sdk-dev/core"
import type { Manifest } from "@docs-sdk-dev/reader"
import { createDocsRuntime, readAgentContext } from "@docs-sdk-dev/web/runtime"
import { type DocsRuntime, type RuntimeReader } from "@docs-sdk-dev/solid"
import { ProductHelp } from "./help.tsx"

export async function renderHelp(
  manifest: Manifest,
  readText: (path: string) => Promise<string>,
  identity: Identity,
  href?: (route: string) => string | undefined,
) {
  return renderRuntimeHelp(createDocsRuntime({ reader: { manifest, readText } }), identity, href)
}

function renderRuntimeHelp(
  runtime: DocsRuntime,
  identity: Identity,
  href?: (route: string) => string | undefined,
) {
  return renderToStream(() => (
    <main>
      <ProductHelp runtime={runtime} identity={identity} href={href} />
    </main>
  ))
}

const privateHeaders = { "Cache-Control": "private, no-store", Vary: "Authorization, Cookie" }

/** Mount a help panel on host-owned routes against the pinned publication selected for this request. */
export function createPrivateHelpHandler(host: {
  identity(pathname: string): Identity | undefined
  href(route: string): string | undefined
  authorize(request: Request): Promise<RuntimeReader | null>
  fallback(request: Request): Promise<Response>
}) {
  return async (request: Request) => {
    const url = new URL(request.url)
    const identity = host.identity(url.pathname)
    if (!identity) return host.fallback(request)
    if (request.method !== "GET" && request.method !== "HEAD")
      return new Response(null, { status: 405, headers: { ...privateHeaders, Allow: "GET, HEAD" } })
    const publication = await host.authorize(request)
    if (!publication) return new Response(null, { status: 403, headers: privateHeaders })
    const runtime = createDocsRuntime({
      reader: publication,
      visibility: "protected",
      signal: request.signal,
    })
    try {
      const page = runtime.resolvePage({ identity, match: "exact" })
      const headers = { ...privateHeaders, Vary: privateHeaders.Vary + ", Accept" }
      if (page.status !== "exact") return new Response(null, { status: 404, headers })
      if (request.headers.get("accept") === "application/json") {
        const context = await readAgentContext(page, url.searchParams.get("section") ?? undefined)
        if (!context) return new Response(null, { status: 404, headers })
        return new Response(request.method === "HEAD" ? null : JSON.stringify(context), {
          headers: { ...headers, "Content-Type": "application/json" },
        })
      }
      const htmlHeaders = { ...headers, "Content-Type": "text/html; charset=utf-8" }
      if (request.method === "HEAD") return new Response(null, { headers: htmlHeaders })
      const html = await renderRuntimeHelp(runtime, identity, host.href)
      return new Response("<!doctype html>" + html, { headers: htmlHeaders })
    } finally {
      runtime.dispose()
    }
  }
}
