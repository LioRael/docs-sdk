import { docs } from "../../../../lib/docs"

export async function GET(request: Request, { params }: { params: Promise<{ slug: string[] }> }) {
  const context = await docs.getAgentContext((await params).slug, new URL(request.url).searchParams.get("section") ?? undefined)
  return context ? Response.json(context) : new Response(null, { status: 404 })
}
