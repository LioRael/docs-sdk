import { docs } from "../../../lib/docs.js"

export async function GET(request) {
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? ""
  return Response.json(query && query.length <= 200 ? await docs.search(query, { limit: 12 }) : [])
}
