import { createSearch, type SearchIndex } from "@docs-sdk-dev/reader/search"
import { createSemanticLoader, type openPinnedReader } from "@docs-sdk-dev/reader"

type Publication = Awaited<ReturnType<typeof openPinnedReader>>

/** Each publication contains only the documents and facts its audience may read. The host reauthorizes every request. */
export function createPrivateKnowledgeHandler(
  authorize: (request: Request) => Promise<Publication | null>,
) {
  const searches = new WeakMap<Publication, ReturnType<typeof createSearch>>()
  const graphs = new WeakMap<Publication, ReturnType<typeof createSemanticLoader>>()
  const headers = { "Cache-Control": "private, no-store", Vary: "Authorization, Cookie" }
  return async (request: Request) => {
    if (request.method !== "GET")
      return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } })
    const publication = await authorize(request)
    if (!publication) return new Response(null, { status: 403, headers })
    const url = new URL(request.url)
    const locale = url.searchParams.get("locale")
    const context: Record<string, string> = locale ? { locale } : {}
    if (url.pathname === "/search" && publication.manifest.search) {
      let search = searches.get(publication)
      if (!search) {
        const index = JSON.parse(
          await publication.readText(publication.manifest.search.path),
        ) as SearchIndex
        search = createSearch(index)
        searches.set(publication, search)
      }
      return Response.json(search.query(url.searchParams.get("q") ?? "", { context }), { headers })
    }
    if (url.pathname === "/trace" && publication.manifest.semantic) {
      const id = url.searchParams.get("id")
      if (!id) return new Response(null, { status: 400, headers })
      let graph = graphs.get(publication)
      if (!graph) {
        graph = createSemanticLoader(publication.manifest.semantic, publication.readText)
        graphs.set(publication, graph)
      }
      return Response.json(await graph.trace(id, context, { maxSteps: 64 }), { headers })
    }
    return new Response(null, { status: 404, headers })
  }
}
