import type { APIRoute } from "astro"
import { requestPublication, resolvePage, staticPaths } from "../../publication"

export const getStaticPaths = () => staticPaths().filter(({ params }) => params.slug)

export const GET: APIRoute = async ({ params, request, url, isPrerendered }) => {
  const headers = new Headers({ "content-type": "text/plain; charset=utf-8" })
  const session = await requestPublication(() => request, headers)
  const page = resolvePage(params.slug, session, isPrerendered ? undefined : url.searchParams)
  const content = page?.status === "exact" ? await page.read() : undefined
  return content
    ? new Response(content.markdown, { headers })
    : new Response(null, { status: 404, headers })
}
