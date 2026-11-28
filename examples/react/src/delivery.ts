import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { type openPinnedReader } from "@docs-sdk-dev/core/document-reader"
import { parseContentMarkdown, projectContent } from "@docs-sdk-dev/core/content"

type Publication = Awaited<ReturnType<typeof openPinnedReader>>

/** Shared Fetch handler. The host chooses routes to render on demand and serves other assets itself. */
export function createPortalHandler(publication: Publication, options: {
  renderOnRequest(scope: string): boolean
  serveAsset(request: Request): Promise<Response>
}) {
  return async (request: Request) => {
    if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } })
    const url = new URL(request.url)
    const route = publication.reader.route(url.pathname)
    if (route.status === "not-found") return options.serveAsset(request)
    if (route.status === "redirect") {
      const target = new URL(route.to, url.origin)
      if (!target.search && target.origin === url.origin) target.search = url.search
      return Response.redirect(target, 301)
    }
    const page = route.document
    const dynamic = options.renderOnRequest(page.identity.scope)
    const headers = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": dynamic ? "private, no-store" : "no-cache" }
    if (request.method === "HEAD") return new Response(null, { headers })
    if (!dynamic) return new Response(await publication.readText(page.route.slice(1) + "index.html"), { headers })
    const document = await publication.reader.read(page.identity)
    if (!document) throw new Error("The pinned publication has no Markdown for " + page.key)
    const content = projectContent(parseContentMarkdown(document.markdown).content)
    const html = renderToStaticMarkup(h("html", { lang: page.identity.dimensions.locale },
      h("head", null, h("title", null, page.title)), h("body", null, h("main", { dangerouslySetInnerHTML: { __html: content.html } }))))
    return new Response("<!doctype html>" + html, { headers })
  }
}
