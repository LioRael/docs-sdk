import { createHash } from "node:crypto"
import { createServer } from "node:http"
import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { openPinnedReader } from "@docs-sdk-dev/core/reader"

const require = createRequire(import.meta.url)
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sessions API</title><link rel="stylesheet" href="/swagger-ui.css"></head><body><main id="reference"></main>
<script src="/swagger-ui-bundle.js"></script><script>
SwaggerUIBundle({ url: "/openapi.json", dom_id: "#reference", validatorUrl: null, supportedSubmitMethods: ["post"] })
</script></body></html>`

/** The host serves an immutable published contract and implements one local demonstration endpoint. */
export async function createApiClientServer(directory: string, inventoryRevision: string) {
  const publication = await openPinnedReader(inventoryRevision, {
    readBytes: path => readFile(resolve(directory, path)), sha256: bytes => createHash("sha256").update(bytes).digest("hex"),
  })
  const specification = await publication.readText("downloads/sessions.openapi.json")
  const assets = new Map([
    ["/swagger-ui-bundle.js", { type: "text/javascript", path: require.resolve("swagger-ui-dist/swagger-ui-bundle.js") }],
    ["/swagger-ui.css", { type: "text/css", path: require.resolve("swagger-ui-dist/swagger-ui.css") }],
  ])
  return createServer(async (request, response) => {
    try {
      if (request.method === "POST" && request.url === "/session") {
        request.resume()
        response.writeHead(204).end()
      } else if (request.method !== "GET") response.writeHead(405).end()
      else if (request.url === "/") response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(html)
      else if (request.url === "/openapi.json") response.writeHead(200, { "Content-Type": "application/json" }).end(specification)
      else {
        const asset = assets.get(request.url ?? "")
        if (!asset) { response.writeHead(404).end(); return }
        const bytes = await readFile(asset.path)
        response.writeHead(200, { "Content-Type": asset.type }).end(bytes)
      }
    } catch { response.writeHead(500).end() }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , directory, inventoryRevision] = process.argv
  if (!directory || !inventoryRevision) throw new Error("Pass the published site directory and its inventoryRevision from docs build.")
  const server = await createApiClientServer(directory, inventoryRevision)
  server.listen(0, "127.0.0.1", () => {
    const address = server.address()
    if (address && typeof address === "object") console.log(`http://127.0.0.1:${address.port}/`)
  })
}
