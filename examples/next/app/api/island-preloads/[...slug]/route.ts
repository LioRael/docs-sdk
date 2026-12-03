import { docs } from "../../../../lib/docs"

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string[] }> }) {
  const plan = await docs.getIslandPreloadPlan((await params).slug)
  if (!plan) return new Response(null, { status: 404 })
  return Response.json(plan, {
    headers: { "cache-control": "public, max-age=60", "x-content-type-options": "nosniff" },
  })
}
