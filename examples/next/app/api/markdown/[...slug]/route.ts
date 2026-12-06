import { sharedPageContext } from "@docs-sdk-dev/reader"
import { docs } from "../../../../lib/docs"

export async function GET(request: Request, { params }: { params: Promise<{ slug: string[] }> }) {
  const view = await docs.forRequest(request)
  const { searchParams } = new URL(request.url)
  const markdown = await view.getMarkdown(
    (await params).slug,
    sharedPageContext({}, searchParams.get("pm"), searchParams),
  )
  return markdown === undefined
    ? view.response(null, { status: 404 })
    : view.response(markdown, { headers: { "content-type": "text/markdown; charset=utf-8" } })
}
