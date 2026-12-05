import {
  agentDeliveryData,
  agentNotFound,
  createAgentDelivery,
} from "@docs-sdk-dev/node/internal/deployment"
import { readFile, realpath, stat } from "node:fs/promises"
import { createServer, type IncomingMessage, type ServerResponse } from "node:http"
import { extname, join, resolve } from "node:path"
import {
  createReader,
  decodeArtifactInventory,
  sharedPageContext,
  type Manifest,
} from "@docs-sdk-dev/reader"
import { inventoryPath } from "@docs-sdk-dev/node/internal/publication"
import { prefersMarkdown, publishedTypes, sendAsset, sendHtml } from "./published-file.js"
import { mountHtml } from "@docs-sdk-dev/node/internal/web-serving"

/** Keep the publication and its private renderer on one revision for the server's lifetime. */
export async function openSiteRequestHandler(root: string, directory: string) {
  const inventory = decodeArtifactInventory(await readFile(join(directory, inventoryPath)))
  const manifest: Manifest = JSON.parse(await readFile(join(directory, "manifest.json"), "utf8"))
  if (
    !/^[a-f0-9]{64}$/.test(manifest.buildRevision) ||
    manifest.buildRevision !== inventory.buildRevision
  )
    throw new Error("The manifest and artifact inventory must identify the same publication.")
  const privateDirectory = resolve(root, "dist/server", manifest.buildRevision)
  const { openSiteSsr } = await import("./adapter.js")
  const render = await openSiteSsr(privateDirectory, manifest.buildRevision).catch(
    (cause: unknown) => {
      throw new Error(
        "Could not open the matching SSR renderer. Run docs build --ssr and deploy its private server files. " +
          String(cause),
      )
    },
  )
  const og =
    render.og &&
    (await import("@docs-sdk-dev/node/internal/web-serving")).createOgResourceHandler(
      render.og,
      root,
    )
  const base = manifest.basePath ?? ""
  const byRoute = new Map(manifest.documents.map((page) => [page.route, page]))
  const agentData = manifest.agent ? agentDeliveryData(manifest) : undefined
  const agent = agentData && createAgentDelivery(agentData)
  const pages = new Set(byRoute.keys())
  // Each public page's published Markdown, which a request preferring text/markdown receives at the page's route.
  const publication = createReader(manifest, (path) => readFile(join(directory, path), "utf8"))
  pages.add("/")
  const redirects = new Map(manifest.redirects?.map((rule) => [rule.from, rule.to]))
  const files = new Set([inventoryPath, ...Object.keys(inventory.files)])
  function assetCache(name: string) {
    const hash = inventory.files[name]?.sha256
    // Site-generated font, theme, and standalone vendor names carry a SHA-256 digest.
    const nameDigest = /^assets\/[^/]+-([a-f0-9]{12}|[a-f0-9]{64})\.(?:css|js|woff2)$/.exec(
      name,
    )?.[1]
    const immutable =
      name.startsWith("resource-assets/metadata/") || (nameDigest && hash?.startsWith(nameDigest))
    return {
      cacheControl: immutable ? "public, max-age=31536000, immutable" : "no-cache",
      ...(hash && { etag: `W/"${hash}"` }),
    }
  }

  const access =
    render.protected &&
    (await (
      await import("./site-access.js")
    ).openSiteRequestAccess(privateDirectory, manifest, render))

  async function respond(request: IncomingMessage, response: ServerResponse) {
    const reading = request.method === "GET" || request.method === "HEAD"
    function methodNotAllowed() {
      response.writeHead(405, { allow: "GET, HEAD" }).end()
    }
    const target = request.url ?? "/"
    if (!target.startsWith("/") || target.startsWith("//") || /[\\\r\n]/.test(target)) {
      response.writeHead(400).end()
      return
    }
    const url = new URL(target, "http://localhost")
    function redirect(status: number, location: string) {
      response.writeHead(status, { location }).end()
    }
    if (base && (url.pathname === "/" || url.pathname === base) && reading)
      return redirect(302, base + "/" + url.search)
    async function html(route: string, status: number) {
      const lifetime = new AbortController()
      const stop = () => lifetime.abort()
      response.once("close", stop)
      try {
        const rendered = await render(route, request.headers["save-data"] === "on", {
          url,
          signal: lifetime.signal,
          cookie: request.headers.cookie,
        })
        if (response.destroyed) return
        if (rendered === undefined) throw new Error("No renderer for the published route " + route)
        const body = base ? mountHtml(rendered.html, base) : rendered.html
        const protectedMiss = access && status === 404
        await sendHtml(
          request,
          response,
          status,
          body,
          protectedMiss || rendered.personalized ? "private, no-store" : "no-cache",
          protectedMiss
            ? "Authorization, Cookie, Save-Data"
            : rendered.personalized
              ? "Accept, Cookie, Save-Data"
              : "Accept, Save-Data",
        )
      } finally {
        response.off("close", stop)
      }
    }
    if (base && !url.pathname.startsWith(base + "/"))
      return reading ? html("/404.html", 404) : methodNotAllowed()
    let path: string
    try {
      path = decodeURIComponent(url.pathname.slice(base.length))
    } catch {
      response.writeHead(400).end()
      return
    }
    if (/[\\\u0000-\u001f]/.test(path) || /%(?:2f|5c)/i.test(url.pathname)) {
      response.writeHead(400).end()
      return
    }
    const route = path.endsWith("/index.html") ? path.slice(0, -"index.html".length) : path
    const directoryRoute = route.endsWith("/") ? route : route + "/"
    const name = path.slice(1) + (path.endsWith("/") ? "index.html" : "")
    const headers = new Headers()
    if (request.headers.accept) headers.set("accept", request.headers.accept)
    const incoming = new Request(url, { method: request.method, headers })
    async function sendAgent(result: Response) {
      response.writeHead(result.status, Object.fromEntries(result.headers))
      response.end(result.body ? Buffer.from(await result.arrayBuffer()) : undefined)
    }
    if (
      agent &&
      (path === "/api" || path.startsWith("/api/") || !files.has(name) || path === "/")
    ) {
      const result = await agent(incoming, base + path, async (asset) => {
        const artifact = decodeURIComponent(asset.slice(base.length + 1))
        if (!files.has(artifact)) return new Response(null, { status: 404 })
        return new Response(await readFile(join(directory, artifact)), {
          headers: {
            "content-type": publishedTypes[extname(artifact)] ?? "application/octet-stream",
          },
        })
      })
      if (result) return sendAgent(result)
    }
    if (!access && !reading) return methodNotAllowed()
    if (path.startsWith("/resource-assets/metadata/") && !files.has(name)) {
      if (!reading) return methodNotAllowed()
      const headers = new Headers()
      const match = request.headers["if-none-match"]
      if (match) headers.set("if-none-match", match)
      const incoming = new Request(url, { method: request.method, headers })
      const result = await og?.(path.slice(1), incoming)
      if (result) {
        response.writeHead(result.status, Object.fromEntries(result.headers))
        response.end(result.body ? Buffer.from(await result.arrayBuffer()) : undefined)
        return
      }
      response.writeHead(404, { "cache-control": "no-store" }).end()
      return
    }
    if (access && (await access(request, response, url, path, directoryRoute, files.has(name))))
      return
    if (!reading) return methodNotAllowed()
    const destination = redirects.get(directoryRoute)
    if (destination !== undefined) {
      const location = new URL(
        destination.startsWith("/") ? base + destination : destination,
        "http://localhost",
      )
      if (!location.search) location.search = url.search
      return redirect(
        301,
        destination.startsWith("/")
          ? location.pathname + location.search + location.hash
          : location.href,
      )
    }
    if (
      route !== directoryRoute &&
      (pages.has(directoryRoute) || files.has(directoryRoute.slice(1) + "index.html"))
    )
      return redirect(308, url.pathname + "/" + url.search)
    if (route === "/" && !manifest.documents.length)
      return redirect(302, base + "/manifest.json" + url.search)
    if (pages.has(route)) {
      const page = prefersMarkdown(request.headers.accept)
        ? (byRoute.get(route) ?? (agentData && route === "/" ? manifest.documents[0] : undefined))
        : undefined
      const context =
        page &&
        sharedPageContext(page.identity.dimensions, url.searchParams.get("pm"), url.searchParams)
      const markdown = page && publication.projection(page.identity, context)?.markdown
      if (page && !markdown) {
        response.writeHead(404, { "content-type": "text/plain; charset=utf-8", vary: "Accept" })
        return response.end(
          request.method === "HEAD"
            ? undefined
            : "Documentation unavailable in the selected context.",
        )
      }
      if (markdown && files.has(markdown)) {
        const file = join(directory, markdown)
        const info = await stat(file)
        const { cacheControl, ...cacheHeaders } = assetCache(markdown)
        return sendAsset(request, response, file, publishedTypes[".md"]!, info.size, cacheControl, {
          ...cacheHeaders,
          vary: "Accept, Save-Data",
          "content-location": base + "/" + markdown,
        })
      }
      return html(route, 200)
    }
    if (path === "/404.html") return html("/404.html", 404)
    if (files.has(name)) {
      const file = await realpath(join(directory, name)).catch(() => undefined)
      if (file === join(directory, name)) {
        const info = await stat(file)
        if (info.isFile()) {
          const { cacheControl, ...cacheHeaders } = assetCache(name)
          return sendAsset(
            request,
            response,
            file,
            name === ".well-known/api-catalog" && agent
              ? "application/linkset+json"
              : (publishedTypes[extname(name).toLowerCase()] ?? "application/octet-stream"),
            info.size,
            cacheControl,
            cacheHeaders,
          )
        }
      }
    }
    if (agent) {
      const result = agentNotFound(incoming, base, path.endsWith(".md"))
      if (result) return sendAgent(result)
    }
    return html("/404.html", 404)
  }

  return (request: IncomingMessage, response: ServerResponse) => {
    respond(request, response).catch((error) => {
      console.error("Docs SDK request failed:", error)
      if (response.headersSent) response.destroy()
      else
        response
          .writeHead(
            500,
            access
              ? { "cache-control": "private, no-store", vary: "Authorization, Cookie" }
              : undefined,
          )
          .end("Internal server error")
    })
  }
}

export async function serveSite(root: string, options: { port?: number; host?: string } = {}) {
  const directory = await realpath(resolve(root, "dist/site"))
  const handler = await openSiteRequestHandler(root, directory)
  const host = options.host ?? "0.0.0.0"
  const server = createServer(handler)
  await new Promise<void>((done, fail) => {
    server.once("error", fail)
    server.listen(options.port ?? 3000, host, done)
  })
  const address = server.address()
  if (!address || typeof address === "string") throw new Error("Expected a listening TCP server.")
  return {
    url: `http://${host.includes(":") ? "[" + host + "]" : host}:${address.port}/`,
    close: () =>
      new Promise<void>((done, fail) => server.close((error) => (error ? fail(error) : done()))),
  }
}
