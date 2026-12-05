import { readFile } from "node:fs/promises"

/** @typedef {{ route: string, title: string, description?: string, dimensions: Record<string, string>, markdownPath: string }} Page */
/** @typedef {{ buildRevision: string, documents: Page[] }} Catalog */
/** @typedef {{ status: number, type: string, body: string, headers?: Record<string, string> }} Result */

/** @param {string} path */
const asset = (path) => new URL("./public/" + path, import.meta.url)
const catalog = /** @type {Catalog} */ (JSON.parse(await readFile(asset("catalog.json"), "utf8")))
const pages = new Map(catalog.documents.map((page) => [page.route, page]))
const api = "/api/v1/docs"

/**
 * @param {number} status
 * @param {string} code
 * @param {string} title
 * @param {string} detail
 * @param {string} resolution
 * @returns {Result}
 */
function problem(status, code, title, detail, resolution) {
  return {
    status,
    type: "application/problem+json",
    body: JSON.stringify({ type: "about:blank", status, code, title, detail, resolution }),
  }
}

/**
 * @param {URL} url
 * @param {string | undefined} method
 * @param {boolean} markdown
 * @returns {Promise<Result>}
 */
async function respond(url, method, markdown) {
  const route = url.searchParams.get("__docs_api_path") ?? url.pathname
  if (!route.startsWith("/api") && url.searchParams.has("__docs_missing")) {
    const alias = url.searchParams.get("__docs_markdown")
    const page = alias && pages.get("/" + alias + "/")
    if (page) {
      return {
        status: 200,
        type: "text/markdown; charset=utf-8",
        headers: {
          "Cache-Control": "public, max-age=60, s-maxage=300",
          "Content-Location": "/" + page.markdownPath,
        },
        body: await readFile(asset(page.markdownPath), "utf8"),
      }
    }
    const markdownError = markdown || alias !== null
    return {
      status: 404,
      type: markdownError ? "text/markdown; charset=utf-8" : "text/html; charset=utf-8",
      headers: { Vary: "Accept" },
      body: markdownError
        ? "# Page not found\n\nThis documentation page may have moved. See the [documentation index](/llms.txt) or the [sitemap](/sitemap.xml).\n"
        : await readFile(asset("404.html"), "utf8"),
    }
  }

  if (route !== api && route !== api + "/page") {
    return problem(
      404,
      "api_route_not_found",
      "API route not found",
      "The requested Docs SDK HTTP API route does not exist.",
      "Find supported routes in /openapi.json.",
    )
  }
  if (method !== "GET" && method !== "HEAD") {
    return {
      ...problem(
        405,
        "method_not_allowed",
        "Method not allowed",
        "This documentation API is read-only.",
        "Use GET to retrieve a response or HEAD to inspect its headers.",
      ),
      headers: { Allow: "GET, HEAD" },
    }
  }

  /** @type {Catalog | { buildRevision: string, document: Page, markdown: string }} */
  let payload = catalog
  if (route.endsWith("/page")) {
    const routes = url.searchParams.getAll("path")
    if (routes.length !== 1 || !routes[0].startsWith("/")) {
      return problem(
        400,
        "invalid_path",
        "Invalid document path",
        "Supply one root-relative documentation path.",
        "Use a route from GET /api/v1/docs as the path parameter.",
      )
    }
    const path = routes[0].endsWith("/") ? routes[0] : routes[0] + "/"
    const page = pages.get(path)
    if (!page) {
      return problem(
        404,
        "document_not_found",
        "Document not found",
        "No published document has the requested route.",
        "Get the current list of routes from GET /api/v1/docs.",
      )
    }
    payload = {
      buildRevision: catalog.buildRevision,
      document: page,
      markdown: await readFile(asset(page.markdownPath), "utf8"),
    }
  }

  return {
    status: 200,
    type: "application/json; charset=utf-8",
    headers: { "Cache-Control": "public, max-age=60, s-maxage=300" },
    body: JSON.stringify(payload),
  }
}

/**
 * @param {import("node:http").IncomingMessage} request
 * @param {import("node:http").ServerResponse} response
 * @param {boolean} markdown
 */
export async function handlePublicDocs(request, response, markdown) {
  let result
  try {
    const url = new URL(request.url ?? "/", "http://localhost")
    result = await respond(url, request.method, markdown)
  } catch {
    result = problem(
      500,
      "publication_unavailable",
      "Publication unavailable",
      "The current publication could not be read.",
      "Retry shortly or see the documentation index at /llms.txt.",
    )
  }
  response.writeHead(result.status, {
    "Cache-Control": "no-store",
    "Content-Type": result.type,
    ...result.headers,
  })
  response.end(request.method === "HEAD" ? undefined : result.body)
}
