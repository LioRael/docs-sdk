import {
  buildStaticIndex,
  DICTIONARY_FILE,
  encodeCompactDictionary,
  type CompactNode,
} from "@zbsearch/static"
import { segmentSearchText } from "@docs-sdk-dev/reader/search"
import { searchFields } from "@docs-sdk-dev/web/search-contract"
import { record } from "@docs-sdk-dev/reader/content-schema"
import { type SearchRecord } from "@docs-sdk-dev/core"
import { scopeLabel } from "@docs-sdk-dev/reader"

// Advance when the emitted sidecar bytes change for the same input records.
export const searchWriterRevision = "ordered-edges-v1"

/**
 * The site's search index for a set of search records, as Lenso Docs builds it: ZBSearch's static shards, so the search
 * box fetches only the dictionary and the shards a query needs instead of the whole index. Records keep only what a
 * result shows; agents read the full index (search.json) instead.
 */
export async function searchFiles(
  records: readonly SiteSearchRecord[],
  options: { labels?: Readonly<Record<string, string>>; localeDimension?: string } = {},
) {
  const { files } = await buildStaticIndex({
    records: records.map((record) => {
      const segment = (text: string) =>
        segmentSearchText(text, record.context[options.localeDimension ?? "locale"])
      const labels = [record.title, record.heading].filter(Boolean).join(" ")
      const segmentedLabels = segment(labels)
      return {
        title: record.title,
        ...(record.heading ? { heading: record.heading } : {}),
        ...(segmentedLabels === labels ? {} : { segmentedLabels }),
        subheadingText: segment(
          (record.subheadings ?? []).map((subheading) => subheading.text).join(" "),
        ),
        ...(record.description ? { description: segment(record.description) } : {}),
        text: segment(record.text),
        document: record.document,
        route: record.route,
        snippet: record.snippet,
        context: record.context,
        ...(record.projection && { projection: record.projection }),
        ...(record.subheadings ? { subheadings: record.subheadings } : {}),
        ...(record.tags?.length ? { tags: record.tags } : {}),
        ...(record.products?.length ? { products: record.products } : {}),
        ...(record.productSections?.length ? { productSections: record.productSections } : {}),
      }
    }),
    schema: Object.fromEntries(searchFields.map((field) => [field, "string" as const])),
  })
  orderDictionaryEdges(files)
  const filters = searchFilters(records, options.labels)
  if (filters) {
    // The search box reads the manifest before its first query anyway, so the filters cost no request of their own.
    const manifest: unknown = JSON.parse(new TextDecoder().decode(files.get("manifest.json")))
    if (!record(manifest)) throw new Error("The search compiler returned an invalid manifest.")
    files.set(
      "manifest.json",
      new TextEncoder().encode(JSON.stringify({ ...manifest, docsFilters: filters })),
    )
  }
  return files
}

/** Group similar edge labels for compression without changing terms, postings or the build ID. */
function orderDictionaryEdges(files: Map<string, Uint8Array>) {
  const bytes = files.get(DICTIONARY_FILE)
  if (!bytes) throw new Error("The search compiler did not emit a dictionary.")
  const { buildId, props } = JSON.parse(new TextDecoder().decode(bytes)) as {
    buildId: string
    props: Parameters<typeof encodeCompactDictionary>[0]
  }
  function sort(node: CompactNode) {
    node[2].sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    for (const child of node[2]) sort(child)
  }
  for (const node of Object.values(props)) sort(node)
  files.set(DICTIONARY_FILE, encodeCompactDictionary(props, buildId))
}

/** A search record as the site indexes it: the page's `tags` frontmatter, when it declares any, narrows results. */
export type SiteSearchRecord = SearchRecord & {
  tags?: readonly string[]
  products?: readonly string[]
  productSections?: readonly string[]
}

/**
 * What the search box can narrow results by, stored in the static index's manifest: the site's top-level sections in
 * navigation order (when there are two or more), labels for those whose navigation label is not the default one for
 * their scope, and every tag pages declare. Absent when there is nothing to narrow by.
 */
export interface SearchFilterOptions {
  sections?: string[]
  labels?: Record<string, string>
  tags?: string[]
}

function searchFilters(
  records: readonly SiteSearchRecord[],
  labels: Readonly<Record<string, string>> = {},
): SearchFilterOptions | undefined {
  const sections = [
    ...new Set(
      records.flatMap((record) =>
        record.document ? [record.document.slice("document:".length).split("/")[0]!] : [],
      ),
    ),
  ]
  const tags = [...new Set(records.flatMap((record) => record.tags ?? []))].sort()
  const named = Object.fromEntries(
    sections.flatMap((scope) =>
      labels[scope] && labels[scope] !== scopeLabel(scope) ? [[scope, labels[scope]]] : [],
    ),
  )
  const filters: SearchFilterOptions = {
    ...(sections.length > 1
      ? { sections, ...(Object.keys(named).length ? { labels: named } : {}) }
      : {}),
    ...(tags.length ? { tags } : {}),
  }
  return Object.keys(filters).length ? filters : undefined
}
