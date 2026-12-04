import { projectReadingChoices } from "@docs-sdk-dev/reader"
import { readFile, realpath, stat } from "node:fs/promises"
import type { IncomingMessage, ServerResponse } from "node:http"
import { extname, join } from "node:path"
import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import {
  createManifest,
  documentMarkdown,
  llmsFullText,
  llmsText,
  type AccessView,
  type Document,
} from "@docs-sdk-dev/core"
import { validateAccessRules } from "@docs-sdk-dev/core/access"
import {
  contextualSearch,
  createSemanticReader,
  isPublicationPath,
  localeDimension,
  readingContext,
  type Manifest,
} from "@docs-sdk-dev/reader"
import { createRetrieval } from "@docs-sdk-dev/reader/retrieval"
import { requestPublicationAccess } from "@docs-sdk-dev/node/internal/publication"
import { createWebPublicationView } from "@docs-sdk-dev/node/internal/web-serving"
import { privateResponseHeaders as policyHeaders } from "@docs-sdk-dev/node/internal/mcp"
import { servePublicationMcp } from "@docs-sdk-dev/node"
import { mountHtml, mountMarkdown } from "@docs-sdk-dev/node/internal/web-serving"
import {
  siteAccessAssets,
  siteAccessFile,
  type StoredSiteAccess,
} from "@docs-sdk-dev/node/internal/site-build"
import type { SiteAuthPresentation } from "@docs-sdk-dev/node/internal/site-build"
import { createCompiledPublication } from "@docs-sdk-dev/web/compiled-publication"
import { createDocs } from "@docs-sdk-dev/web/application"
import type { RuntimeReader } from "@docs-sdk-dev/web/runtime"
import { hideProtectedPage, revalidateProtectedHistory } from "@docs-sdk-dev/web/protected-history"
import { openSiteAccess, type openSiteSsr } from "./server-renderer.js"
import { publishedTypes, sendAsset } from "./published-file.js"

type Renderer = Awaited<ReturnType<typeof openSiteSsr>>
const api = "/api/docs/"
const historyGuard = `<script>(${revalidateProtectedHistory.toString()})(${hideProtectedPage.toString()})</script>`
const safePath = (path: string) =>
  path.startsWith("/") && !path.startsWith("//") && !/[\\\u0000-\u001f]|%(?:2f|5c)/i.test(path)

function webRequest(
  request: IncomingMessage,
  response: ServerResponse,
  target: string,
  origin?: string,
) {
  const { localAddress: hostname = "localhost", localPort } = request.socket
  const authority = hostname.includes(":") ? `[${hostname}]` : hostname
  const trustedOrigin =
    origin ?? `http://${authority}${localPort === undefined ? "" : ":" + localPort}`
  const headers = new Headers()
  for (const [key, values] of Object.entries(request.headers))
    for (const value of Array.isArray(values) ? values : values === undefined ? [] : [values])
      headers.append(key, value)
  const abort = new AbortController()
  response.once("close", () => {
    if (!response.writableFinished) abort.abort()
  })
  const method = request.method ?? "GET"
  const init = {
    method,
    headers,
    signal: abort.signal,
    ...(!["GET", "HEAD"].includes(method) && { body: Readable.toWeb(request), duplex: "half" }),
  }
  return new Request(new URL(target, trustedOrigin), init as RequestInit)
}

async function sendResponse(request: IncomingMessage, response: ServerResponse, result: Response) {
  const headers: Record<string, string | string[]> = Object.fromEntries(result.headers)
  const cookies = result.headers.getSetCookie()
  if (cookies.length) headers["set-cookie"] = cookies
  if (headers.vary) headers.vary = [headers.vary, policyHeaders.vary].join(", ")
  response.writeHead(result.status, {
    ...policyHeaders,
    ...headers,
    "cache-control": policyHeaders["cache-control"],
  })
  if (!result.body || request.method === "HEAD") {
    await result.body?.cancel()
    response.end()
    return
  }
  const reader = result.body.getReader()
  async function* chunks() {
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) return
        yield value
      }
    } finally {
      await reader.cancel().catch(() => {})
      reader.releaseLock()
    }
  }
  await pipeline(chunks(), response)
}

