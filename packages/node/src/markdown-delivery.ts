/** Markdown is selected only when explicitly acceptable and at least as preferred as HTML. */
export function prefersMarkdown(accept: string | null | undefined) {
  if (!accept) return false
  let markdown = 0
  let html = 0
  for (const part of accept.toLowerCase().split(",")) {
    const [type = "", ...parameters] = part.split(";").map((item) => item.trim())
    const q = parameters.find((item) => /^q\s*=/.test(item))
    const quality = q === undefined ? 1 : Number(q.slice(q.indexOf("=") + 1))
    if (!Number.isFinite(quality) || quality < 0 || quality > 1) continue
    if (type === "text/markdown" || type === "text/x-markdown")
      markdown = Math.max(markdown, quality)
    else if (type === "text/html" || type === "application/xhtml+xml")
      html = Math.max(html, quality)
  }
  return markdown > 0 && markdown >= html
}

export interface DeploymentPage {
  html: string
  markdown: string
  select?: (params: URLSearchParams) => string | undefined
}

export async function deliverPublicPage(
  request: Request,
  origin: string,
  page: DeploymentPage,
  read: (path: string) => Promise<Response>,
) {
  const markdown = prefersMarkdown(request.headers.get("accept"))
  const asset = markdown
    ? page.select
      ? page.select(new URL(request.url).searchParams)
      : page.markdown
    : page.html
  if (!asset)
    return new Response(
      request.method === "HEAD" ? null : "Documentation unavailable in the selected context.",
      {
        status: 404,
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "cache-control": "no-store",
          vary: "Accept",
        },
      },
    )
  const source = await read(asset)
  if (!source.ok && source.status !== 304) return source
  const headers = new Headers(source.headers)
  const vary = headers.get("vary")
  if (!(vary ?? "").split(",").some((item) => ["accept", "*"].includes(item.trim().toLowerCase())))
    headers.set("vary", vary ? vary + ", Accept" : "Accept")
  headers.set("cache-control", markdown ? "no-store" : "no-cache")
  if (markdown) {
    headers.set("content-type", "text/markdown; charset=utf-8")
    headers.set("content-location", new URL(asset, origin).pathname)
  }
  return new Response(request.method === "HEAD" ? null : source.body, {
    status: source.status,
    headers,
  })
}
