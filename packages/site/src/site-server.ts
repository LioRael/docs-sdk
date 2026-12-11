import {
  agentDeliveryData,
  agentNotFound,
  createAgentDelivery,
} from "@docs-sdk-dev/node/internal/deployment"
import { readFile, realpath, stat } from "node:fs/promises"
import { createServer, type IncomingMessage, type ServerResponse } from "node:http"
import { extname, join, resolve } from "node:path"
import { Readable } from "node:stream"
import { requestHeaders, writeWebResponse } from "./node-response.js"
import {
  createReader,
  decodeArtifactInventory,
  sharedPageContext,
  type Manifest,
} from "@docs-sdk-dev/reader"
import { inventoryPath } from "@docs-sdk-dev/node/internal/publication"
import { assetResponse, htmlResponse, prefersMarkdown, publishedTypes } from "./published-file.js"
import { mountHtml } from "@docs-sdk-dev/node/internal/web-serving"

type DevRendering = {
  stateRoot: string
  transformHtml(html: string, status: number): string
}

/** Open a revision-pinned Site handler for hosts that serve Web Requests and Responses. */
export async function openSiteFetchHandler(
  root: string,
  directory = resolve(root, "dist/site"),
  dev?: DevRendering,
) {
  directory = await realpath(directory)
  const inventory = decodeArtifactInventory(await readFile(join(directory, inventoryPath)))
  const manifest: Manifest = JSON.parse(await readFile(join(directory, "manifest.json"), "utf8"))
  if (
    !/^[a-f0-9]{64}$/.test(manifest.buildRevision) ||
    manifest.buildRevision !== inventory.buildRevision
  )
    throw new Error("The manifest and artifact inventory must identify the same publication.")
  const privateDirectory = resolve(dev?.stateRoot ?? root, "dist/server", manifest.buildRevision)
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
  const metadata: unknown =
    manifest.agent && Object.hasOwn(inventory.files, "metadata.json")
      ? JSON.parse(await readFile(join(directory, "metadata.json"), "utf8"))
      : undefined
  const agentData = manifest.agent ? agentDeliveryData(manifest, metadata) : undefined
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

  const access = render.protected
    ? await (
        await import("./site-access.js")
      ).openSiteRequestAccess(privateDirectory, manifest, render)
    : undefined

  async function respond(request: Request) {
    const reading = request.method === "GET" || request.method === "HEAD"
    const methodNotAllowed = () =>
      new Response(null, { status: 405, headers: { allow: "GET, HEAD" } })
    const url = new URL(request.url)
    const redirect = (status: number, location: string) =>
      new Response(null, { status, headers: { location } })
    if (base && (url.pathname === "/" || url.pathname === base) && reading)
      return redirect(302, base + "/" + url.search)

    async function html(route: string, status: number) {
      const rendered = await render(route, request.headers.get("save-data") === "on", {
        url,
        signal: request.signal,
        headers: request.headers,
        cookie: request.headers.get("cookie") ?? undefined,
      })
      if (rendered === undefined) throw new Error("No renderer for the published route " + route)
      const page = base ? mountHtml(rendered.html, base) : rendered.html
      const body = dev && !access ? dev.transformHtml(page, status) : page
      const protectedMiss = access && status === 404
      return htmlResponse(
        request,
        status,
        body,
        protectedMiss || rendered.personalized ? "private, no-store" : "no-cache",
        protectedMiss
          ? "Authorization, Cookie, Save-Data"
          : rendered.personalized
            ? "Accept, Cookie, Save-Data"
            : "Accept, Save-Data",
      )
    }
    if (base && !url.pathname.startsWith(base + "/"))
      return reading ? html("/404.html", 404) : methodNotAllowed()
    let path: string
    try {
      path = decodeURIComponent(url.pathname.slice(base.length))
    } catch {
      return new Response(null, { status: 400 })
    }
    if (/[\\\u0000-\u001f]/.test(path) || /%(?:2f|5c)/i.test(url.pathname)) {
      return new Response(null, { status: 400 })
    }
    const route = path.endsWith("/index.html") ? path.slice(0, -"index.html".length) : path
    const directoryRoute = route.endsWith("/") ? route : route + "/"
    const name = path.slice(1) + (path.endsWith("/") ? "index.html" : "")
    if (
      agent &&
      (path === "/api" || path.startsWith("/api/") || !files.has(name) || path === "/")
    ) {
      const result = await agent(request, base + path, async (asset) => {
        const artifact = decodeURIComponent(asset.slice(base.length + 1))
        if (!files.has(artifact)) return new Response(null, { status: 404 })
        return new Response(await readFile(join(directory, artifact)), {
          headers: {
            "content-type": publishedTypes[extname(artifact)] ?? "application/octet-stream",
          },
        })
      })
      if (result) return result
    }
    if (!access && !reading) return methodNotAllowed()
    if (path.startsWith("/resource-assets/metadata/") && !files.has(name)) {
      if (!reading) return methodNotAllowed()
      const result = await og?.(path.slice(1), request)
      return result ?? new Response(null, { status: 404, headers: { "cache-control": "no-store" } })
    }
    const restricted = await access?.(request, url, path, directoryRoute, files.has(name))
    if (restricted) return restricted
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
      const page = prefersMarkdown(request.headers.get("accept") ?? undefined)
        ? (byRoute.get(route) ?? (agentData && route === "/" ? manifest.documents[0] : undefined))
        : undefined
      const context =
        page &&
        sharedPageContext(page.identity.dimensions, url.searchParams.get("pm"), url.searchParams)
      const markdown = page && publication.projection(page.identity, context)?.markdown
      if (page && !markdown) {
        return new Response(
          request.method === "HEAD" ? null : "Documentation unavailable in the selected context.",
          { status: 404, headers: { "content-type": "text/plain; charset=utf-8", vary: "Accept" } },
        )
      }
      if (markdown && files.has(markdown)) {
        const file = join(directory, markdown)
        const info = await stat(file)
        const { cacheControl, ...cacheHeaders } = assetCache(markdown)
        return assetResponse(request, file, publishedTypes[".md"]!, info.size, cacheControl, {
          ...cacheHeaders,
          vary: "Accept, Save-Data",
          "content-location": base + "/" + markdown,
        })
      }
      return html(route, 200)
    }
    if (path === "/404.html") return html("/404.html", 404)
    if (dev && path.startsWith("/__docs-context/") && render.hasPage(path)) return html(path, 200)
    if (files.has(name)) {
      const file = await realpath(join(directory, name)).catch(() => undefined)
      if (file === join(directory, name)) {
        const info = await stat(file)
        if (info.isFile()) {
          const { cacheControl, ...cacheHeaders } = assetCache(name)
          return assetResponse(
            request,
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
      const result = agentNotFound(request, base, path.endsWith(".md"))
      if (result) return result
    }
    return html("/404.html", 404)
  }

  return async (request: Request): Promise<Response> => {
    try {
      return await respond(request)
    } catch (error) {
      if (!request.signal.aborted) console.error("Docs SDK request failed:", error)
      return new Response(request.method === "HEAD" ? null : "Internal server error", {
        status: 500,
        headers: access
          ? { "cache-control": "private, no-store", vary: "Authorization, Cookie" }
          : undefined,
      })
    }
  }
}

/** Keep the publication and its private renderer on one revision for the server's lifetime. */
export async function openSiteRequestHandler(root: string, directory: string, dev?: DevRendering) {
  const fetch = await openSiteFetchHandler(root, directory, dev)
  async function handle(request: IncomingMessage, response: ServerResponse) {
    const target = request.url ?? "/"
    if (!target.startsWith("/") || target.startsWith("//") || /[\\\r\n]/.test(target)) {
      response.writeHead(400).end()
      return
    }
    const { localAddress = "localhost", localPort } = request.socket
    const hostname = localAddress.includes(":") ? `[${localAddress}]` : localAddress
    const origin = `http://${hostname}${localPort === undefined ? "" : ":" + localPort}`
    const method = request.method ?? "GET"
    if (["CONNECT", "TRACE", "TRACK"].includes(method)) {
      response.writeHead(405, { allow: "GET, HEAD" }).end()
      return
    }
    const lifetime = new AbortController()
    const stop = () => {
      if (!response.writableFinished) lifetime.abort()
    }
    response.once("close", stop)
    const init = {
      method,
      headers: requestHeaders(request),
      signal: lifetime.signal,
      ...(method !== "GET" &&
        method !== "HEAD" && {
          body: Readable.toWeb(request),
          duplex: "half",
        }),
    } as RequestInit
    try {
      const result = await fetch(new Request(new URL(target, origin), init))
      await writeWebResponse(request, response, result)
    } catch (error) {
      if (response.destroyed) return
      console.error("Docs SDK response failed:", error)
      if (response.headersSent) response.destroy()
      else response.writeHead(500).end("Internal server error")
    } finally {
      response.off("close", stop)
    }
  }

  return (request: IncomingMessage, response: ServerResponse) => {
    void handle(request, response)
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
