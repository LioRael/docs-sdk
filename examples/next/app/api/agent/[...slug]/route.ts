import { docs } from "../../../../lib/docs"

export async function GET(request: Request, { params }: { params: Promise<{ slug: string[] }> }) {
  const view = await docs.forRequest(request)
  const context = await view.getAgentContext(
    (await params).slug,
    new URL(request.url).searchParams.get("section") ?? undefined,
  )
  return context
    ? view.response(JSON.stringify(context), {
        headers: { "content-type": "application/json; charset=utf-8" },
      })
    : view.response(null, { status: 404 })
}
