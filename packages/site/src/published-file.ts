import { createReadStream } from "node:fs"
import type { IncomingMessage, ServerResponse } from "node:http"
import { pipeline } from "node:stream/promises"

export const publishedTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".ogv": "video/ogg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".map": "application/json",
}

/**
 * Whether a request asks for Markdown rather than HTML, as agents do with `Accept: text/markdown`. Markdown must be
 * named and weigh at least as much as HTML; wildcards and browsers' usual headers keep HTML.
 */
export function prefersMarkdown(accept: string | undefined) {
  if (!accept) return false
  let markdown = 0
  let html = 0
  for (const part of accept.toLowerCase().split(",")) {
    const [type = "", ...parameters] = part.split(";").map((item) => item.trim())
    const q = parameters.find((item) => item.startsWith("q="))
    const quality = q === undefined ? 1 : Number(q.slice(2))
    if (!Number.isFinite(quality)) continue
    if (type === "text/markdown" || type === "text/x-markdown")
      markdown = Math.max(markdown, quality)
    else if (type === "text/html" || type === "application/xhtml+xml")
      html = Math.max(html, quality)
  }
  return markdown > 0 && markdown >= html
}

/** Stream published bytes, including the single ranges used by browser media players. */
export async function sendAsset(
  request: IncomingMessage,
  response: ServerResponse,
  file: string,
  type: string,
  size: number,
  cacheControl: string,
  extraHeaders?: Readonly<Record<string, string>>,
) {
  const media = /^(?:audio|video)\//.test(type)
  const range =
    media && request.method === "GET" && !request.headers["if-range"]
      ? /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? "")
      : null
  const headers = {
    "content-type": type,
    "cache-control": cacheControl,
    ...extraHeaders,
    ...(media && { "accept-ranges": "bytes" }),
  }
  const start = range ? (range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))) : 0
  const end = range?.[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1
  if (range && (!Number.isSafeInteger(start) || start > end)) {
    response.writeHead(416, { ...headers, "content-range": `bytes */${size}` })
    response.end()
    return
  }
  response.writeHead(range ? 206 : 200, {
    ...headers,
    "content-length": end - start + 1,
    ...(range && { "content-range": `bytes ${start}-${end}/${size}` }),
  })
  if (request.method === "HEAD" || size === 0) {
    response.end()
    return
  }
  try {
    await pipeline(createReadStream(file, { start, end }), response)
  } catch (error) {
    if (!response.destroyed) response.destroy(error instanceof Error ? error : undefined)
  }
}
