import { openPinnedReader, type PublicationHost } from "./document-reader.js"
import { DocsError } from "./model.js"
import { readPublishedSearchIndex, searchEntryFilter, searchEntryResult } from "./search-view.js"
import {
  closestSubheading,
  createSearch,
  type SearchEntry,
  type SearchIndex,
  type SearchQueryOptions,
  type SearchResult,
} from "./search.js"

/** Adapters rank candidates for a public revision. Each page uses the same stable ordering. */
export interface SearchAdapter {
  id: string
  query(input: SearchAdapterQuery): readonly SearchCandidate[] | Promise<readonly SearchCandidate[]>
}

export interface SearchAdapterQuery {
  /** The inventory pin used to publish the provider index, or the supplied host revision. */
  revision: string
  text: string
  /** Offset and limit count engine candidates, before host filtering. */
  offset: number
  limit: number
  signal: AbortSignal
}

export interface SearchCandidate {
  section: string
  score?: number
}

export interface SearchDefinition {
  adapter: SearchAdapter
  timeoutMs?: number
  fallback?: "native" | "error"
  /** Maximum provider candidates considered per query, including filtered candidates. */
  scanLimit?: number
}

export function defineSearch(definition: SearchDefinition): Readonly<SearchDefinition> {
  const { adapter } = definition
  if (
    !/^[a-z][a-z0-9.-]*$/.test(adapter?.id ?? "") ||
    adapter.id === "native" ||
    typeof adapter.query !== "function"
  )
    throw new DocsError(
      "DOCS_SEARCH_INVALID",
      "Expected a named custom search adapter with a query method.",
    )
  integer(definition.timeoutMs ?? 1500, 1, 120_000)
  integer(definition.scanLimit ?? 1000, 1, 100_000)
  return Object.freeze({ ...definition })
}

export interface RetrievalCitation {
  /** Build revision of the authorized document view. */
  revision: string
  inventoryRevision?: string
  document: string
  section: string
  route: string
  context: Readonly<SearchResult["context"]>
  sources: readonly string[]
}

export interface RetrievalHit {
  rank: number
  result: SearchResult
  citation: RetrievalCitation
}

/** Attach the publication identity and evidence to a result from an authorized native index. */
export function retrievalHit(
  result: SearchResult,
  revision: string,
  rank: number,
  inventoryRevision?: string,
): RetrievalHit {
  const context = { ...result.context }
  const sources = [...result.sources]
  return {
    result: { ...result, context, sources },
    rank,
    citation: {
      revision,
      ...(inventoryRevision && { inventoryRevision }),
      document: result.document,
      section: result.section,
      route: result.route,
      context,
      sources,
    },
  }
}

export interface RetrievalResponse {
  schemaVersion: 1
  /** Build revision of the authorized document view. */
  revision: string
  inventoryRevision?: string
  engine: string
  hits: RetrievalHit[]
  /** Provider pagination exhausted the configured candidate budget before filling the page. */
  scanLimitReached?: true
  fallback?: "adapter-unavailable"
}

export interface RetrievalQueryOptions extends SearchQueryOptions {
  signal?: AbortSignal
}

export interface RetrievalCorpus {
  revision: string
  index: SearchIndex
}

export interface PublicSearchCorpus extends RetrievalCorpus {
  audience: "public"
}

/** Prepare a provider's corpus from a verified public publication's own search projection. */
export async function openPublicSearchCorpus(
  revision: string,
  host: PublicationHost,
): Promise<PublicSearchCorpus> {
  const publication = await openPinnedReader(revision, host)
  return { revision, audience: "public", index: await readPublishedSearchIndex(publication) }
}

export type RetrievalInput = RetrievalCorpus & {
  /** Additional artifact pin. When supplied, provider indexing uses this pin. */
  inventoryRevision?: string
} & (
    { audience: "public"; search?: SearchDefinition } | { audience?: "authorized"; search?: never }
  )

function integer(value: number, min: number, max: number) {
  if (!Number.isSafeInteger(value) || value < min || value > max)
    throw new DocsError(
      "DOCS_SEARCH_INVALID",
      `Expected a search integer between ${min} and ${max}.`,
    )
  return value
}

