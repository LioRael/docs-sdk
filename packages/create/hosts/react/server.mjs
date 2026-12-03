import { readFile, readdir } from "node:fs/promises"
import { createServer } from "node:http"
import { extname, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { gzipSync } from "node:zlib"
import { createElement } from "react"
import { renderToString } from "react-dom/server"
import { createPublishedDocumentPresenter } from "@docs-sdk-dev/react/server"
import { checkRenderedDocumentAnchors } from "@docs-sdk-dev/react/validation"
import { isProviderAssetPath } from "@docs-sdk-dev/core"
import { publicResourceAssetResponse } from "@docs-sdk-dev/node/publication"
import { hasPackageIslands } from "@docs-sdk-dev/core"
import { createSearch } from "@docs-sdk-dev/core/reader"
import { resolveTheme } from "@docs-sdk-dev/core/theme"
import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
import { appearanceScript } from "@docs-sdk-dev/react/theme"
import { Page } from "./page.mjs"

const dev = process.argv.includes("--dev")
const clients = new Set()
const reload =
  "new EventSource('/_docs/events').addEventListener('change', () => location.reload())"

async function openRuntime() {
  const { manifest, documents, search, contexts, resources } = JSON.parse(
    await readFile(new URL(".docs-sdk/web-publication.json", import.meta.url), "utf8"),
  )
  const pages = new Map(documents.map((page) => [page.route, page]))
  const redirects = new Map(manifest.redirects?.map(({ from, to }) => [from, to]))
  const present = createPublishedDocumentPresenter(manifest)
  const styles = themeTokenStyles(resolveTheme())
  const contentTypes = new Map([
    [".js", "text/javascript"],
    [".css", "text/css"],
    [".woff", "font/woff"],
    [".woff2", "font/woff2"],
    [".svg", "image/svg+xml"],
    [".png", "image/png"],
    [".jpg", "image/jpeg"],
    [".webp", "image/webp"],
    [".avif", "image/avif"],
  ])
  const packageBindings = documents.some(hasPackageIslands)
    ? await import(
        new URL(".docs-sdk/package-islands.mjs?revision=" + manifest.buildRevision, import.meta.url)
      )
    : undefined
  const assets = new Map()
  const bundleDirectory = new URL(`.docs-sdk/react/${manifest.buildRevision}/`, import.meta.url)
  const views = JSON.parse(await readFile(new URL("views.json", bundleDirectory), "utf8"))
  const assetDirectory = fileURLToPath(new URL("browser/", bundleDirectory))
  for (const file of await readdir(assetDirectory, { withFileTypes: true, recursive: true })) {
    const type = contentTypes.get(extname(file.name))
    if (!file.isFile() || !type) continue
    const path = relative(assetDirectory, file.parentPath)
      .split(sep)
      .filter(Boolean)
      .concat(file.name)
      .join("/")
    const body = await readFile(new URL(path, new URL("browser/", bundleDirectory)))
    assets.set("/_docs/" + path, {
      type,
      body,
      gzip: type.startsWith("text/") ? gzipSync(body) : undefined,
    })
  }
  let searcher

  async function handle(request, response) {
    const { pathname, searchParams } = new URL(request.url ?? "/", "http://localhost")
    if (pathname === "/_docs/search") {
      const query = searchParams.get("q")?.slice(0, 200) ?? ""
      const hits = query.trim()
        ? (searcher ??= createSearch(search)).query(query, { limit: 12 }).results
        : []
      return response
        .writeHead(200, { "content-type": "application/json; charset=utf-8" })
        .end(JSON.stringify(hits))
    }
    if (pathname.startsWith("/resource-assets/")) {
      let parts
      try {
        parts = pathname.slice(1).split("/").map(decodeURIComponent)
      } catch {
        return response.writeHead(404).end()
      }
      const name = parts.join("/")
      const resource =
        resources &&
        parts.every((part) => !part.includes("/")) &&
        isProviderAssetPath(name) &&
        Object.hasOwn(resources, name) &&
        resources[name]
      if (!resource) return response.writeHead(404).end()
      if (request.method !== "GET" && request.method !== "HEAD")
        return response.writeHead(405, { allow: "GET, HEAD" }).end()
      const headers = new Headers()
      const validator = request.headers["if-none-match"]
      if (validator) headers.set("if-none-match", validator)
      const resourceResponse = publicResourceAssetResponse(
        name,
        resource,
        new Request("http://localhost" + pathname, { headers, method: request.method }),
      )
      response.writeHead(resourceResponse.status, Object.fromEntries(resourceResponse.headers))
      return response.end(
        resourceResponse.body ? Buffer.from(await resourceResponse.arrayBuffer()) : undefined,
      )
    }
    const asset = assets.get(pathname)
    if (asset) {
      const gzip =
        asset.gzip &&
        request.headers["accept-encoding"]?.split(",").some((part) => {
          const [encoding, weight] = part.split(";")
          return encoding.trim() === "gzip" && (!weight || Number(weight.split("=")[1]) > 0)
        })
      return response
        .writeHead(200, {
          "content-type": asset.type,
          ...(asset.gzip && { vary: "Accept-Encoding" }),
          ...(gzip && { "content-encoding": "gzip" }),
        })
        .end(gzip ? asset.gzip : asset.body)
    }

    const route = pathname.endsWith("/") ? pathname : pathname + "/"
    const redirect = redirects.get(route)
    if (redirect) return response.writeHead(308, { location: redirect }).end()
    const document = route === "/" ? documents[0] : pages.get(route)
    if (!document) return response.writeHead(404).end("Document not found")
    const view = document.nativeView && views[document.nativeView.module]
    if (document.nativeView && !view) throw new Error("Missing native module for " + document.route)
    const native = view && (await import(new URL("server/" + view.server, bundleDirectory)))
    const page = {
      ...present(document),
      document,
      context: contexts?.[document.key],
      ...(resources && { resourceBase: "" }),
    }
    const activate = !view || document.nativeView.interactive
    const packageIslands = hasPackageIslands(document)
    const packageOnly = !activate && packageIslands
    const publicDocument = view
      ? {
          ...document,
          nativeView: { ...document.nativeView, module: undefined },
          provenance: [],
          omitted: [],
          sections: document.nativeView.semantic
            ? document.sections.map(({ id, title, artifacts }) => ({
                id,
                title,
                artifacts: artifacts.map(
                  ({
                    html,
                    renderPlan,
                    renderKinds,
                    derivedFrom,
                    embeddedExamples,
                    headings,
                    anchors,
                  }) => ({
                    html,
                    renderPlan,
                    renderKinds,
                    derivedFrom,
                    embeddedExamples,
                    headings,
                    anchors,
                    provenance: [],
                  }),
                ),
              }))
            : [],
        }
      : document
    const clientData = activate
      ? {
          page: { ...page, document: publicDocument },
          nativeChunk: view?.client,
          packageIslands,
        }
      : packageOnly
        ? {
            packageOnly: { context: page.context, edition: document.identity.dimensions },
          }
        : undefined
    const pageData = clientData && JSON.stringify(clientData).replaceAll("<", "\\u003c")
    const markup = renderToString(
      createElement(
        "html",
        { lang: document.identity.dimensions.locale ?? "en", "data-docs-preset": "default" },
        createElement(
          "head",
          null,
          createElement("meta", { charSet: "utf-8" }),
          createElement("meta", {
            name: "viewport",
            content: "width=device-width, initial-scale=1",
          }),
          createElement("title", null, document.title),
          document.description &&
            createElement("meta", { name: "description", content: document.description }),
          createElement("script", { dangerouslySetInnerHTML: { __html: appearanceScript } }),
          createElement("style", null, styles),
          createElement("link", { rel: "stylesheet", href: "/_docs/client.css" }),
          view?.css && createElement("link", { rel: "stylesheet", href: view.css }),
        ),
        createElement(
          "body",
          null,
          createElement(
            "div",
            { id: "docs-root" },
            createElement(Page, {
              page: { ...page, native, document: activate ? publicDocument : document },
              islands: packageOnly
                ? createElement("span", { hidden: true, "data-docs-package-root": "" })
                : packageIslands
                  ? createElement(packageBindings.PackageIslands)
                  : undefined,
            }),
          ),
          pageData &&
            createElement("script", {
              id: "docs-page-data",
              type: "application/json",
              dangerouslySetInnerHTML: { __html: pageData },
            }),
          pageData && createElement("script", { type: "module", src: "/_docs/client.js" }),
          dev && createElement("script", { src: "/_docs/reload.js", defer: true }),
        ),
      ),
    )
    try {
      checkRenderedDocumentAnchors(markup)
    } catch (error) {
      console.error(error)
      return response.writeHead(500).end("The document renderer produced invalid anchors.")
    }
    response
      .writeHead(200, { "content-type": "text/html; charset=utf-8" })
      .end("<!doctype html>" + markup)
  }
  return handle
}

let current
let closeWatch
if (dev) {
  const [
    { watchProjectInputs },
    { createWebPublicationCache, writeWebPublication },
    { buildReact },
  ] = await Promise.all([
    import("@docs-sdk-dev/node/internal/watch-inputs"),
    import("@docs-sdk-dev/node/internal/web-publication"),
    import("./build.mjs"),
  ])
  const cache = createWebPublicationCache()
  let revision
  closeWatch = await watchProjectInputs(process.cwd(), async () => {
    const result = await writeWebPublication(process.cwd(), undefined, undefined, cache)
    if (revision === result.buildRevision) return
    await buildReact()
    current = await openRuntime()
    revision = result.buildRevision
    for (const response of clients) response.write("event: change\ndata: ready\n\n")
    console.log(`Prepared ${result.documents} documentation pages.`)
  })
} else current = await openRuntime()

const server = createServer((request, response) => {
  const path = request.url?.split("?")[0]
  if (dev && path === "/_docs/reload.js")
    return response.writeHead(200, { "content-type": "text/javascript" }).end(reload)
  if (dev && path === "/_docs/events") {
    response.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-store",
      connection: "keep-alive",
    })
    response.write(": connected\n\n")
    clients.add(response)
    response.on("close", () => clients.delete(response))
    return
  }
  void current(request, response).catch((error) => {
    console.error(error)
    if (response.headersSent) response.destroy(error)
    else response.writeHead(500).end("The document renderer failed.")
  })
})
server.listen(Number(process.env.PORT ?? 3000), () =>
  console.log("Documentation is available at http://localhost:" + server.address().port),
)

if (closeWatch) {
  const stop = () => {
    void closeWatch()
    for (const response of clients) response.end()
    server.close()
  }
  process.once("SIGINT", stop)
  process.once("SIGTERM", stop)
}
