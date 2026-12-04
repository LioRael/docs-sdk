import { localeDimension } from "@docs-sdk-dev/core/reader"
import { docs } from "../../../lib/docs"

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const text = searchParams.get("q")?.trim() ?? ""
  const view = await docs.forRequest(request)
  const locale = searchParams.get("locale")?.slice(0, 64)
  const product = searchParams.get("product") ?? undefined
  const context = locale ? { [localeDimension(view.manifest.dimensionPolicy)]: locale } : undefined
  const options = { locale, context, product, limit: 8 }
  const hits =
    text && text.length <= 300
      ? await (view.runtime?.search(text, options) ?? view.search(text, options))
      : []
  return view.response(JSON.stringify(hits), {
    headers: { "content-type": "application/json; charset=utf-8" },
  })
}
