import { readFile, realpath, stat } from "node:fs/promises"
import { extname, join } from "node:path"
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
  type Manifest,
  type Context,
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
import { createPageContextPresenter } from "@docs-sdk-dev/web/context-bridge"
import { contextParameter } from "@docs-sdk-dev/web/context-url"
import { createDocs } from "@docs-sdk-dev/web/application"
import { prepareRequestPage, readAgentContext, type RuntimeReader } from "@docs-sdk-dev/web/runtime"
import { hideProtectedPage, revalidateProtectedHistory } from "@docs-sdk-dev/web/protected-history"
import { openSiteAccess, type openSiteSsr } from "./server-renderer.js"
import { assetResponse, publishedTypes } from "./published-file.js"

type Renderer = Awaited<ReturnType<typeof openSiteSsr>>
const api = "/api/docs/"
const historyGuard = `<script>(${revalidateProtectedHistory.toString()})(${hideProtectedPage.toString()})</script>`
const safePath = (path: string) =>
  path.startsWith("/") && !path.startsWith("//") && !/[\\\u0000-\u001f]|%(?:2f|5c)/i.test(path)

async function privateResponse(request: Request, result: Response) {
  const headers = new Headers(result.headers)
  const vary = headers.get("vary")
  headers.set("vary", vary ? `${vary}, ${policyHeaders.vary}` : policyHeaders.vary)
  headers.set("cache-control", policyHeaders["cache-control"])
  if (!headers.has("x-content-type-options"))
    headers.set("x-content-type-options", policyHeaders["x-content-type-options"])
  const head = request.method === "HEAD"
  if (head) await result.body?.cancel()
  return new Response(head ? null : result.body, { status: result.status, headers })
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
  const stored = JSON.parse(
    await readFile(join(directory, siteAccessFile), "utf8"),
  ) as StoredSiteAccess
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
  const allMarkdown = new Map<string, { document: string; section?: string; context?: Context }>()
  for (const entry of createManifest(documents, stored.revision).documents) {
    if (!dynamicRoutes.has(entry.route)) continue
    for (const projection of [entry, ...(entry.contextVariants ?? [])]) {
      const context = "context" in projection ? projection.context : undefined
      allMarkdown.set("/" + projection.markdown, { document: entry.key, context })
      for (const section of projection.sections)
        allMarkdown.set("/" + section.markdown, {
          document: entry.key,
          section: section.id,
          context,
        })
    }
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
              derivedDimensionSources: plan.derivedDimensionSources,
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
    request: Request,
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
      return undefined

    const send = (
      body: string | null,
      status: number,
      type = "text/plain; charset=utf-8",
      headers: Record<string, string> = {},
    ) =>
      new Response(request.method === "HEAD" ? null : body, {
        status,
        headers: { "content-type": type, ...policyHeaders, ...headers },
      })
    const json = (value: unknown, status = 200) =>
      send(JSON.stringify(value), status, "application/json; charset=utf-8")
    const method = request.method
    const readMethod = method === "GET" || method === "HEAD"
    if (!endpoint && (operation === "mcp" ? method !== "POST" : !readMethod))
      return send(null, 405, undefined, { allow: operation === "mcp" ? "POST" : "GET, HEAD" })
    const input = stored.origin
      ? new Request(new URL(url.pathname + url.search, stored.origin), request)
      : request
    if (endpoint) {
      const result = await access.handle?.(input)
      if (!result) return send("Not found", 404)
      return privateResponse(request, result)
    }

    const scope = await docs.forRequest(input)
    try {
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
        if (asset) return undefined
        if (markdownPath) return json({ error: "Not found" }, 404)
        if (!html && operation === undefined) return undefined
        if (login && !view.account) {
          const next = url.pathname + url.search
          const returnTo = safePath(next) ? `?returnTo=${encodeURIComponent(next)}` : ""
          return send(null, 302, undefined, { location: base + login + returnTo })
        }
        authState.status = !view.account ? "sign-in" : auth?.upgrade ? "locked" : "denied"
        return await renderPage(marker(view.account ? "Access required" : "Sign in"), status)
      }
      if (asset) {
        if (!view.allowsAsset(path)) return undefined
        const file = join(directory, siteAccessAssets, path.slice(1))
        const found = await realpath(file).catch(() => undefined)
        if (found !== file) return send("Not found", 404)
        const info = await stat(file)
        if (!info.isFile()) return send("Not found", 404)
        const type = publishedTypes[extname(path).toLowerCase()] ?? "application/octet-stream"
        return assetResponse(request, file, type, info.size, policyHeaders["cache-control"], {
          ...policyHeaders,
          "content-security-policy": "sandbox; default-src 'none'",
          ...(/^text\/(?:html|javascript)|application\/octet-stream/.test(type) && {
            "content-disposition": "attachment",
          }),
        })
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
        if (!page) return undefined
        if (!path.endsWith("/") && !path.endsWith("/index.html"))
          return send(null, 308, undefined, { location: base + route + url.search })
        return await renderPage(page, 200, project())
      }
      const publication = project()
      const { manifest } = publication
      const byKey = new Map(view.documents.map((document) => [document.key, document]))
      const byRoute = new Map(view.documents.map((document) => [document.route, document]))
      if (operation === "mcp") {
        return privateResponse(request, await servePublicationMcp(input, publication))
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
        const requested = context
        const { reader } = scope.runtime!
        const options = manifest.dimensionDeclarations?.length
          ? contextualSearch(manifest, reader, requested).options
          : { context: requested, locale: requested[localeKey] }
        const retrieval = createRetrieval({
          revision: manifest.buildRevision,
          index: publication.search,
        })
        const { hits } = await retrieval.query(term, {
          ...options,
          limit: 30,
          signal: input.signal,
        })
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
        return await renderPage(marker("Search documentation"), 200, publication)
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
        const entry = manifest.documents.find(({ key }) => key === document?.key)
        if (!entry) return json({ error: "Not found" }, 404)
        const readingUrl = new URL(input.url)
        for (const [name, value] of Object.entries(originalMarkdown?.context ?? {}))
          readingUrl.searchParams.set(contextParameter(name), value)
        const readingRequest = originalMarkdown?.context ? new Request(readingUrl, input) : input
        const { page } = await prepareRequestPage(
          scope.runtime!,
          entry,
          publication.contexts?.[entry.key],
          createPageContextPresenter(manifest, base),
          { request: readingRequest, restricted: true },
        )
        if (!page) return json({ error: "Not found" }, 404)
        const section = originalMarkdown?.section ?? query.get("section") ?? undefined
        const options = {
          heading: originalMarkdown ? undefined : (query.get("heading") ?? undefined),
        }
        if (operation === "agent") {
          const context = await readAgentContext(page, section, options)
          return context ? json(context) : json({ error: "Not found" }, 404)
        }
        const excerpt = await page.read(section, options)
        return excerpt
          ? send(excerpt.markdown, 200, "text/markdown; charset=utf-8")
          : json({ error: "Not found" }, 404)
      }
      return json({ error: "Not found" }, 404)
    } finally {
      scope.dispose()
    }
  }
}