function marker(title: string): Document {
  return {
    identity: { scope: "site", id: "access", dimensions: {} },
    key: "site-access",
    route: "/",
    title,
    mode: "markdown",
    sections: [],
    omitted: [],
    provenance: [],
  }
}

export async function openSiteRequestAccess(
  directory: string,
  published: Manifest,
  render: Renderer,
) {
  const stored: StoredSiteAccess = JSON.parse(
    await readFile(join(directory, siteAccessFile), "utf8"),
  )
  if (stored.format !== 1 || stored.revision !== published.buildRevision)
    throw new Error("The access publication does not match the selected Site revision.")
  const { auth, documents, plan } = stored
  const access = await openSiteAccess(directory, stored.environment ?? [], stored.revision)
  for (const node of Object.values(plan.nodes))
    for (const gate of node.gates ?? []) validateAccessRules(gate.rules, access)
  const base = published.basePath ?? ""
  const authPaths = new Set(
    [auth?.login, auth?.logout, auth?.denied, auth?.upgrade, ...(auth?.routes ?? [])].flatMap(
      (path) => (path ? [path.replace(/\/$/, "")] : []),
    ),
  )
  const dynamicRoutes = new Set(plan.dynamicRoutes)
  const assets = new Set(plan.privateAssets)
  const allMarkdown = new Map<string, { document: string; section?: string }>()
  for (const entry of createManifest(documents, stored.revision).documents) {
    if (!dynamicRoutes.has(entry.route)) continue
    allMarkdown.set("/" + entry.markdown, { document: entry.key })
    for (const section of entry.sections)
      allMarkdown.set("/" + section.markdown, { document: entry.key, section: section.id })
  }
  const publicAliases = new Set(published.redirects?.map((rule) => rule.from))
  const privateAliases = new Set(
    plan.redirects.flatMap(({ value }) => (publicAliases.has(value.from) ? [] : [value.from])),
  )
  const publishedPaths = new Set(published.documents.map((document) => document.route))

  const mountedText = (text: string) => (base ? mountMarkdown(text, base) : text)
  const docs = createDocs<
    RuntimeReader & { projection?: ReturnType<typeof createWebPublicationView> },
    undefined,
    AccessView
  >({
    publication: {
      manifest: published,
      async readText(path) {
        if (!isPublicationPath(path)) throw new Error("Invalid published artifact path.")
        return readFile(join(directory, path), "utf8")
      },
    },
    host: {
      async access(request) {
        const view = await requestPublicationAccess(plan, documents, access, request)
        return {
          revision: stored.revision,
          state: view,
          load() {
            const projection = createWebPublicationView(view, stored.revision, {
              ...stored.presentation,
              basePath: base,
            })
            return {
              projection,
              ...createCompiledPublication(projection, { transformMarkdown: mountedText }),
            }
          },
        }
      },
    },
  })

  return async function dispatch(
    request: IncomingMessage,
    response: ServerResponse,
    url: URL,
    path: string,
    route: string,
    publicFile: boolean,
  ) {
    const endpoint = authPaths.has(path.replace(/\/$/, ""))
    const operation = path.startsWith(api) ? path.slice(api.length) : undefined
    const alias = privateAliases.has(route)
    const asset = assets.has(path)
    const originalMarkdown = allMarkdown.get(path)
    const markdownPath = !!originalMarkdown || (path.startsWith("/content/") && !publicFile)
    const undisclosed = !publicFile && !publishedPaths.has(route) && !publicAliases.has(route)
    const html =
      (route === "/" && (!publishedPaths.size || dynamicRoutes.has(documents[0]?.route ?? ""))) ||
      dynamicRoutes.has(route) ||
      alias ||
      (plan.siteRestricted &&
        !publicFile &&
        operation === undefined &&
        !path.startsWith("/content/") &&
        !path.includes("."))
    if (!endpoint && operation === undefined && !html && !undisclosed && !asset && !markdownPath)
      return false

    const send = (
      body: string | null,
      status: number,
      type = "text/plain; charset=utf-8",
      headers: Record<string, string> = {},
    ) => {
      response.writeHead(status, { "content-type": type, ...policyHeaders, ...headers })
      response.end(request.method === "HEAD" ? undefined : body)
      return true
    }
    const json = (value: unknown, status = 200) =>
      send(JSON.stringify(value), status, "application/json; charset=utf-8")
    const method = request.method ?? "GET"
    const readMethod = method === "GET" || method === "HEAD"
    if (!endpoint && (operation === "mcp" ? method !== "POST" : !readMethod))
      return send(null, 405, undefined, { allow: operation === "mcp" ? "POST" : "GET, HEAD" })
    if (response.destroyed) return true
    const input = webRequest(request, response, url.pathname + url.search, stored.origin)
    if (endpoint) {
      const result = await access.handle?.(input)
      if (!result) return send("Not found", 404)
      await sendResponse(request, response, result)
      return true
    }

    const scope = await docs.forRequest(input)
    response.once("finish", scope.dispose)
    const view = scope.state!
    const project = () => scope.publication!.projection!
    const query = url.searchParams
    const login = auth?.login
    const authState: SiteAuthPresentation = {
      login,
      logout: auth?.logout,
      denied: auth?.denied,
      upgrade: auth?.upgrade,
      account: view.account,
      dynamic: true,
    }
    const renderPage = async (
      document: Document,
      status: number,
      publication?: ReturnType<typeof createWebPublicationView>,
    ) => {
      const { html: body } = await render.request(
        document,
        view.documents,
        {
          ...stored.site,
          auth: authState,
          ...(!view.siteAllowed && { title: "Documentation", labels: undefined }),
          persistenceId: undefined,
          dimensionManifest: publication?.manifest,
          context: publication?.contexts?.[document.key],
          dimensions: publication?.manifest.dimensionPolicy?.order,
          outlineView: publication?.manifest.outlineView,
          navigationViews: publication?.manifest.navigationViews,
          titles: publication?.manifest.navigationTitles,
          editions: publication?.manifest.dimensionPolicy,
        },
        { url, signal: scope.signal },
      )
      const guarded = /<\/head>/i.test(body)
        ? body.replace(/<\/head>/i, (end) => historyGuard + end)
        : body + historyGuard
      return send(base ? mountHtml(guarded, base) : guarded, status, "text/html; charset=utf-8")
    }
    if (!view.siteAllowed) {
      const status = view.account ? 403 : 401
      if (operation && operation !== "search-page")
        return json({ error: status === 401 ? "Sign in required" : "Access denied" }, status)
      if (asset) return false
      if (markdownPath) return json({ error: "Not found" }, 404)
      if (!html && operation === undefined) return false
      if (login && !view.account) {
        const next = url.pathname + url.search
        const returnTo = safePath(next) ? `?returnTo=${encodeURIComponent(next)}` : ""
        return send(null, 302, undefined, { location: base + login + returnTo })
      }
      authState.status = !view.account ? "sign-in" : auth?.upgrade ? "locked" : "denied"
      return renderPage(marker(view.account ? "Access required" : "Sign in"), status)
    }
    if (asset) {
      if (!view.allowsAsset(path)) return false
      const file = join(directory, siteAccessAssets, path.slice(1))
      const found = await realpath(file).catch(() => undefined)
      if (found !== file) return send("Not found", 404)
      const info = await stat(file)
      if (!info.isFile()) return send("Not found", 404)
      const type = publishedTypes[extname(path).toLowerCase()] ?? "application/octet-stream"
      await sendAsset(request, response, file, type, info.size, policyHeaders["cache-control"], {
        ...policyHeaders,
        "content-security-policy": "sandbox; default-src 'none'",
        ...(/^text\/(?:html|javascript)|application\/octet-stream/.test(type) && {
          "content-disposition": "attachment",
        }),
      })
      return true
    }
    if (operation === undefined && !markdownPath) {
      const redirect = view.redirects.find((rule) => rule.from === route)
      if (redirect)
        return send(null, 302, undefined, {
          location: redirect.to.startsWith("/") ? base + redirect.to : redirect.to,
        })
      const page =
        view.documents.find((document) => document.route === route) ??
        (route === "/" ? view.documents[0] : undefined)
      if (!page) return false
      if (!path.endsWith("/") && !path.endsWith("/index.html"))
        return send(null, 308, undefined, { location: base + route + url.search })
      return renderPage(page, 200, project())
    }
    const publication = project()
    const { manifest } = publication
    const byKey = new Map(view.documents.map((document) => [document.key, document]))
    const byRoute = new Map(view.documents.map((document) => [document.route, document]))
    if (operation === "mcp") {
      await sendResponse(request, response, await servePublicationMcp(input, publication))
      return true
    }
    if (operation === "manifest") return json(manifest)
    if (operation === "llms.txt")
      return send(
        mountedText(llmsText(manifest, stored.site.title, undefined, api + "llms-full.txt")),
        200,
      )
    if (operation === "llms-full.txt")
      return send(
        llmsFullText(
          view.documents.map((document) => ({
            route: base + document.route,
            dimensions: document.identity.dimensions,
            markdown: mountedText(documentMarkdown(document)),
          })),
          stored.site.title,
        ),
        200,
      )
    const localeKey = localeDimension(manifest.dimensionPolicy)
    const context = Object.fromEntries(
      [...query].flatMap(([name, value]) =>
        name === "locale"
          ? [[localeKey, value]]
          : /^ctx\.[a-zA-Z][a-zA-Z0-9._-]*$/.test(name)
            ? [[name.slice(4), value]]
            : [],
      ),
    )
    if (operation === "search" || operation === "search-page") {
      const term = (query.get("q") ?? "").trim()
      if (term.length > 500) return json({ error: "Search query is too long" }, 400)
      const requested = readingContext(
        projectReadingChoices(manifest.dimensionDeclarations),
        context,
      )
      const { reader } = scope.runtime!
      const options = manifest.dimensionDeclarations?.length
        ? contextualSearch(manifest, reader, requested).options
        : { context: requested, locale: requested[localeKey] }
      const retrieval = createRetrieval({
        revision: manifest.buildRevision,
        index: publication.search,
      })
      const { hits } = await retrieval.query(term, { ...options, limit: 30, signal: input.signal })
      if (operation === "search")
        return json({
          results: hits.map(({ result, rank, citation }) => ({
            ...result,
            route: base + result.route,
            rank,
            citation: { ...citation, route: base + citation.route },
          })),
        })
      authState.search = { query: term, results: hits.map(({ result }) => result) }
      return renderPage(marker("Search documentation"), 200, publication)
    }
    if (operation === "semantic") {
      const id = query.get("id")
      if (!id || id.length > 500) return json({ error: "An entity ID is required" }, 400)
      const result =
        query.get("trace") === "1"
          ? createSemanticReader(publication.semantic).trace(id, context, { maxSteps: 64 })
          : await scope.runtime!.facts.resolve(id, context)
      return json(result, result.status === "not-found" ? 404 : 200)
    }
    if (operation === "markdown" || operation === "agent" || originalMarkdown) {
      const requested = query.get("route") ?? ""
      const local =
        base && requested.startsWith(base + "/") ? requested.slice(base.length) : requested
      const document = originalMarkdown
        ? byKey.get(originalMarkdown.document)
        : byRoute.get(local.endsWith("/") ? local : local + "/")
      const page =
        document && scope.runtime!.resolvePage({ identity: document.identity, match: "exact" })
      const excerpt =
        page?.status === "exact" &&
        (await page.read(originalMarkdown?.section ?? query.get("section") ?? undefined, {
          heading: originalMarkdown ? undefined : (query.get("heading") ?? undefined),
        }))
      if (!excerpt) return json({ error: "Not found" }, 404)
      return operation === "agent"
        ? json({ ...excerpt, buildRevision: stored.revision })
        : send(excerpt.markdown, 200, "text/markdown; charset=utf-8")
    }
    return json({ error: "Not found" }, 404)
  }
}
