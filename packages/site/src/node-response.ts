import type { IncomingMessage, ServerResponse } from "node:http"
import { Writable } from "node:stream"

export function requestHeaders(request: IncomingMessage) {
  const headers = new Headers()
  for (let i = 0; i < request.rawHeaders.length; i += 2)
    headers.append(request.rawHeaders[i]!, request.rawHeaders[i + 1]!)
  return headers
}

export async function writeWebResponse(
  request: IncomingMessage,
  response: ServerResponse,
  result: Response,
) {
  const headers: Record<string, string | string[]> = Object.fromEntries(result.headers)
  const cookies = result.headers.getSetCookie()
  if (cookies.length) headers["set-cookie"] = cookies
  response.writeHead(result.status, headers)
  if (!result.body || request.method === "HEAD") {
    await result.body?.cancel()
    response.end()
    return
  }
  await result.body.pipeTo(Writable.toWeb(response))
}
