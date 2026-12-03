import { docs } from "../../../../lib/docs.js"

export async function GET(_request, { params }) {
  const plan = await docs.getIslandPreloadPlan((await params).slug)
  if (!plan) return new Response(null, { status: 404 })
  return Response.json(plan, {
    headers: { "cache-control": "public, max-age=60", "x-content-type-options": "nosniff" },
  })
}
