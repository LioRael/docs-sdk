import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import type { IncomingMessage, ServerResponse } from "node:http"
import { openPinnedReader } from "@docs-sdk-dev/core/document-reader"

const directory = fileURLToPath(new URL("./publication/", import.meta.url))
const pin = process.env.INVENTORY_SHA256!
let publication: Awaited<ReturnType<typeof openPinnedReader>> | undefined

export default async function handler(request: IncomingMessage, response: ServerResponse) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end()
    return
  }
  publication ??= await openPinnedReader(pin, {
    readBytes: (path) => readFile(join(directory, path)),
    sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
  })
  const path = new URL(request.url ?? "/", "http://localhost").searchParams.get("route")
  const pathname = path?.split(/[?#]/, 1)[0]
  const result = pathname === undefined ? null : publication.reader.route(pathname)
  if (!result || result.status === "not-found") {
    response.writeHead(path === null ? 400 : 404).end()
    return
  }
  if (result.status === "redirect") {
    const location = result.to.startsWith("/")
      ? "?route=" + encodeURIComponent(result.to)
      : result.to
    response.writeHead(308, { Location: location }).end()
    return
  }
  const headers = {
    "Content-Type": "text/markdown; charset=utf-8",
    "X-Docs-Build-Revision": publication.buildRevision,
  }
  if (request.method === "HEAD") {
    response.writeHead(200, headers).end()
    return
  }
  const document = await publication.reader.read(result.document.identity)
  response.writeHead(200, headers).end(document!.markdown)
}
