import { prefersMarkdown } from "./markdown-delivery.js"

export interface AgentDocument {
  route: string
  title: string
  description?: string
  dimensions: Readonly<Record<string, string>>
  markdownPath: string
}

export interface AgentDelivery {
  base: string
  buildRevision: string
  documents: AgentDocument[]
  locale: string
  home?: AgentDocument
  indexes: string[]
  canonicalPages?: Readonly<Record<string, string>>
  vercelApiQuota?: ApiQuota
}

export type ApiQuota = { requests: number; seconds: number }

export function createApiQuota({ requests, seconds }: ApiQuota, now = Date.now) {
  const policy = "docs-api"
  const width = seconds * 1000
  let window = -1
  const entries = new Map<string, number>()
  const overflow = ""
  return function consume(ip: string) {
    const time = now()
    const turn = Math.floor(time / width)
    if (turn !== window) {
      window = turn
      entries.clear()
    }
    // Bound memory even when a single instance sees many network peers.
    const key = entries.has(ip) || entries.size < 4096 ? ip : overflow
    const used = entries.get(key) ?? 0
    const allowed = used < requests
    if (allowed) entries.set(key, used + 1)
    const retryAfter = Math.ceil(((turn + 1) * width - time) / 1000)
    const headers = {
      "Cache-Control": "private, no-store",
      "RateLimit-Policy": `${policy};q=${requests};w=${seconds}`,
      RateLimit: `${policy};a=${Math.max(0, requests - used - Number(allowed))};w=${retryAfter}`,
      ...(!allowed && { "Retry-After": String(retryAfter) }),
    }
    return { allowed, headers }
  }
}

const api = "/api/v1/docs"

export function isAgentApiPath(path: string) {
  return /^\/api(?:\/v1(?:\/.*)?|\/?)$/.test(path)
}
const markdownType = "text/markdown; charset=utf-8"
const cache = "public, max-age=60, s-maxage=300"

function problem(
  status: number,
  code: string,
  title: string,
  detail: string,
  resolution: string,
  headers?: Record<string, string>,
) {
  return Response.json(
    { type: "about:blank", status, code, title, detail, resolution },
    {
      status,
      headers: {
        "Content-Type": "application/problem+json",
        "Cache-Control": "no-store",
        ...headers,
      },
    },
  )
}

