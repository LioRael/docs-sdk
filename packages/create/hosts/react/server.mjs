import { readFile } from "node:fs/promises"
import { createServer } from "node:http"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createDocumentPresenter, defineTheme, DocsPage } from "@docs-sdk-dev/react/server"
import { resolveTheme } from "@docs-sdk-dev/core/theme"
import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"

const { manifest, documents } = JSON.parse(await readFile(new URL(".docs-sdk/web-publication.json", import.meta.url), "utf8"))
const pages = new Map(documents.map(page => [page.route, page]))
const present = createDocumentPresenter(manifest.documents, {
  views: manifest.navigationViews, declarations: manifest.dimensionDeclarations, editions: manifest.dimensionPolicy,
}, manifest.outlineView)
const styles = themeTokenStyles(resolveTheme())
const theme = defineTheme({ renderers: { codeBlock: null, tabs: null, codeGroup: null, packageInstall: null } })
const port = Number(process.env.PORT ?? 3000)

createServer((request, response) => {
  const path = new URL(request.url ?? "/", "http://localhost").pathname
  const document = path === "/" ? documents[0] : pages.get(path.endsWith("/") ? path : path + "/")
  if (!document) return response.writeHead(404).end("Document not found")
  const page = renderToStaticMarkup(createElement("html", { lang: "en", "data-docs-preset": "default" },
    createElement("head", null, createElement("meta", { charSet: "utf-8" }),
      createElement("title", null, document.title), createElement("style", null, styles)),
    createElement("body", null, createElement(DocsPage, { theme, page: { document, ...present(document) }, siteTitle: "{{name}}" }))))
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end("<!doctype html>" + page)
}).listen(port, () => console.log("Documentation is available at http://localhost:" + port))
