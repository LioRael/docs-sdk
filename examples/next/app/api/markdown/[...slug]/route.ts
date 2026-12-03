import { docs } from "../../../../lib/docs"

export async function GET(request: Request, { params }: { params: Promise<{ slug: string[] }> }) {
  const view = await docs.forRequest(request)
  const markdown = await view.getMarkdown((await params).slug)
  return markdown === undefined
    ? view.response(null, { status: 404 })
    : view.response(markdown, { headers: { "content-type": "text/markdown; charset=utf-8" } })
}