function abortable<T>(run: () => Promise<T> | T, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(signal.reason)
    signal.addEventListener("abort", abort, { once: true })
    const work = Promise.resolve().then(() => {
      signal.throwIfAborted()
      return run()
    })
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort))
  })
}

/** Rank only documents in the host's already-authorized index. Provider content is never used as evidence. */
export function createRetrieval(input: RetrievalInput) {
  const { index, revision, inventoryRevision } = input
  const localeKey = index.localeDimension ?? "locale"
  const external = input.audience === "public" && input.search && defineSearch(input.search)
  let native: ReturnType<typeof createSearch> | undefined
  let sections: Map<string, SearchEntry> | undefined

  function response(
    engine: string,
    results: SearchResult[],
    offset: number,
    details: Pick<RetrievalResponse, "fallback" | "scanLimitReached"> = {},
  ): RetrievalResponse {
    return {
      schemaVersion: 1,
      revision,
      ...(inventoryRevision && { inventoryRevision }),
      engine,
      hits: results.map((result, position) =>
        retrievalHit(result, revision, offset + position + 1, inventoryRevision),
      ),
      ...details,
    }
  }

  return {
    async query(text: string, options: RetrievalQueryOptions = {}): Promise<RetrievalResponse> {
      options.signal?.throwIfAborted()
      const offset = integer(options.offset ?? 0, 0, 100_000)
      const limit = integer(options.limit ?? 5, 0, 1000)
      if (!index.entries.length || !text.trim() || !limit)
        return response(external ? external.adapter.id : "native", [], offset)
      if (external) {
        const { adapter, timeoutMs = 1500, fallback = "native", scanLimit = 1000 } = external
        const timeout = AbortSignal.timeout(timeoutMs)
        const signal = options.signal ? AbortSignal.any([timeout, options.signal]) : timeout
        sections ??= new Map(index.entries.map((entry) => [entry.section, entry]))
        const accepts = searchEntryFilter(options)
        const results: SearchResult[] = []
        const seen = new Set<string>()
        let matched = 0
        let exhausted = false
        let candidateOffset = 0
        try {
          while (candidateOffset < scanLimit && results.length < limit) {
            const batchLimit = Math.min(50, scanLimit - candidateOffset)
            const candidates = await abortable(
              () =>
                adapter.query({
                  revision: inventoryRevision ?? revision,
                  text,
                  offset: candidateOffset,
                  limit: batchLimit,
                  signal,
                }),
              signal,
            )
            if (!Array.isArray(candidates) || candidates.length > batchLimit)
              throw new DocsError("DOCS_SEARCH_INVALID", "Search adapter returned an invalid page.")
            for (const candidate of candidates) {
              if (
                typeof candidate?.section !== "string" ||
                (candidate.score !== undefined && !Number.isFinite(candidate.score))
              )
                throw new DocsError(
                  "DOCS_SEARCH_INVALID",
                  "Search adapter returned an invalid candidate.",
                )
              if (seen.has(candidate.section)) continue
              seen.add(candidate.section)
              const entry = sections.get(candidate.section)
              if (!entry || !accepts(entry)) continue
              if (matched < offset) {
                matched++
                continue
              }
              results.push(
                searchEntryResult(
                  entry,
                  candidate.score ?? 0,
                  closestSubheading(entry.subheadings, text, entry.context[localeKey]),
                ),
              )
              if (results.length === limit) break
            }
            candidateOffset += candidates.length
            if (candidates.length < batchLimit) {
              exhausted = true
              break
            }
          }
          return response(
            adapter.id,
            results,
            offset,
            !exhausted && candidateOffset >= scanLimit && results.length < limit
              ? { scanLimitReached: true }
              : {},
          )
        } catch {
          options.signal?.throwIfAborted()
          if (fallback === "error")
            throw new DocsError("DOCS_SEARCH_UNAVAILABLE", "The search adapter is unavailable.")
          native ??= createSearch(index)
          return response("native", native.query(text, options).results, offset, {
            fallback: "adapter-unavailable",
          })
        }
      }
      native ??= createSearch(index)
      return response("native", native.query(text, options).results, offset)
    },
  }
}
