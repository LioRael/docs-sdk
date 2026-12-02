import "server-only"
import { connection } from "next/server.js"
import type { Metadata } from "next"
import type { Document } from "@docs-sdk-dev/core"
import { localeAlternates, type SearchResult, type createSearch, type createSemanticReader } from "@docs-sdk-dev/core/reader"
import type { Manifest, createReader } from "@docs-sdk-dev/reader"
import type { PresentedPage } from "@docs-sdk-dev/react/server"
import { createDocumentPresenter } from "@docs-sdk-dev/web/runtime"

type PageEntry = Manifest["documents"][number]
type Awaitable<T> = T | Promise<T>

export { openPublication } from "./publication.js"

export interface DocsPublication {
  manifest: Manifest
  readDocument(page: PageEntry): Awaitable<Document>
  readContext?(page: PageEntry): PresentedPage["context"]
  readMarkdown?(page: PageEntry): Awaitable<string>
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
  async function present(publication: DocsPublication, lookup: ReturnType<typeof index>, entry: PageEntry | undefined): Promise<PresentedPage | null> {
    if (!entry) return null
    const document = await publication.readDocument(entry)
    if (entry.route !== document.route || entry.key !== document.key)
      throw new Error("The rendered document does not match the selected publication entry.")
    const context = publication.readContext?.(entry)
    return { document, ...lookup.present(entry), ...(context && { context }) }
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
      return present(publication, lookup, lookup.routes.get(route(slug)))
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
