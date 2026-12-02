import "server-only"
import { connection } from "next/server.js"
import type { Metadata } from "next"
import type { Document } from "@docs-sdk-dev/core"
import type { SearchResult, createSearch } from "@docs-sdk-dev/core/reader"
import type { Manifest } from "@docs-sdk-dev/reader"
import type { PresentedPage } from "@docs-sdk-dev/react/server"
import { createDocumentPresenter } from "@docs-sdk-dev/web/runtime"

type PageEntry = Manifest["documents"][number]
type Awaitable<T> = T | Promise<T>

export { openPublication } from "./publication.js"

export interface DocsPublication {
  manifest: Manifest
  readDocument(page: PageEntry): Awaitable<Document>
  readMarkdown?(page: PageEntry): Awaitable<string>
  search?(text: string, options?: Parameters<ReturnType<typeof createSearch>["query"]>[1]): Awaitable<readonly SearchResult[]>
}

function route(slug: readonly string[]) {
  const parts = slug.map(part => encodeURIComponent(part))
  return parts.length ? "/" + parts.join("/") + "/" : "/"
}

function routeParams(path: string) {
  return { slug: path.split("/").filter(Boolean).map(decodeURIComponent) }
}

function index({ manifest }: DocsPublication) {
  const routes = new Map(manifest.documents.map(page => [route(routeParams(page.route).slug), page]))
  const present = createDocumentPresenter(manifest.documents, { views: manifest.navigationViews,
    declarations: manifest.dimensionDeclarations, editions: manifest.dimensionPolicy, dimensions: manifest.dimensionPolicy?.order }, manifest.outlineView)
  return { routes, present }
}

function metadata(page: PageEntry | undefined, base: string): Metadata {
  if (!page) return {}
  return { title: page.title, description: page.description, alternates: { canonical: base + page.route } }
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
  async function present(publication: DocsPublication, lookup: ReturnType<typeof index>, entry: PageEntry | undefined): Promise<PresentedPage | null> {
    if (!entry) return null
    const document = await publication.readDocument(entry)
    if (entry.route !== document.route || entry.key !== document.key)
      throw new Error("The rendered document does not match the selected publication entry.")
    return { document, ...lookup.present(entry) }
  }

  return {
    async getPage(slug: readonly string[]) {
      const { publication, lookup, entry } = await publicPage(slug)
      return present(publication, lookup, entry)
    },
    async getMetadata(slug: readonly string[]) {
      return metadata((await publicPage(slug)).entry, base)
    },
    async generateStaticParams() {
      return (await settings.publicPublication()).manifest.documents.map(entry => routeParams(entry.route))
    },
    async getPrivatePage(slug: readonly string[]) {
      await connection()
      const publication = await settings.authorizePrivate?.()
      if (!publication) return null
      const lookup = index(publication)
      return present(publication, lookup, lookup.routes.get(route(slug)))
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