export function createAgentDelivery(
  publication: AgentDelivery,
  quota?: ReturnType<typeof createApiQuota>,
) {
  const { base, documents, home, locale, buildRevision } = publication
  const pages = new Map(documents.map((page) => [page.route, page]))
  const locales = new Set(documents.map((page) => page.dimensions[locale]))
  const catalog = { buildRevision, documents }
  const discovery = {
    version: "v1",
    openapi: base + "/openapi.json",
    documentation: documents.some((page) => page.route === base + "/developers/")
      ? base + "/developers/"
      : base + "/openapi.json",
    versioning: base + "/api-versioning.md",
    operations: { listDocs: base + api, getDocPage: base + api + "/page" },
  }
  const apiHeaders = {
    "Cache-Control": cache,
    Link: "<" + discovery.versioning + '>; rel="deprecation"; type="text/markdown"',
  }
  function pageAt(route: string) {
    const directory = route.endsWith("/") ? route : route + "/"
    const exact = pages.get(directory)
    if (exact || !directory.includes("%") || /%(?:2f|5c)/i.test(directory)) return exact
    try {
      return pages.get(decodeURIComponent(directory))
    } catch {
      return undefined
    }
  }
  async function handleApi(url: URL, route: string, method: string, read: AssetReader) {
    const discover = route === "/api" || route === "/api/v1"
    if (!discover && route !== api && route !== api + "/page")
      return problem(
        404,
        "api_route_not_found",
        "API route not found",
        "The requested documentation API route does not exist.",
        "Find supported operations at " + discovery.openapi + ".",
      )
    if (method !== "GET" && method !== "HEAD")
      return problem(
        405,
        "method_not_allowed",
        "Method not allowed",
        "This documentation API is read-only.",
        "Use GET or HEAD.",
        { Allow: "GET, HEAD" },
      )
    if (discover) return Response.json(discovery, { headers: apiHeaders })
    if (route === api) {
      const requested = url.searchParams.getAll("locale")
      const selected = requested[0]
      if (requested.length > 1 || (selected !== undefined && !locales.has(selected)))
        return problem(
          400,
          "invalid_locale",
          "Invalid locale",
          "The locale parameter must name one published locale.",
          "Omit locale to list every edition and inspect its dimensions.",
        )
      return Response.json(
        selected === undefined
          ? catalog
          : {
              buildRevision,
              documents: documents.filter((page) => page.dimensions[locale] === selected),
            },
        { headers: apiHeaders },
      )
    }
    const routes = url.searchParams.getAll("path")
    const path = routes[0]
    if (routes.length !== 1 || !path?.startsWith("/") || path.startsWith("//"))
      return problem(
        400,
        "invalid_path",
        "Invalid document path",
        "Supply one root-relative documentation route.",
        "Use a route from " + base + api + ".",
      )
    const page = pageAt(path)
    if (!page)
      return problem(
        404,
        "document_not_found",
        "Document not found",
        "No published document has the requested route.",
        "Get the current routes from " + base + api + ".",
      )
    const source = await read(page.markdownPath)
    if (!source.ok) throw new Error("Published Markdown is unavailable.")
    return Response.json(
      { buildRevision, document: page, markdown: await source.text() },
      { headers: apiHeaders },
    )
  }
  return async function respond(
    request: Request,
    path: string,
    read: AssetReader,
    clientIp?: string,
  ) {
    if (!path.startsWith(base + "/")) return
    const route = path.slice(base.length)
    const reading = request.method === "GET" || request.method === "HEAD"
    const url = new URL(request.url)
    let result: Response | undefined
    if (isAgentApiPath(route)) {
      const state = quota && clientIp ? quota(clientIp) : undefined
      if (state && !state.allowed)
        result = problem(
          429,
          "rate_limit_exceeded",
          "Too Many Requests",
          "The documentation API request quota for this window was reached.",
          "Wait for the Retry-After delay before retrying.",
          state.headers,
        )
      else
        try {
          result = await handleApi(url, route.replace(/\/$/, ""), request.method, read)
        } catch {
          result = problem(
            500,
            "publication_unavailable",
            "Publication unavailable",
            "The current publication could not be read.",
            "Retry shortly or read " + base + "/llms.txt.",
          )
        }
      if (state?.allowed)
        for (const [header, value] of Object.entries(state.headers))
          result.headers.set(header, value)
    } else if (reading) {
      if (route === "/" && url.searchParams.get("mode") === "agent") {
        result = await read(base + "/agent.json")
      } else if (route.endsWith(".md")) {
        const page = route === "/index.md" ? home : pageAt(path.slice(0, -3))
        if (page) {
          const location = page.markdownPath
          const source = await read(location)
          const canonical = publication.canonicalPages?.[page.route]
          if (source.ok)
            result = new Response(source.body, {
              headers: {
                "Content-Type": markdownType,
                "Content-Location": location,
                ...(canonical && { Link: "<" + canonical + '>; rel="canonical"' }),
                "Cache-Control": cache,
              },
            })
        }
      }
    }
    return result && request.method === "HEAD"
      ? new Response(null, { status: result.status, headers: result.headers })
      : result
  }
}

type AssetReader = (path: string) => Promise<Response>

export function agentNotFound(request: Request, base: string, alias = false) {
  if (!alias && !prefersMarkdown(request.headers.get("accept"))) return
  return new Response(
    request.method === "HEAD"
      ? null
      : "# Page not found\n\nThis documentation page may have moved. See the [documentation index](" +
          base +
          "/llms.txt).\n",
    {
      status: 404,
      headers: { "Content-Type": markdownType, Vary: "Accept", "Cache-Control": "no-store" },
    },
  )
}
