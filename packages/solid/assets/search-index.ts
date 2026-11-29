import { closestSubheading, queryTerms } from "@docs-sdk-dev/core/reader"
import { createStaticSearchClient, type StaticSearchClient } from "@zbsearch/static"
/** What a search record stores for a result; the index is built from these (see searchFiles). */
type Hit = { document?: string; title: string; heading?: string; route: string; snippet: string; context: Partial<{ [key: string]: string }>;
  subheadings?: { anchor: string; text: string }[] }
export type SearchResult = { title: string; heading?: string; subheading?: string; route: string; snippet: string }

// As in Lenso Docs, the search box reads a static, sharded index: the dictionary first, then only the shards a query
// needs. Titles count most, then headings; body text least.
const fields = ["title", "heading", "segmentedLabels", "subheadingText", "description", "text"]
const boost = { title: 4, heading: 3, segmentedLabels: 3, subheadingText: 2, description: 2 }

const clients = new Map<string, Promise<StaticSearchClient>>()
function load(baseUrl: string) {
  const cached = clients.get(baseUrl)
  if (cached) return cached
  const ready = (async () => {
    const searcher = createStaticSearchClient({ baseUrl })
    await searcher.preload()
    return searcher
  })().catch(error => { clients.delete(baseUrl); throw error })
  clients.set(baseUrl, ready)
  return ready
}
/** Editions agree when every dimension the record has matches the page's; a page without editions matches any. */
const compatible = (record: Hit["context"], context: { [key: string]: string }) =>
  Object.entries(context).every(([key, value]) => !(key in record) || record[key] === value)

export async function search(text: string, context: Record<string, string>, baseUrl: string, scope?: string) {
  // The words that carry the question, as agent search ranks them: "how do I" and "the" do not count.
  const term = queryTerms(text, context.locale).join(" ")
  const hits = (await (await load(baseUrl)).search<Hit>({ term, properties: fields, boost, limit: scope ? 100 : 40 })).hits
  return hits.map(hit => hit.document).filter(record =>
    compatible(record.context, context) && (!scope || record.document?.startsWith(`document:${scope}/`))).slice(0, 8)
    .map((record): SearchResult => {
      const subheading = closestSubheading(record.subheadings, text, context.locale)
      return { title: record.title, ...(record.heading ? { heading: record.heading } : {}), snippet: record.snippet,
        ...(subheading ? { route: `${record.route.split("#")[0]}#${subheading.anchor}`, subheading: subheading.text } : { route: record.route }) }
    })
}
