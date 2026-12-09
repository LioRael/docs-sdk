import { createMiddleware } from "one"
import { prefersMarkdown } from "@docs-sdk-dev/node/internal/web-serving"
import { docs } from "../lib/docs"

/** Answer agents that ask a page for Markdown. */
export default createMiddleware(async ({ request, next }) => {
  if (request.method !== "GET" && request.method !== "HEAD") return next()
  if (!prefersMarkdown(request.headers.get("accept"))) return next()
  const { pathname } = new URL(request.url)
  if (pathname.startsWith("/api/") || pathname.startsWith("/resource-assets/")) return next()
  const markdown = await docs.getMarkdown(
    pathname.split("/").filter(Boolean).map(decodeURIComponent),
  )
  if (markdown === undefined) return next()
  return new Response(request.method === "HEAD" ? null : markdown, {
    headers: { "content-type": "text/markdown; charset=utf-8", vary: "Accept" },
  })
})
