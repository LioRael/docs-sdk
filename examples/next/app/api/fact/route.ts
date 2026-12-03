import { docs } from "../../../lib/docs"

export async function GET(request: Request) {
  const facts = await docs.forRequest(request)
  const id = new URL(request.url).searchParams.get("id")
  if (!id || id.length > 300) return facts.response(null, { status: 400 })
  const fact = await facts.resolveFact(id)
  if (fact.status !== "exact") return facts.response(null, { status: 404 })
  return facts.response(JSON.stringify(fact.value), {
    headers: { "content-type": "application/json; charset=utf-8" },
  })
}
