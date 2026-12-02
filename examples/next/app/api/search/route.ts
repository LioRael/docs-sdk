import { docs } from "../../../lib/docs"

export async function GET(request: Request) {
  const text = new URL(request.url).searchParams.get("q")?.trim() ?? ""
  return Response.json(text && text.length <= 300 ? await docs.search(text, { limit: 8 }) : [])
}
