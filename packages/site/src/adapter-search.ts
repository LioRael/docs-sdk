import {
  buildIdFor,
  buildStaticIndex,
  decodeFragment,
  DICTIONARY_FILE,
  encodeCompactDictionary,
  encodeFragment,
  fragmentFile,
  MANIFEST_FILE,
  shardFile,
  type CompactNode,
  type StaticManifest,
} from "@zbsearch/static"
import { segmentSearchText } from "@docs-sdk-dev/reader/search"
import { searchFields } from "@docs-sdk-dev/web/search-contract"
import { record } from "@docs-sdk-dev/reader/content-schema"
import { type SearchRecord } from "@docs-sdk-dev/core"
import { scopeLabel } from "@docs-sdk-dev/reader"

// Advance when the emitted sidecar bytes change for the same input records.
export const searchWriterRevision = "stored-fields-v2"

/**
 * The site's search index for a set of search records, as Lenso Docs builds it: ZBSearch's static shards, so the search
 * box fetches only the dictionary and the shards a query needs instead of the whole index. Records keep only what a
 * result shows; agents read the full index (search.json) instead.
 */
export async function searchFiles(
  records: readonly SiteSearchRecord[],
  options: { labels?: Readonly<Record<string, string>>; localeDimension?: string } = {},
) {
  const { manifest, files } = await buildStaticIndex({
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
  return compactSearchFiles(manifest, files, searchFilters(records, options.labels))
}

const storedFields = new Set([
  "id",
  "document",
  "title",
  "heading",
  "route",
  "snippet",
  "context",
  "projection",
  "subheadings",
  "tags",
  "products",
  "productSections",
])

/** Keep postings intact while publishing only the fields needed after ranking. */
async function compactSearchFiles(
  source: StaticManifest,
  files: ReadonlyMap<string, Uint8Array>,
  docsFilters?: SearchFilterOptions,
) {
  const read = (path: string) => {
    const bytes = files.get(path)
    if (!bytes) throw new Error("The search compiler did not emit " + path)
    return bytes
  }
  const encoder = new TextEncoder()
  const encode = (value: unknown) => encoder.encode(JSON.stringify(value))
  const { props } = JSON.parse(new TextDecoder().decode(read(DICTIONARY_FILE))) as {
    props: Record<string, CompactNode>
  }
  function sort(node: CompactNode) {
    node[2].sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    for (const child of node[2]) sort(child)
  }
  for (const node of Object.values(props)) sort(node)
  const postings = source.shards.map(({ file }) => read(file))
  const fragments = Array.from({ length: source.fragments.count }, (_, index) => {
    const docs = decodeFragment(read(fragmentFile(index, source.buildId)))
    for (const [id, doc] of Object.entries(docs)) {
      if (!record(doc)) throw new Error("The search compiler emitted an invalid stored record.")
      docs[Number(id)] = Object.fromEntries(
        Object.entries(doc).filter(([name]) => storedFields.has(name)),
      )
    }
    return encodeFragment(docs)
  })
  const { buildId: _oldId, dictionary: _dictionary, shards, ...options } = source
  const metadata = docsFilters ? { ...options, docsFilters } : options
  const shardMetadata = shards.map(({ file: _file, ...shard }) => shard)
  // Derive the new ID before filling the filenames that refer to it.
  const buildId = await buildIdFor([
    encode({ revision: searchWriterRevision, metadata, shards: shardMetadata }),
    encodeCompactDictionary(props, ""),
    ...postings,
    ...fragments,
  ])
  const dictionary = encodeCompactDictionary(props, buildId)
  const manifest = {
    ...metadata,
    buildId,
    dictionary: { file: DICTIONARY_FILE, bytes: dictionary.length },
    shards: shardMetadata.map((shard, index) => ({ ...shard, file: shardFile(index, buildId) })),
  }
  return new Map([
    [MANIFEST_FILE, encode(manifest)],
    [DICTIONARY_FILE, dictionary],
    ...postings.map((bytes, index) => [shardFile(index, buildId), bytes] as const),
    ...fragments.map((bytes, index) => [fragmentFile(index, buildId), bytes] as const),
  ])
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
