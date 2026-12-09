import { docs } from "../../../lib/docs"

export async function GET(request: Request, { params }: { params: { slug: string[] } }) {
  const section = new URL(request.url).searchParams.get("section") ?? undefined
  const context = await docs.getAgentContext(params.slug, section)
  return context ? Response.json(context) : new Response(null, { status: 404 })
}
