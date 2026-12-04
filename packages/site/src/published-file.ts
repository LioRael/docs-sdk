import { createReadStream } from "node:fs"
import type { IncomingMessage, ServerResponse } from "node:http"
import { pipeline } from "node:stream/promises"
import { constants, createBrotliCompress, createGzip } from "node:zlib"
export { prefersMarkdown } from "@docs-sdk-dev/node/internal/markdown-delivery"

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
  ".avif": "image/avif",
  ".pdf": "application/pdf",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".map": "application/json",
}

type Encoding = "br" | "gzip" | "identity"

function preferredEncoding(accept: string | undefined, size: number): Encoding | undefined {
  const accepted = new Map<string, number>()
  for (const item of accept?.split(",") ?? []) {
    const [coding, weight] = item.trim().toLowerCase().split(";")
    if (!coding) continue
    const quality = weight?.trim().match(/^q\s*=\s*([01](?:\.\d{0,3})?)$/)?.[1]
    accepted.set(coding.trim(), weight === undefined ? 1 : Math.min(1, Number(quality) || 0))
  }
  const wildcard = accepted.get("*")
  const identity = accepted.get("identity") ?? (wildcard === 0 ? 0 : undefined)
  if (size < 1024 && identity !== 0) return "identity"
  const brotli = accepted.get("br") ?? wildcard ?? 0
  const gzip = accepted.get("gzip") ?? wildcard ?? 0
  const best = Math.max(brotli, gzip)
  if (identity !== undefined && identity > best) return "identity"
  if (best > 0) return brotli >= gzip ? "br" : "gzip"
  return identity === 0 ? undefined : "identity"
}

function compression(encoding: Exclude<Encoding, "identity">) {
  return encoding === "br"
    ? createBrotliCompress({ params: { [constants.BROTLI_PARAM_QUALITY]: 4 } })
    : createGzip({ level: 4 })
}

function representation(
  request: IncomingMessage,
  type: string,
  size: number,
  cacheControl: string,
  extraHeaders?: Readonly<Record<string, string>>,
) {
  // Shared, read-only representations can negotiate compression independently of request identity.
  const privateDelivery = /(?:^|,)\s*(?:private|no-store)\b/i.test(cacheControl)
  const negotiatesEncoding =
    !privateDelivery &&
    !/(?:^|,)\s*no-transform\b/i.test(cacheControl) &&
    /^(?:text\/|application\/(?:json|javascript|xml)\b|image\/svg\+xml\b)/i.test(type)
  const encoding = negotiatesEncoding
    ? preferredEncoding(request.headers["accept-encoding"], size)
    : "identity"
  const vary = extraHeaders?.vary
  const encodingVary = !vary
    ? "Accept-Encoding"
    : /(?:^|,)\s*(?:Accept-Encoding|\*)\s*(?:,|$)/i.test(vary)
      ? vary
      : vary + ", Accept-Encoding"
  const headers = {
    "content-type": type,
    "cache-control": cacheControl,
    ...extraHeaders,
    ...(negotiatesEncoding && { vary: encodingVary }),
  }
  return { encoding, headers, privateDelivery }
}

/** Deliver public request-time HTML with the same negotiation used for published text assets. */
export async function sendHtml(
  request: IncomingMessage,
  response: ServerResponse,
  status: number,
  body: string,
  cacheControl: string,
  vary: string,
) {
  const size = Buffer.byteLength(body)
  const { encoding, headers } = representation(
    request,
    publishedTypes[".html"]!,
    size,
    cacheControl,
    { vary },
  )
  if (!encoding) {
    response.writeHead(406, { ...headers, "cache-control": "no-store" }).end()
    return
  }
  response.writeHead(status, {
    ...headers,
    ...(encoding === "identity" ? { "content-length": size } : { "content-encoding": encoding }),
  })
  if (request.method === "HEAD") response.end()
  else if (encoding === "identity") response.end(body)
  else {
    const stream = compression(encoding)
    const finished = pipeline(stream, response)
    stream.end(body)
    try {
      await finished
    } catch (error) {
      if (!response.destroyed) throw error
    }
  }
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
  const { encoding, headers, privateDelivery } = representation(request, type, size, cacheControl, {
    ...extraHeaders,
    ...(media && { "accept-ranges": "bytes" }),
  })
  if (!encoding) {
    response.writeHead(406, { ...headers, "cache-control": "no-store" }).end()
    return
  }
  const validator = extraHeaders?.etag
  if (
    !privateDelivery &&
    validator &&
    request.headers["if-none-match"]
      ?.split(",")
      .some(
        (tag) =>
          tag.trim() === "*" || tag.trim().replace(/^W\//, "") === validator.replace(/^W\//, ""),
      )
  ) {
    response.writeHead(304, headers).end()
    return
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
    ...(encoding === "identity"
      ? { "content-length": end - start + 1 }
      : { "content-encoding": encoding }),
    ...(range && { "content-range": `bytes ${start}-${end}/${size}` }),
  })
  if (request.method === "HEAD" || (size === 0 && encoding === "identity")) {
    response.end()
    return
  }
  try {
    const data = size === 0 ? createReadStream(file) : createReadStream(file, { start, end })
    if (encoding === "identity") await pipeline(data, response)
    else await pipeline(data, compression(encoding), response)
  } catch (error) {
    if (!response.destroyed) response.destroy(error instanceof Error ? error : undefined)
  }
}
