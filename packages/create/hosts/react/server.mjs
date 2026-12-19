import { readFile, readdir } from "node:fs/promises"
import { createServer } from "node:http"
import { extname, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { gzipSync } from "node:zlib"
import { createElement } from "react"
import { renderToString } from "react-dom/server"
import { createCompiledPublication } from "@docs-sdk-dev/web/compiled-publication"
import { createPageContextPresenter } from "@docs-sdk-dev/web/context-bridge"
import { mountNavigationRoute } from "@docs-sdk-dev/web/navigation"
import { createDocsRuntime, prepareRequestPage, readAgentContext } from "@docs-sdk-dev/web/runtime"
import { DocsMetadata } from "@docs-sdk-dev/react/server"
import { checkRenderedDocumentAnchors } from "@docs-sdk-dev/web/content-anchors"
import { hasPackageIslands, isSourceAssetPath } from "@docs-sdk-dev/core"
import { isPublicationPath } from "@docs-sdk-dev/reader"
import { resolveTheme } from "@docs-sdk-dev/core/theme"
import { themeTokenStyles } from "@docs-sdk-dev/core/theme/css"
import { appearanceScript } from "@docs-sdk-dev/react/theme"
import { publicResourceAssetResponse } from "@docs-sdk-dev/node/publication"
import {
  createOgResourceHandler,
  mountMarkdown,
  prefersMarkdown,
} from "@docs-sdk-dev/node/internal/web-serving"
import { Page } from "./page.mjs"
import theme from "./site/theme.mjs"

const dev = process.argv.includes("--dev")
const clients = new Set()
const reload =
  "new EventSource(new URL('events', document.currentScript.src)).addEventListener('change', () => location.reload())"

async function openRuntime() {
  const publication = /** @type {import("@docs-sdk-dev/node/publication").WebPublication} */ (
    JSON.parse(await readFile(new URL(".docs-sdk/web-publication.json", import.meta.url), "utf8"))
  )
  const { manifest, documents, search, contexts, metadata, resources, og } = publication
  const compiled = createCompiledPublication(publication)
  const { readLabels, search: searchPublished } = compiled
  const runtime = createDocsRuntime({ reader: compiled })
  const readOg = og && createOgResourceHandler(og)
  const base = manifest.basePath ?? ""
  const pages = new Map(manifest.documents.map((page) => [page.route, page]))
  const redirects = new Map(manifest.redirects?.map(({ from, to }) => [from, to]))
  const localeKey = search.localeDimension ?? "locale"
  const defaultLocale = manifest.dimensionPolicy?.defaultLocale
  const first = manifest.documents[0]
  const isDefault = ({ identity }) =>
    identity.dimensions[localeKey] === undefined || identity.dimensions[localeKey] === defaultLocale
  const preferred =
    first && defaultLocale && !isDefault(first)
      ? (manifest.documents.find(
          ({ identity }) =>
            identity.scope === first.identity.scope &&
            identity.id === first.identity.id &&
            isDefault({ identity }),
        ) ??
        manifest.documents.find(isDefault) ??
        first)
      : first
  const homeCandidates =
    preferred && !pages.has("/")
      ? [preferred, ...manifest.documents.filter((page) => page !== preferred)]
      : []
  const contextFor = createPageContextPresenter(manifest)
  const styles = themeTokenStyles(resolveTheme({}, theme.tokens))
  const contentTypes = new Map([
    [".js", "text/javascript"],
    [".css", "text/css"],
    [".woff", "font/woff"],
    [".woff2", "font/woff2"],
    [".svg", "image/svg+xml"],
    [".png", "image/png"],
    [".jpg", "image/jpeg"],
    [".jpeg", "image/jpeg"],
    [".gif", "image/gif"],
    [".webp", "image/webp"],
    [".avif", "image/avif"],
    [".xml", "application/xml; charset=utf-8"],
    [".txt", "text/plain; charset=utf-8"],
  ])
  const usesPackageIslands = documents.some(
    (document) =>
      hasPackageIslands(document) ||
      document.contextVariants?.some((variant) => hasPackageIslands(variant.document)),
  )
  const packageBindings = usesPackageIslands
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
      br:
        type === "text/javascript" && !dev
          ? await readFile(new URL(path + ".br", new URL("browser/", bundleDirectory))).catch(
              (error) => {
                if (error.code !== "ENOENT") throw error
                return undefined
              },
            )
          : undefined,
    })
  }

  /**
   * @param {import("node:http").IncomingMessage} request
   * @param {import("node:http").ServerResponse} response
   */
  async function handle(request, response) {
    if (request.method !== "GET" && request.method !== "HEAD")
      return response.writeHead(405, { allow: "GET, HEAD" }).end()
    const url = new URL(request.url ?? "/", "http://localhost")
    if (base && url.pathname !== base && !url.pathname.startsWith(base + "/"))
      return response.writeHead(404).end("Document not found")
    const pathname = url.pathname.slice(base.length) || "/"
    const { searchParams } = url
    /**
     * @param {string} route
     * @param {AbortSignal} [signal]
     */
    async function selectPage(route, signal) {
      const exact = pages.get(route)
      const candidates = exact ? [exact] : route === "/" ? homeCandidates : []
      const incoming = new Request(url, {
        method: request.method,
        headers: new Headers(request.headers),
        signal,
      })
      let personalized = false
      for (const entry of candidates) {
        const { page, presentation } = await prepareRequestPage(
          runtime,
          entry,
          contexts?.[entry.key],
          contextFor,
          { request: incoming },
        )
        const { personalized: varies, ...context } = presentation ?? {}
        // A skipped page can also depend on the reader's cookie.
        personalized ||= !!varies
        if (page) return { page, context, personalized }
      }
      return { page: undefined, context: {}, personalized }
    }
    if (dev && pathname === "/_docs/reload.js")
      return response.writeHead(200, { "content-type": "text/javascript" }).end(reload)
    if (dev && pathname === "/_docs/events") {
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
    let resourcePath
    try {
      const parts = pathname.slice(1).split("/").map(decodeURIComponent)
      const name = parts.join("/")
      const valid = name.startsWith("resource-assets/")
        ? isSourceAssetPath(name)
        : isPublicationPath(name)
      if (parts.every((part) => !part.includes("/")) && valid) resourcePath = name
    } catch {
      return response.writeHead(404).end()
    }
    if (resourcePath && resources && Object.hasOwn(resources, resourcePath)) {
      const resource = publicResourceAssetResponse(
        resourcePath,
        resources[resourcePath],
        new Request(url, { method: request.method, headers: new Headers(request.headers) }),
      )
      response.writeHead(resource.status, Object.fromEntries(resource.headers))
      return response.end(resource.body ? Buffer.from(await resource.arrayBuffer()) : undefined)
    }
    if (readOg && resourcePath?.startsWith("resource-assets/metadata/og/")) {
      const abort = new AbortController()
      const stop = () => abort.abort()
      response.once("close", stop)
      try {
        const headers = new Headers(request.headers)
        const image = await readOg(
          resourcePath,
          new Request(url, { method: request.method, headers, signal: abort.signal }),
        )
        if (image)
          return response
            .writeHead(image.status, Object.fromEntries(image.headers))
            .end(image.body ? Buffer.from(await image.arrayBuffer()) : undefined)
      } finally {
        response.off("close", stop)
      }
    }
    if (pathname.startsWith("/_docs/agent/")) {
      const pagePath = pathname.slice("/_docs/agent".length).replace(/\/$/, "") + "/"
      const { page, personalized } = await selectPage(pagePath)
      const headers = personalized ? { vary: "Cookie", "cache-control": "private, no-store" } : {}
      const section = searchParams.get("section") ?? undefined
      const result = page ? await readAgentContext(page, section) : null
      if (!result) return response.writeHead(404, headers).end()
      response.writeHead(200, { ...headers, "content-type": "application/json; charset=utf-8" })
      const data = base ? { ...result, markdown: mountMarkdown(result.markdown, base) } : result
      response.end(request.method === "HEAD" ? undefined : JSON.stringify(data))
      return
    }
    if (pathname === "/_docs/search") {
      const query = searchParams.get("q")?.slice(0, 200) ?? ""
      const locale = searchParams.get("locale")?.slice(0, 64)
      const product = searchParams.get("product") ?? undefined
      const context = locale ? { [localeKey]: locale } : undefined
      const hits = query.trim()
        ? searchPublished(query, { locale, context, product, limit: 12 })
        : []
      return response
        .writeHead(200, { "content-type": "application/json; charset=utf-8" })
        .end(JSON.stringify(hits))
    }
    if (pathname.startsWith("/resource-assets/")) return response.writeHead(404).end()
    const asset = assets.get(pathname)
    if (asset) {
      const accepts = (name) =>
        request.headers["accept-encoding"]?.split(",").some((part) => {
          const [encoding, weight] = part.split(";")
          return encoding.trim() === name && (!weight || Number(weight.split("=")[1]) > 0)
        })
      const encoding =
        asset.br && accepts("br") ? "br" : asset.gzip && accepts("gzip") ? "gzip" : undefined
      return response
        .writeHead(200, {
          "content-type": asset.type,
          ...(asset.gzip && { vary: "Accept-Encoding" }),
          ...(encoding && { "content-encoding": encoding }),
        })
        .end(encoding ? asset[encoding] : asset.body)
    }

    const route = pathname.endsWith("/") ? pathname : pathname + "/"
    const redirect = redirects.get(route)
    if (redirect)
      return response.writeHead(308, { location: mountNavigationRoute(base, redirect) }).end()
    const lifetime = new AbortController()
    const stop = () => lifetime.abort()
    response.once("close", stop)
    const {
      page: selected,
      personalized,
      context,
    } = await selectPage(route, lifetime.signal).finally(() => response.off("close", stop))
    if (response.destroyed) return
    const headers = personalized
      ? { vary: "Accept, Cookie", "cache-control": "private, no-store" }
      : { vary: "Accept" }
    if (!selected) return response.writeHead(404, headers).end("Document not found")
    if (prefersMarkdown(request.headers.accept)) {
      const result = await selected.read()
      if (!result) return response.writeHead(404, headers).end()
      const markdown = base ? mountMarkdown(result.markdown, base) : result.markdown
      response.writeHead(200, { ...headers, "content-type": "text/markdown; charset=utf-8" })
      response.end(request.method === "HEAD" ? undefined : markdown)
      return
    }
    const document = await selected.loadCompiledDocument()
    if (!document) return response.writeHead(404, headers).end("Document not found")
    const view = document.nativeView && views[document.nativeView.module]
    if (document.nativeView && !view) throw new Error("Missing native module for " + document.route)
    const native = view && (await import(new URL("server/" + view.server, bundleDirectory)))
    const page = {
      navigation: selected.navigation,
      outline: selected.outline,
      locale: selected.locale,
      themeLabels: readLabels(selected.locale),
      ...context,
      document,
      resourceBase: base,
    }
    const resolved = metadata?.[document.key]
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
                    exampleVerifications,
                    headings,
                    anchors,
                  }) => ({
                    html,
                    renderPlan,
                    renderKinds,
                    derivedFrom,
                    embeddedExamples,
                    exampleVerifications,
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
            packageOnly: {
              contract: page.context,
              edition: document.identity.dimensions,
              identity: document.identity,
              snapshot: page.contextSnapshot,
              bindings: page.contextBindings,
              urlKeys: page.contextUrlKeys,
              persistence: page.persistence,
            },
          }
        : undefined
    const pageData = clientData && JSON.stringify(clientData).replaceAll("<", "\\u003c")
    const markup = renderToString(
      createElement(
        "html",
        {
          lang: page.locale,
          "data-docs-preset": "default",
          "data-docs-theme-scope": "",
          "data-docs-site-root": "",
        },
        createElement(
          "head",
          null,
          createElement("meta", { charSet: "utf-8" }),
          createElement("meta", {
            name: "viewport",
            content: "width=device-width, initial-scale=1",
          }),
          resolved
            ? createElement(DocsMetadata, { metadata: resolved })
            : [
                createElement("title", { key: "title" }, document.title),
                document.description &&
                  createElement("meta", {
                    key: "description",
                    name: "description",
                    content: document.description,
                  }),
              ],
          createElement("script", { dangerouslySetInnerHTML: { __html: appearanceScript } }),
          createElement("style", null, styles),
          createElement("link", { rel: "stylesheet", href: `${base}/_docs/client.css` }),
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
          pageData && createElement("script", { type: "module", src: `${base}/_docs/client.js` }),
          dev && createElement("script", { src: `${base}/_docs/reload.js`, defer: true }),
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
      .writeHead(200, {
        "content-type": "text/html; charset=utf-8",
        ...headers,
      })
      .end(request.method === "HEAD" ? undefined : "<!doctype html>" + markup)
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
    import("@docs-sdk-dev/node/internal/project-inputs"),
    import("@docs-sdk-dev/node/internal/web-build"),
    import("./build.mjs"),
  ])
  const cache = createWebPublicationCache()
  let revision
  closeWatch = await watchProjectInputs(process.cwd(), async () => {
    const result = await writeWebPublication(process.cwd(), undefined, undefined, { cache })
    if (revision === result.buildRevision) return
    await buildReact({ precompress: false })
    current = await openRuntime()
    revision = result.buildRevision
    for (const response of clients) response.write("event: change\ndata: ready\n\n")
    console.log(`Prepared ${result.documents} documentation pages.`)
  })
} else current = await openRuntime()

const server = createServer((request, response) => {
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
