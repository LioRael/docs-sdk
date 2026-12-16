import { createHash } from "node:crypto"
import { setTimeout as delay } from "node:timers/promises"
import { DocsError } from "@docs-sdk-dev/reader"
import type {
  PublicSearchCorpus,
  SearchAdapter,
  SearchCandidate,
} from "@docs-sdk-dev/reader/retrieval"

export interface MeilisearchOptions {
  /** Trusted server URL, with HTTPS for remote services. */
  endpoint: string | URL
  /** Server credential scoped to this project's indexes and the requested operation. */
  apiKey?: string
  namespace: string
  fetch?: typeof fetch
}

function transport({ endpoint, apiKey, namespace, fetch: fetcher = fetch }: MeilisearchOptions) {
  const base = new URL(endpoint)
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)
  if (
    (base.protocol !== "https:" && !(base.protocol === "http:" && local)) ||
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    !/^[a-zA-Z0-9_-]{1,70}$/.test(namespace)
  )
    throw new DocsError("DOCS_SEARCH_INVALID", "Invalid Meilisearch endpoint or index namespace.")
  const authority = base.origin + base.pathname.replace(/\/+$/g, "")
  const request = async (path: string, signal: AbortSignal, method = "GET", body?: unknown) => {
    try {
      return await fetcher(authority + path, {
        method,
        signal,
        redirect: "error",
        headers: {
          ...(apiKey && { authorization: `Bearer ${apiKey}` }),
          ...(body !== undefined && { "content-type": "application/json" }),
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      })
    } catch {
      signal.throwIfAborted()
      throw new DocsError("DOCS_SEARCH_UNAVAILABLE", "Could not reach Meilisearch.")
    }
  }
  return {
    request,
    index(revision: string) {
      if (!/^[a-f0-9]{64}$/.test(revision))
        throw new DocsError("DOCS_SEARCH_INVALID", "Meilisearch requires an inventory SHA-256.")
      return `${namespace}_${revision}`
    },
  }
}

function failure(operation: string, status?: number) {
  return new DocsError(
    "DOCS_SEARCH_UNAVAILABLE",
    `Meilisearch ${operation} failed${status ? ` (HTTP ${status})` : ""}.`,
  )
}

/** Query Meilisearch from a server with a search-only key. Returned messages carry candidate IDs and scores. */
export function meilisearch(options: MeilisearchOptions): SearchAdapter {
  const client = transport(options)
  return {
    id: "meilisearch",
    async query({ revision, text, offset, limit, signal }) {
      const response = await client.request(
        `/indexes/${client.index(revision)}/search`,
        signal,
        "POST",
        {
          q: text,
          offset,
          limit,
          attributesToRetrieve: ["section"],
          showRankingScore: true,
        },
      )
      if (!response.ok) throw failure("query", response.status)
      const data: unknown = await response.json()
      const hits = data && typeof data === "object" && "hits" in data && data.hits
      if (!Array.isArray(hits)) throw failure("query")
      return hits.map((hit: unknown): SearchCandidate => {
        if (
          !hit ||
          typeof hit !== "object" ||
          !("section" in hit) ||
          typeof hit.section !== "string"
        )
          throw failure("query")
        const score = "_rankingScore" in hit ? hit._rankingScore : undefined
        if (score !== undefined && (typeof score !== "number" || !Number.isFinite(score)))
          throw failure("query")
        return { section: hit.section, score }
      })
    },
  }
}

/** Manage revision-scoped indexes using a publishing key. Await publish before directing readers to the revision. */
export function createMeilisearchPublisher(options: MeilisearchOptions) {
  const client = transport(options)
  async function task(
    response: Response,
    signal: AbortSignal,
    operation: string,
    accepts?: string,
  ) {
    if (!response.ok) throw failure(operation, response.status)
    const payload = (await response.json()) as { taskUid?: unknown }
    const uid = payload?.taskUid
    if (typeof uid !== "number" || !Number.isSafeInteger(uid) || uid < 0) throw failure(operation)
    for (;;) {
      const current = await client.request(`/tasks/${uid}`, signal)
      if (!current.ok) throw failure(operation, current.status)
      const { status, error } = (await current.json()) as {
        status?: unknown
        error?: { code?: unknown }
      }
      if (status === "succeeded" || (status === "failed" && accepts && error?.code === accepts))
        return
      if (status !== "enqueued" && status !== "processing") throw failure(operation)
      await delay(75, undefined, { signal })
    }
  }

  return {
    async publish(corpus: PublicSearchCorpus, signal = AbortSignal.timeout(120_000)) {
      if (corpus.audience !== "public")
        throw new DocsError("DOCS_SEARCH_INVALID", "Only a public search corpus can be published.")
      const uid = client.index(corpus.revision)
      const path = `/indexes/${uid}`
      await task(
        await client.request("/indexes", signal, "POST", { uid, primaryKey: "id" }),
        signal,
        "index creation",
        "index_already_exists",
      )
      await task(
        await client.request(path + "/settings", signal, "PATCH", {
          searchableAttributes: ["title", "heading", "snippet", "terms"],
          displayedAttributes: ["section"],
        }),
        signal,
        "index settings",
      )
      for (let offset = 0; offset < corpus.index.entries.length; offset += 500) {
        const records = corpus.index.entries.slice(offset, offset + 500).map((entry) => ({
          id: createHash("sha256").update(entry.section).digest("hex"),
          section: entry.section,
          title: entry.title,
          heading: entry.heading,
          snippet: entry.snippet,
          terms: Object.keys(entry.terms).join(" "),
        }))
        await task(
          await client.request(path + "/documents", signal, "POST", records),
          signal,
          "indexing",
        )
      }
      return { revision: corpus.revision, index: uid, entries: corpus.index.entries.length }
    },
    async retire(revision: string, signal = AbortSignal.timeout(120_000)) {
      const response = await client.request(`/indexes/${client.index(revision)}`, signal, "DELETE")
      if (response.status === 404) return
      await task(response, signal, "index deletion", "index_not_found")
    },
  }
}
