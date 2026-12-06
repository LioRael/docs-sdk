import type { APIRoute } from "astro"
import { resolvePage, staticPaths } from "../../publication"

export const getStaticPaths = () => staticPaths().filter(({ params }) => params.slug)

export const GET: APIRoute = async ({ params }) => {
  const page = resolvePage(params.slug)
  const content = page?.status === "exact" ? await page.read() : undefined
  return content
    ? new Response(content.markdown, { headers: { "content-type": "text/plain; charset=utf-8" } })
    : new Response(null, { status: 404 })
}
