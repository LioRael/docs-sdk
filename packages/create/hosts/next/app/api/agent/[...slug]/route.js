import { docs } from "../../../../lib/docs.js"

export async function GET(request, { params }) {
  const view = await docs.forRequest(request)
  const section = new URL(request.url).searchParams.get("section") ?? undefined
  const context = await view.getAgentContext((await params).slug, section)
  return context
    ? view.response(JSON.stringify(context), {
        headers: { "content-type": "application/json; charset=utf-8" },
      })
    : view.response(null, { status: 404 })
}
