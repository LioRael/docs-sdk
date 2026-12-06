import type { APIRoute } from "astro"
import { readAgentContext } from "@docs-sdk-dev/web/runtime"
import { requestPublication, resolvePage, staticPaths } from "../../publication"

export const getStaticPaths = () => staticPaths().filter(({ params }) => params.slug)

export const GET: APIRoute = async ({ params, request, url, isPrerendered }) => {
  const headers = new Headers()
  const session = await requestPublication(() => request, headers)
  const query = isPrerendered ? undefined : url.searchParams
  const page = resolvePage(params.slug, session, query)
  const context =
    page?.status === "exact"
      ? await readAgentContext(page, query?.get("section") ?? undefined)
      : null
  return context
    ? Response.json(context, { headers })
    : new Response(null, { status: 404, headers })
}
