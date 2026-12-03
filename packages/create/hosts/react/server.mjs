import { readFile, readdir } from "node:fs/promises"
import { createServer } from "node:http"
import { extname } from "node:path"
import { gzipSync } from "node:zlib"
import { createElement } from "react"
import { renderToString } from "react-dom/server"
import { createDocumentPresenter } from "@docs-sdk-dev/react/server"
import { checkRenderedDocumentAnchors } from "@docs-sdk-dev/react/validation"
import { createSearch } from "@docs-sdk-dev/core/reader"
import { resolveTheme } from "@docs-sdk-dev/core/theme"
import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
import { appearanceScript } from "@docs-sdk-dev/react/theme"
import { Page } from "./page.mjs"

const { manifest, documents, search, contexts } = JSON.parse(await readFile(new URL(".docs-sdk/web-publication.json", import.meta.url), "utf8"))
const pages = new Map(documents.map(page => [page.route, page]))
const redirects = new Map(manifest.redirects?.map(({ from, to }) => [from, to]))
const present = createDocumentPresenter(manifest.documents, {
  views: manifest.navigationViews, declarations: manifest.dimensionDeclarations, editions: manifest.dimensionPolicy,
}, manifest.outlineView)
const styles = themeTokenStyles(resolveTheme())
const contentTypes = new Map([[".js", "text/javascript"], [".css", "text/css"], [".woff2", "font/woff2"]])
const assets = new Map()
const assetDirectory = new URL(".docs-sdk/react/", import.meta.url)
for (const file of await readdir(assetDirectory, { withFileTypes: true })) {
  const type = contentTypes.get(extname(file.name))
  if (!file.isFile() || !type) continue
  const body = await readFile(new URL(file.name, assetDirectory))
  assets.set("/_docs/" + file.name, { type, body, gzip: type.startsWith("text/") ? gzipSync(body) : undefined })
}
const port = Number(process.env.PORT ?? 3000)
let searcher

const server = createServer((request, response) => {
  const { pathname, searchParams } = new URL(request.url ?? "/", "http://localhost")
  if (pathname === "/_docs/search") {
    const query = searchParams.get("q")?.slice(0, 200) ?? ""
    const hits = query.trim() ? (searcher ??= createSearch(search)).query(query, { limit: 12 }).results : []
    return response.writeHead(200, { "content-type": "application/json; charset=utf-8" }).end(JSON.stringify(hits))
  }
  const asset = assets.get(pathname)
  if (asset) {
    const gzip = asset.gzip && request.headers["accept-encoding"]?.split(",").some(part => {
      const [encoding, weight] = part.split(";")
      return encoding.trim() === "gzip" && (!weight || Number(weight.split("=")[1]) > 0)
    })
    return response.writeHead(200, { "content-type": asset.type, ...(asset.gzip && { vary: "Accept-Encoding" }),
      ...(gzip && { "content-encoding": "gzip" }) }).end(gzip ? asset.gzip : asset.body)
  }

  const route = pathname.endsWith("/") ? pathname : pathname + "/"
  const redirect = redirects.get(route)
  if (redirect) return response.writeHead(308, { location: redirect }).end()
  const document = route === "/" ? documents[0] : pages.get(route)
  if (!document) return response.writeHead(404).end("Document not found")
  const page = { ...present(document), document, context: contexts?.[document.key] }
  const pageData = JSON.stringify(page).replaceAll("<", "\\u003c")
  const markup = renderToString(createElement("html", { lang: document.identity.dimensions.locale ?? "en", "data-docs-preset": "default" },
    createElement("head", null, createElement("meta", { charSet: "utf-8" }),
      createElement("meta", { name: "viewport", content: "width=device-width, initial-scale=1" }),
      createElement("title", null, document.title), createElement("script", { dangerouslySetInnerHTML: { __html: appearanceScript } }),
      createElement("style", null, styles),
      createElement("link", { rel: "stylesheet", href: "/_docs/client.css" })),
    createElement("body", null, createElement("div", { id: "docs-root" }, createElement(Page, { page })),
      createElement("script", { id: "docs-page-data", type: "application/json", dangerouslySetInnerHTML: { __html: pageData } }),
      createElement("script", { type: "module", src: "/_docs/client.js" }))))
  try { checkRenderedDocumentAnchors(markup) }
  catch (error) {
    console.error(error)
    return response.writeHead(500).end("The document renderer produced invalid anchors.")
  }
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end("<!doctype html>" + markup)
})
server.listen(port, () => console.log("Documentation is available at http://localhost:" + server.address().port))
