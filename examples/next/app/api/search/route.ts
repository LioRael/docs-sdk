import { docs } from "../../../lib/docs"

export async function GET(request: Request) {
  const text = new URL(request.url).searchParams.get("q")?.trim() ?? ""
  const view = await docs.forRequest(request)
  const hits =
    text && text.length <= 300
      ? await (view.runtime?.search(text, { limit: 8 }) ?? view.search(text, { limit: 8 }))
      : []
  return view.response(JSON.stringify(hits), {
    headers: { "content-type": "application/json; charset=utf-8" },
  })
}
