import { createServer, type ServerResponse } from "node:http"
import { once } from "node:events"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { isDocsError } from "@docs-sdk-dev/core"

/** The environment variable that tells the Next dev server where `devNext` publishes build events. */
export const devEventsVariable = "DOCS_SDK_DEV_EVENTS"

/** The same messages `docs dev` sends its pages: a build made `revision` current, or a build failed. */
export type DevMessage =
  | { type: "built"; revision: string; documents: number }
  | { type: "failed"; code: string; message: string; source?: string; line?: number }

/** Describe a failed build for open pages without its stack trace. */
export function devFailure(error: unknown): Extract<DevMessage, { type: "failed" }> {
  const location = isDocsError(error) ? error.location : {}
  return {
    type: "failed",
    code: isDocsError(error) ? error.code : "DOCS_BUILD_FAILED",
    message: error instanceof Error ? error.message : String(error),
    ...(location.source ? { source: location.source } : {}),
    ...(location.line ? { line: location.line } : {}),
  }
}

const layouts = ["app", "src/app"].flatMap((folder) =>
  ["tsx", "jsx", "ts", "js"].map((extension) => join(folder, "layout." + extension)),
)

/**
 * The hint `devNext` prints when open pages would not refresh after a rebuild: the App Router's root layout exists
 * but never names `DocsDevRefresh`. Undefined when the layout renders it or no root layout is found.
 */
export async function devRefreshHint(root: string) {
  for (const layout of layouts) {
    const source = await readFile(join(root, layout), "utf8").catch(() => undefined)
    if (source === undefined) continue
    if (source.includes("DocsDevRefresh")) return
    return (
      `Open pages won't refresh after rebuilds: ${layout} doesn't render DocsDevRefresh. Add ` +
      `\`import { DocsDevRefresh } from "@docs-sdk-dev/next/server"\` and render ` +
      `\`<DocsDevRefresh docs={docs} />\` in its <body>.`
    )
  }
}

const loopback = new Set(["localhost", "127.0.0.1", "[::1]"])

function loopbackOrigin(origin: string | undefined) {
  if (!origin) return
  try {
    const url = new URL(origin)
    return /^https?:$/.test(url.protocol) && loopback.has(url.hostname) ? url.origin : undefined
  } catch {
    return
  }
}

/**
 * Serve build events to open pages over Server-Sent Events on a loopback port. Pages live on the Next dev origin,
 * so the stream allows cross-origin reads from loopback origins only.
 */
export async function serveDevEvents() {
  const clients = new Set<ServerResponse>()
  let built: Extract<DevMessage, { type: "built" }> | undefined
  let failed: Extract<DevMessage, { type: "failed" }> | undefined
  let host = ""
  const write = (response: ServerResponse, message: DevMessage) =>
    response.write(`data: ${JSON.stringify(message)}\n\n`)
  const server = createServer((request, response) => {
    // A page on another host name that resolves to this address cannot read the stream.
    if (request.headers.host !== host) return response.writeHead(421).end()
    if (new URL(request.url ?? "/", "http://localhost").pathname !== "/__docs/events")
      return response.writeHead(404).end()
    const origin = loopbackOrigin(request.headers.origin)
    response.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-store",
      connection: "keep-alive",
      ...(origin && { "access-control-allow-origin": origin, vary: "origin" }),
    })
    response.write(": connected\n\n")
    // A page compares the current build with the one it rendered, so a build that finished while it loaded is not
    // missed. A page opened while the last build had failed sees the error at once.
    if (built) write(response, built)
    if (failed) write(response, failed)
    clients.add(response)
    request.on("close", () => clients.delete(response))
  })
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const address = server.address()
  if (!address || typeof address === "string") throw new Error("Expected a loopback port.")
  host = `127.0.0.1:${address.port}`
  const send = (message: DevMessage) => {
    for (const response of clients) write(response, message)
  }
  return {
    url: `http://${host}/__docs/events`,
    /** How many open pages are listening for builds. */
    listeners: () => clients.size,
    built(revision: string, documents: number) {
      built = { type: "built", revision, documents }
      failed = undefined
      send(built)
    },
    failed(error: unknown) {
      failed = devFailure(error)
      send(failed)
    },
    async close() {
      for (const response of clients) response.end()
      clients.clear()
      server.closeAllConnections()
      await new Promise<void>((done) => server.close(() => done()))
    },
  }
}
