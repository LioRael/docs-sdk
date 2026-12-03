import { createServer } from "node:http"
import { Writable } from "node:stream"
import { createPortalHandler } from "./delivery.js"

/** Bind mixed delivery to Node HTTP. Use the configured public origin when constructing redirects. */
export function createPortalServer(
  origin: string,
  ...options: Parameters<typeof createPortalHandler>
) {
  return createFetchServer(origin, createPortalHandler(...options))
}

export function createFetchServer(origin: string, handle: (request: Request) => Promise<Response>) {
  return createServer(async (incoming, outgoing) => {
    try {
      const path = incoming.url ?? "/"
      if (!path.startsWith("/") || path.startsWith("//")) {
        outgoing.writeHead(400).end()
        return
      }
      const url = new URL(origin)
      const target = new URL(path, url)
      if (target.origin !== url.origin) {
        outgoing.writeHead(400).end()
        return
      }
      const headers = new Headers()
      for (let i = 0; i < incoming.rawHeaders.length; i += 2)
        headers.append(incoming.rawHeaders[i]!, incoming.rawHeaders[i + 1]!)
      const method = incoming.method
      if (method !== "GET" && method !== "HEAD") {
        outgoing.writeHead(405, { Allow: "GET, HEAD" }).end()
        return
      }
      const response = await handle(new Request(target, { method, headers }))
      outgoing.writeHead(response.status, Object.fromEntries(response.headers))
      if (response.body && method !== "HEAD") await response.body.pipeTo(Writable.toWeb(outgoing))
      else outgoing.end()
    } catch {
      if (outgoing.headersSent) outgoing.destroy()
      else outgoing.writeHead(500).end()
    }
  })
}
