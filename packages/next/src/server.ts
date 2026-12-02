import "server-only"
import { connection } from "next/server.js"
import type { Metadata } from "next"
import type { Document } from "@docs-sdk-dev/core"
import { localeAlternates, type SearchResult, type createSearch, type createSemanticReader } from "@docs-sdk-dev/core/reader"
import type { Manifest, createReader } from "@docs-sdk-dev/reader"
import type { PresentedPage } from "@docs-sdk-dev/react/server"
import type { WebResourceAsset } from "@docs-sdk-dev/node/internal/web-publication"
import { isProviderAssetPath } from "@docs-sdk-dev/core"
import { createDocumentPresenter } from "@docs-sdk-dev/web/runtime"

type PageEntry = Manifest["documents"][number]
type Awaitable<T> = T | Promise<T>

export { openPublication, publicPublication } from "./publication.js"

export interface DocsPublication {
  manifest: Manifest
  readDocument(page: PageEntry): Awaitable<Document>
  readContext?(page: PageEntry): PresentedPage["context"]
  readMarkdown?(page: PageEntry): Awaitable<string>
  readResource?(path: string): Awaitable<WebResourceAsset | undefined>
  reader?: ReturnType<typeof createReader>
  resolve?: ReturnType<typeof createSemanticReader>["resolve"]
  search?(text: string, options?: Parameters<ReturnType<typeof createSearch>["query"]>[1]): Awaitable<readonly SearchResult[]>
}

function route(slug: readonly string[]) {
  const parts = slug.map(part => encodeURIComponent(part))
  return parts.length ? "/" + parts.join("/") + "/" : "/"
}

function routeParams(path: string) {
  return { slug: path.split("/").filter(Boolean).map(decodeURIComponent) }
}

const assetTypes = new Map([
  ["js", "text/javascript"], ["mjs", "text/javascript"], ["css", "text/css"], ["txt", "text/plain"], ["json", "application/json"],
  ["svg", "image/svg+xml"], ["png", "image/png"], ["jpg", "image/jpeg"], ["webp", "image/webp"], ["gif", "image/gif"],
  ["avif", "image/avif"], ["woff", "font/woff"], ["woff2", "font/woff2"], ["wasm", "application/wasm"],
])

function index({ manifest }: DocsPublication) {
  const routes = new Map(manifest.documents.map(page => [route(routeParams(page.route).slug), page]))
  const present = createDocumentPresenter(manifest.documents, { views: manifest.navigationViews,
    declarations: manifest.dimensionDeclarations, editions: manifest.dimensionPolicy, dimensions: manifest.dimensionPolicy?.order }, manifest.outlineView)
  return { routes, present, languages: localeAlternates(manifest.documents) }
}

function metadata(page: PageEntry | undefined, base: string, languages: ReturnType<typeof localeAlternates>): Metadata {
  if (!page) return {}
  const alternates = languages.get(page.key)
  return { title: page.title, description: page.description, alternates: { canonical: base + page.route,
    ...(alternates && { languages: Object.fromEntries(alternates.map(item => [item.locale, base + item.route])) }),
  } }
}

export function createDocs(settings: {
  publicPublication(): Awaitable<DocsPublication>
  /** Authorize the current request and return a publication containing only the pages the caller can see. */
  authorizePrivate?(): Awaitable<DocsPublication | null>
  basePath?: string
}) {
  const base = settings.basePath ?? ""
  const publicIndexes = new WeakMap<Manifest, ReturnType<typeof index>>()
  async function publicPage(slug: readonly string[]) {
    const publication = await settings.publicPublication()
    let lookup = publicIndexes.get(publication.manifest)
    if (!lookup) {
      lookup = index(publication)
      publicIndexes.set(publication.manifest, lookup)
    }
    return { publication, lookup, entry: lookup.routes.get(route(slug)) }
  }
  async function present(publication: DocsPublication, lookup: ReturnType<typeof index>, entry: PageEntry | undefined, isPublic = true): Promise<PresentedPage | null> {
    if (!entry) return null
    const document = await publication.readDocument(entry)
    if (entry.route !== document.route || entry.key !== document.key)
      throw new Error("The rendered document does not match the selected publication entry.")
    const context = publication.readContext?.(entry)
    return { document, ...lookup.present(entry), ...(context && { context }), ...(isPublic && publication.readResource && { resourceBase: base }) }
  }

  return {
    async getPage(slug: readonly string[]) {
      const { publication, lookup, entry } = await publicPage(slug)
      return present(publication, lookup, entry)
    },
    async getMetadata(slug: readonly string[]) {
      const { entry, lookup } = await publicPage(slug)
      return metadata(entry, base, lookup.languages)
    },
    async generateStaticParams() {
      return (await settings.publicPublication()).manifest.documents.map(entry => routeParams(entry.route))
    },
    async getPrivatePage(slug: readonly string[]) {
      await connection()
      const publication = await settings.authorizePrivate?.()
      if (!publication) return null
      const lookup = index(publication)
      return present(publication, lookup, lookup.routes.get(route(slug)), false)
    },
    async getResourceAsset(path: readonly string[], request?: Request) {
      const name = ["resource-assets", ...path].join("/")
      if (!path.length || path.some(part => part.includes("/")) || !isProviderAssetPath(name)) return new Response(null, { status: 404 })
      const asset = await (await settings.publicPublication()).readResource?.(name)
      if (!asset) return new Response(null, { status: 404 })
      const etag = '"' + asset.sha256 + '"'
      const headers = { etag, "cache-control": "public, max-age=0, must-revalidate", "x-content-type-options": "nosniff",
        "content-type": assetTypes.get(name.split(".").at(-1) ?? "") ?? "application/octet-stream" }
      const validators = request?.headers.get("if-none-match")?.split(",").map(tag => tag.trim().replace(/^W\//, ""))
      if (validators?.includes(etag) || validators?.includes("*")) return new Response(null, { status: 304, headers })
      return new Response(request?.method === "HEAD" ? null : Buffer.from(asset.base64, "base64"), { headers })
    },
    async getRedirect(slug: readonly string[]) {
      const { publication, entry } = await publicPage(slug)
      if (!entry) return publication.manifest.redirects?.find(item => item.from === route(slug))?.to
    },
    async getAgentContext(slug: readonly string[], section?: string) {
      const { publication, entry } = await publicPage(slug)
      if (!entry || !publication.reader) return null
      const excerpt = await publication.reader.read(entry.identity, section)
      if (!excerpt) return null
      return { ...excerpt, buildRevision: publication.manifest.buildRevision }
    },
    async resolveFact(...args: Parameters<NonNullable<DocsPublication["resolve"]>>) {
      return (await settings.publicPublication()).resolve?.(...args) ?? { status: "not-found" as const }
    },
    async search(text: string, options?: Parameters<NonNullable<DocsPublication["search"]>>[1]) {
      const publication = await settings.publicPublication()
      return await publication.search?.(text, options) ?? []
    },
    async getMarkdown(slug: readonly string[]) {
      const { publication, entry } = await publicPage(slug)
      return entry && publication.readMarkdown ? publication.readMarkdown(entry) : undefined
    },
  }
}
