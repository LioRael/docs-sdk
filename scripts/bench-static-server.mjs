import { createServer } from "node:http"
import { once } from "node:events"
import { readFile } from "node:fs/promises"
import { extname, relative, resolve, sep } from "node:path"
import { gzipSync } from "node:zlib"

/** @type {Record<string, string>} */
const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
}
/**
 * @param {string} directory
 * @param {{ cacheControl?: (path: string) => string }} [options]
 */
export async function serve(directory, { cacheControl = () => "no-store" } = {}) {
  const root = resolve(directory)
  /** @type {Map<string, Buffer>} */
  const assets = new Map()
  const server = createServer(async (request, response) => {
    try {
      if (!request.url) throw new Error("Expected a request URL.")
      const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname)
      if (path === "/favicon.ico") {
        response.writeHead(204).end()
        return
      }
      const file = resolve(root, "." + path + (path.endsWith("/") ? "index.html" : ""))
      const inside = relative(root, file)
      if (inside === ".." || inside.startsWith(".." + sep)) throw new Error("Path outside the site")
      const ext = extname(file)
      const type = mime[ext] ?? "application/octet-stream"
      const gzip =
        type !== "font/woff2" &&
        type !== "application/octet-stream" &&
        request.headers["accept-encoding"]?.split(/[, ]+/).includes("gzip")
      const key = JSON.stringify([file, !!gzip])
      let bytes = assets.get(key)
      if (!bytes) {
        const body = await readFile(file)
        bytes = gzip ? gzipSync(body, { level: 6 }) : body
        assets.set(key, bytes)
      }
      response
        .writeHead(200, {
          "Content-Type": type,
          "Content-Length": bytes.length,
          "Cache-Control": cacheControl(path),
          ...(gzip && { "Content-Encoding": "gzip" }),
        })
        .end(bytes)
    } catch {
      response.writeHead(404).end()
    }
  })
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const address = server.address()
  if (!address || typeof address === "string") throw new Error("Expected a local TCP server.")
  return { server, origin: "http://127.0.0.1:" + address.port }
}
