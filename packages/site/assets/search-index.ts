import { closestSubheading, queryTerms } from "@docs-sdk-dev/reader/search"
import { matchesCondition, scopeLabel } from "@docs-sdk-dev/reader"
import { createStaticSearchClient, type StaticSearchClient } from "@zbsearch/static"
import { searchFields, type SearchFilterOptions } from "@docs-sdk-dev/web/search-contract"
/** What a search record stores for a result; the index is built from these (see searchFiles). */
type Hit = {
  document?: string
  title: string
  heading?: string
  route: string
  snippet: string
  context: Partial<{ [key: string]: string }>
  projection?: Record<string, string>
  subheadings?: { anchor: string; text: string }[]
  tags?: string[]
  products?: string[]
  productSections?: string[]
}
export type SearchResult = {
  title: string
  heading?: string
  subheading?: string
  route: string
  snippet: string
  category?: string
}
/** What a reader narrows results to: a page scope (current context), a top-level section, and tags (any of them). */
export type SearchFilter = {
  acceptRoute?(route: string, projection?: Record<string, string>): boolean
  scope?: string
  product?: string
  productSection?: string
  section?: string
  tags?: readonly string[]
}
/** The filters an index offers, with section labels resolved. */
export type SearchFilters = { sections: { value: string; label: string }[]; tags: string[] }

// As in Lenso Docs, the search box reads a static, sharded index: the dictionary first, then only the shards a query
// needs. Titles count most, then headings; body text least.
const fields = [...searchFields]
const boost = { title: 4, heading: 3, segmentedLabels: 3, subheadingText: 2, description: 2 }
const visibleHits = 8

type Loaded = { client: StaticSearchClient; filters: SearchFilters }
const clients = new Map<string, Promise<Loaded>>()
function load(baseUrl: string) {
  const cached = clients.get(baseUrl)
  if (cached) return cached
  const base = baseUrl.endsWith("/") ? baseUrl : baseUrl + "/"
  let options: SearchFilterOptions | undefined
  const ready = (async () => {
    // The filters ride in the manifest the client fetches anyway, so reading them costs no request.
    const client = createStaticSearchClient({
      fetchBytes: async (path) => {
        const response = await fetch(base + path)
        if (!response.ok)
          throw new Error(`Search index file ${base + path} returned HTTP ${response.status}.`)
        const bytes = new Uint8Array(await response.arrayBuffer())
        if (path === "manifest.json")
          options = (
            JSON.parse(new TextDecoder().decode(bytes)) as { docsFilters?: SearchFilterOptions }
          ).docsFilters
        return bytes
      },
    })
    await client.preload()
    const filters: SearchFilters = {
      sections: (options?.sections ?? []).map((value) => ({
        value,
        label: options?.labels?.[value] ?? scopeLabel(value),
      })),
      tags: options?.tags ?? [],
    }
    return { client, filters }
  })().catch((error) => {
    clients.delete(baseUrl)
    throw error
  })
  clients.set(baseUrl, ready)
  return ready
}
/** Forget every loaded index, so the next query reads the published files again. */
export function resetSearchIndex() {
  clients.clear()
}
/** Editions agree when every dimension the record has matches the page's; a page without editions matches any. */
const compatible = (record: Hit["context"], context: { [key: string]: string }) =>
  Object.entries(context).every(([key, value]) => !(key in record) || record[key] === value)
const within = (record: Hit, scope: string) => !!record.document?.startsWith(`document:${scope}/`)

/** The sections and tags an index can narrow results by; empty lists when it offers none. */
export async function searchFilters(baseUrl: string) {
  return (await load(baseUrl)).filters
}

export async function search(
  text: string,
  context: Record<string, string>,
  baseUrl: string,
  filter: SearchFilter = {},
  signal?: AbortSignal,
  localeKey = "locale",
) {
  // The words that carry the question, as agent search ranks them: "how do I" and "the" do not count.
  const term = queryTerms(text, context[localeKey]).join(" ")
  const { client, filters } = await load(baseUrl)
  const find = async (limit: number) => {
    signal?.throwIfAborted()
    const result = await client.search<Hit>({ term, properties: fields, boost, limit })
    signal?.throwIfAborted()
    return result.hits
  }
  // Filters this index does not offer, such as a section kept from another language's index, do not apply.
  const section =
    filter.section && filters.sections.some((item) => item.value === filter.section)
      ? filter.section
      : undefined
  const tags = (filter.tags ?? []).filter((tag) => filters.tags.includes(tag))
  const matches = filter.acceptRoute
  const matching = (record: Hit) =>
    (matches
      ? matches(record.route, record.projection)
      : compatible(record.context, context) && matchesCondition(record.projection, context)) &&
    (!filter.scope || within(record, filter.scope)) &&
    (!filter.product || !!record.products?.includes(filter.product)) &&
    (!filter.productSection || !!record.productSections?.includes(filter.productSection)) &&
    (!section || within(record, section)) &&
    (!tags.length || !!record.tags?.some((tag) => tags.includes(tag)))
  const narrowed = !!(
    filter.scope ||
    filter.product ||
    filter.productSection ||
    section ||
    tags.length
  )
  // The published locale index normally makes the first eight candidates sufficient. Edition, scope, section and tag
  // filters can discard candidates, so keep their wider search and backfill if a locale-only query encounters a mismatch.
  const limit = narrowed
    ? 100
    : Object.keys(context).every((key) => key === localeKey)
      ? visibleHits
      : 40
  const hits = await find(limit)
  let records = hits.map((hit) => hit.document).filter(matching)
  if (hits.length === limit && records.length < visibleHits && limit < 100)
    records = (await find(limit === visibleHits ? 40 : 100))
      .map((hit) => hit.document)
      .filter(matching)
  return records.slice(0, visibleHits).map((record): SearchResult => {
    const subheading = closestSubheading(record.subheadings, text, context[localeKey])
    return {
      title: record.title,
      ...(record.heading ? { heading: record.heading } : {}),
      snippet: record.snippet,
      category: filters.sections.find(({ value }) => within(record, value))?.label,
      ...(subheading
        ? {
            route: `${record.route.split("#")[0]}#${subheading.anchor}`,
            subheading: subheading.text,
          }
        : { route: record.route }),
    }
  })
}
