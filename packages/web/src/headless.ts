import {
  createDocsRuntime,
  type PageRequest,
  type ReaderRuntimeOptions,
  type ResolvedDocument,
  type RuntimeSearchOptions,
} from "./runtime.js"

export type HeadlessPage = ResolvedDocument

/** Mount nothing. The caller owns routes, markup, event handlers and styles. */
export function createHeadlessDocs(options: ReaderRuntimeOptions) {
  const runtime = createDocsRuntime(options)
  const documentsByRoute = new Map(runtime.manifest.documents.map((doc) => [doc.route, doc]))
  const resolvePage = (request: PageRequest) => runtime.resolvePage(request)
  return {
    resolvePage,
    /** Resolve a canonical manifest route; aliases and URL parsing belong to the host. */
    resolveRoute(route: string) {
      const document = documentsByRoute.get(route)
      return document
        ? runtime.resolvePage({ identity: document.identity, match: "exact" })
        : { status: "not-found" as const }
    },
    /** Search within the selected edition; an explicit Context can refine the query. */
    search(
      query: string,
      { page, ...queryOptions }: RuntimeSearchOptions & { page?: HeadlessPage } = {},
    ) {
      return runtime.search(query, {
        ...queryOptions,
        context: { ...page?.reading.effective, ...queryOptions.context },
      })
    },
    dispose: runtime.dispose,
  }
}
