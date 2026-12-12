import { matchesCondition } from "./condition.js"
import type { Manifest } from "./document-reader.js"
import { DocsError } from "./model.js"
import type { SearchEntry, SearchIndex, SearchQueryOptions, SearchResult } from "./search.js"

export function searchEntryFilter(options: SearchQueryOptions) {
  const filters = options.context && Object.entries(options.context)
  return (entry: SearchEntry) =>
    (options.acceptDocument
      ? options.acceptDocument(entry.document)
      : entry.when === undefined ||
        matchesCondition(entry.when, { ...entry.context, ...options.context })) &&
    (!filters ||
      filters.every(([key, value]) => !(key in entry.context) || entry.context[key] === value))
}

export function searchEntryResult(
  entry: SearchEntry,
  score: number,
  best?: { anchor: string; text: string },
): SearchResult {
  const { terms: _terms, length: _length, subheadings: _subheadings, ...rest } = entry
  return {
    ...rest,
    ...(best
      ? { route: `${entry.route.split("#")[0]}#${best.anchor}`, subheading: best.text }
      : {}),
    score,
  }
}

function matchesManifest(value: unknown, entries: number): value is SearchIndex {
  return (
    typeof value === "object" &&
    value !== null &&
    "schemaVersion" in value &&
    value.schemaVersion === 1 &&
    "entries" in value &&
    Array.isArray(value.entries) &&
    value.entries.length === entries
  )
}

export async function readPublishedSearchIndex(publication: {
  manifest: Manifest
  readText(path: string): Promise<string>
}): Promise<SearchIndex> {
  const pointer = publication.manifest.search
  if (!pointer) return { schemaVersion: 1, entries: [] }
  const value: unknown = JSON.parse(await publication.readText(pointer.path))
  if (!matchesManifest(value, pointer.entries))
    throw new DocsError(
      "DOCS_SEARCH_INVALID",
      "Published search index does not match its manifest.",
    )
  return value
}
