import { docs } from "../../../../lib/docs.js"

export async function GET(request, { params }) {
  const section = new URL(request.url).searchParams.get("section") ?? undefined
  const context = await docs.getAgentContext((await params).slug, section)
  return context ? Response.json(context) : new Response(null, { status: 404 })
}
