import type { APIRoute } from "astro"
import { publicRuntime, requestPublication } from "../publication"

export const GET: APIRoute = async ({ request, url }) => {
  const headers = new Headers()
  const session = await requestPublication(() => request, headers)
  const query = url.searchParams.get("q")?.trim().slice(0, 200)
  const runtime = session?.runtime ?? publicRuntime
  const results = query ? await runtime.search(query, { limit: 10 }) : []
  return Response.json(results, { headers })
}
