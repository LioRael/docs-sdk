import { localeDimension } from "@docs-sdk-dev/core/reader"
import { docs } from "../../../lib/docs.js"

export async function GET(request) {
  const { searchParams } = new URL(request.url)
  const query = searchParams.get("q")?.trim() ?? ""
  if (!query || query.length > 200) return Response.json([])
  const view = await docs.forRequest(request)
  const locale = searchParams.get("locale")?.slice(0, 64)
  const product = searchParams.get("product") ?? undefined
  const context = locale ? { [localeDimension(view.manifest.dimensionPolicy)]: locale } : undefined
  return Response.json(await view.search(query, { locale, context, product, limit: 12 }))
}
