import { docs } from "../../../../lib/docs.js"

export async function GET(request, { params }) {
  const view = await docs.forRequest(request)
  const markdown = await view.getMarkdown((await params).slug)
  return markdown === undefined
    ? view.response(null, { status: 404 })
    : view.response(markdown, { headers: { "content-type": "text/markdown; charset=utf-8" } })
}
