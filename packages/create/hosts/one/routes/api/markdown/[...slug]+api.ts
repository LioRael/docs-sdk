import { docs } from "../../../lib/docs"

export async function GET(_request: Request, { params }: { params: { slug: string[] } }) {
  const markdown = await docs.getMarkdown(params.slug)
  return markdown === undefined
    ? new Response(null, { status: 404 })
    : new Response(markdown, { headers: { "content-type": "text/markdown; charset=utf-8" } })
}
