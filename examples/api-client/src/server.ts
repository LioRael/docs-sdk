import { createHash } from "node:crypto"
import { createServer } from "node:http"
import { createRequire } from "node:module"
import { readFile } from "node:fs/promises"
import { build } from "vite"
import solid from "@solidjs/vite-plugin"
import { resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { openPinnedReader } from "@docs-sdk-dev/core/document-reader"

const resolveVendor = createRequire(import.meta.url).resolve
const swaggerFiles = new Map([
  ["index.html", "text/html"],
  ["index.css", "text/css"],
  ["swagger-ui.css", "text/css"],
  ["swagger-ui-bundle.js", "text/javascript"],
  ["swagger-ui-standalone-preset.js", "text/javascript"],
  ["favicon-16x16.png", "image/png"],
  ["favicon-32x32.png", "image/png"],
])

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sessions API</title></head><body><main></main><script type="module" src="/console.js"></script></body></html>`

/** The host serves an immutable published contract and implements one local demonstration endpoint. */
export async function createApiClientServer(directory: string, inventoryRevision: string) {
  const publication = await openPinnedReader(inventoryRevision, {
    readBytes: (path) => readFile(resolve(directory, path)),
    sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
  })
  const specification = await publication.readText("downloads/sessions.openapi.json")
  const built = await build({
    configFile: false,
    plugins: [solid()],
    logLevel: "error",
    root: fileURLToPath(new URL("../", import.meta.url)),
    build: {
      write: false,
      target: "esnext",
      rolldownOptions: { input: fileURLToPath(new URL("./console.tsx", import.meta.url)) },
    },
  })
  const script = (Array.isArray(built) ? built : [built])
    .flatMap((bundle) => ("output" in bundle ? bundle.output : []))
    .find((chunk) => chunk.type === "chunk" && chunk.isEntry)
  if (script?.type !== "chunk") throw new Error("Missing API console entry.")
  return createServer(async (request, response) => {
    try {
      if (request.method === "POST" && request.url === "/session") {
        request.resume()
        response.writeHead(204).end()
      } else if (request.method !== "GET") response.writeHead(405).end()
      else if (request.url === "/")
        response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(html)
      else if (request.url === "/openapi.json")
        response.writeHead(200, { "Content-Type": "application/json" }).end(specification)
      else if (request.url === "/console.js")
        response.writeHead(200, { "Content-Type": "text/javascript" }).end(script.code)
      else if (request.url === "/swagger/swagger-initializer.js") {
        response
          .writeHead(200, { "Content-Type": "text/javascript" })
          .end(
            'SwaggerUIBundle({url:"/openapi.json",dom_id:"#swagger-ui",validatorUrl:null,supportedSubmitMethods:["post"]})',
          )
      } else if (request.url?.startsWith("/swagger/")) {
        const file = request.url.slice("/swagger/".length) || "index.html"
        const contentType = swaggerFiles.get(file)
        if (!contentType) {
          response.writeHead(404).end()
          return
        }
        const bytes = await readFile(resolveVendor("swagger-ui-dist/" + file))
        response.writeHead(200, { "Content-Type": contentType }).end(bytes)
      } else response.writeHead(404).end()
    } catch {
      response.writeHead(500).end()
    }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , directory, inventoryRevision] = process.argv
  if (!directory || !inventoryRevision)
    throw new Error("Pass the published site directory and its inventoryRevision from docs build.")
  const server = await createApiClientServer(directory, inventoryRevision)
  server.listen(0, "127.0.0.1", () => {
    const address = server.address()
    if (address && typeof address === "object") console.log(`http://127.0.0.1:${address.port}/`)
  })
}
