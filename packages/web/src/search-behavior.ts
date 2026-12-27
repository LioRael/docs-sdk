import type {
  DocumentationClientEvents,
  DocumentationEventSubject,
} from "@docs-sdk-dev/core/events"
import { matchedRanges, type SearchResult } from "@docs-sdk-dev/reader/search"

export type SectionSearchHit = Pick<
  SearchResult,
  "route" | "title" | "heading" | "subheading" | "snippet"
> & { category?: string }

export interface SectionSearchResult {
  readonly hit: SectionSearchHit
  readonly value: string
  readonly label: string
  readonly section: string
}

export interface SectionSearchOptions {
  search(text: string, signal: AbortSignal): Promise<readonly SectionSearchHit[]>
  events?: SearchBehaviorOptions<SectionSearchHit, never>["events"]
  navigate(route: string): void
  label?: string
  placeholder?: string
  initialQuery?: string
  /** Allow the source to suggest results before the first keystroke. */
  searchOnEmpty?: boolean
  inputId?: string
  inputRef?(input: HTMLInputElement): void
  empty?(query: string): string
  loading?: string
  failure?: string
  listClass?: string
  emptyClass?: string
  groupLabel?(hit: SectionSearchHit): string | undefined
}

export interface SectionSearchSlots<Node, Query> {
  renderInput?(input: Node, query: Query, clear: () => void): Node
  renderResult?(hit: SectionSearchHit, result: SectionSearchResult, query: Query): Node
  renderFooter?(query: Query, refresh: () => void): Node
}

export function sectionSearchResults(hits: readonly SectionSearchHit[]) {
  const values = new Set(hits.map((hit) => hit.route))
  const routeCounts = new Map<string, number>()
  return hits.map((hit) => {
    let occurrence = routeCounts.get(hit.route) ?? 0
    // The Agent Bridge exposes the primary result value as a route.
    let value = hit.route
    while (occurrence > 0 && values.has(value)) value = JSON.stringify([hit.route, occurrence++])
    routeCounts.set(hit.route, occurrence || 1)
    values.add(value)
    const section = [hit.heading, hit.subheading].filter(Boolean).join(" › ")
    return {
      hit,
      value,
      label: [hit.title, section].filter(Boolean).join(" › "),
      section,
    }
  })
}

export function groupSectionSearchResults(
  results: readonly SectionSearchResult[],
  label?: SectionSearchOptions["groupLabel"],
) {
  const groups: { label?: string; results: SectionSearchResult[] }[] = []
  for (const result of results) {
    const name = label?.(result.hit)
    const previous = groups.at(-1)
    if (previous && previous.label === name) previous.results.push(result)
    else groups.push({ label: name, results: [result] })
  }
  return groups
}

export function searchHighlightParts(text: string, query: string, locale?: string) {
  const parts: (string | { start: number; mark: string })[] = []
  let position = 0
  for (const [start, end] of matchedRanges(text, query, locale)) {
    if (start > position) parts.push(text.slice(position, start))
    parts.push({ start, mark: text.slice(start, end) })
    position = end
  }
  if (position < text.length) parts.push(text.slice(position))
  return parts
}

export const sectionSearchLabel = "Search documentation"

export function sectionSearchMessage(
  status: SearchSnapshot<unknown, unknown>["status"],
  query: string,
  messages: Pick<SectionSearchOptions, "loading" | "failure" | "empty">,
) {
  if (status === "error") return messages.failure ?? "Search failed"
  if (status === "loading" && messages.loading !== undefined) return messages.loading
  if (status === "ready") return ""
  return (
    messages.empty?.(query) ??
    (status === "loading" ? "Searching…" : query.trim() ? "No results" : "Enter a search term")
  )
}

export interface SearchBehaviorOptions<Hit, Filters> {
  search(
    text: string,
    request: { signal: AbortSignal; filters: Filters | undefined },
  ): Promise<readonly Hit[]>
  initialQuery?: string
  /** Allow the source to suggest results before the first keystroke. */
  searchOnEmpty?: boolean
  filters?: Filters
  select?(hit: Hit): void
  events?: Omit<DocumentationClientEvents, "subject"> & {
    subject?(hit: Hit): DocumentationEventSubject | undefined
  }
  historyLimit?: number
  initialHistory?: readonly string[]
}

export interface SearchSnapshot<Hit, Filters> {
  readonly text: string
  readonly filters: Filters | undefined
  readonly results: readonly Hit[]
  readonly status: "idle" | "loading" | "empty" | "ready" | "error"
  readonly history: readonly string[]
}

export function createSearchStore<Hit, Filters = undefined>(
  options: SearchBehaviorOptions<Hit, Filters>,
) {
  const historyLimit = options.historyLimit ?? 0
  const initial: SearchSnapshot<Hit, Filters> = {
    text: options.initialQuery ?? "",
    filters: options.filters,
    results: [],
    status: "idle",
    history: [...new Set(options.initialHistory)]
      .filter((value) => value.trim())
      .slice(0, Math.max(0, historyLimit)),
  }
  let state = initial
  let pending: AbortController | undefined
  let resultsFromPublicScope = false
  let disposed = false
  const listeners = new Set<() => void>()
  function update(next: Partial<SearchSnapshot<Hit, Filters>>) {
    state = { ...state, ...next }
    for (const listener of listeners) listener()
  }

  async function run(text: string, filters: Filters | undefined) {
    if (disposed) return
    pending?.abort()
    resultsFromPublicScope = false
    if (!text.trim() && !options.searchOnEmpty) {
      pending = undefined
      update({ text, filters, results: [], status: "idle" })
      return
    }
    const controller = new AbortController()
    pending = controller
    update({ text, filters, results: [], status: "loading" })
    const events = options.events
    const delivery = events && {
      visibility: events.visibility,
      signal: events.signal
        ? AbortSignal.any([events.signal, controller.signal])
        : controller.signal,
    }
    if (events && delivery) void events.channel.emit("search.query", {}, delivery)
    try {
      const hits = await options.search(text, { signal: controller.signal, filters })
      if (!controller.signal.aborted) {
        pending = undefined
        resultsFromPublicScope = events?.visibility === "public"
        update({ results: hits, status: hits.length ? "ready" : "empty" })
        if (!hits.length && events && delivery)
          void events.channel.emit("search.miss", {}, delivery)
      }
    } catch {
      if (!controller.signal.aborted) {
        pending = undefined
        update({ status: "error" })
      }
    }
  }

  return {
    snapshot: () => state,
    serverSnapshot: () => initial,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    start() {
      if (state.status === "idle" && (state.text.trim() || options.searchOnEmpty))
        return run(state.text, state.filters)
    },
    query: (text: string) => run(text, state.filters),
    retry: () => run(state.text, state.filters),
    setFilters: (filters: Filters) => run(state.text, filters),
    clearHistory() {
      if (!disposed && state.history.length) update({ history: [] })
    },
    select(hit: Hit) {
      if (disposed || pending || !state.results.includes(hit)) return
      if (historyLimit > 0 && state.text.trim())
        update({
          history: [state.text, ...state.history.filter((value) => value !== state.text)].slice(
            0,
            historyLimit,
          ),
        })
      const events = options.events
      if (resultsFromPublicScope && events?.visibility === "public") {
        const subject = events.subject?.(hit)
        void events.channel.emit("search.result-clicked", subject ? { subject } : {}, events)
      }
      options.select?.(hit)
    },
    cancel() {
      if (!pending) return
      pending.abort()
      pending = undefined
      update({ status: "idle" })
    },
    destroy() {
      disposed = true
      pending?.abort()
      pending = undefined
      listeners.clear()
    },
  }
}

export type SearchDialogOptions = {
  locale?: string
  product?: string
}

export type SearchDialogSearch = (
  text: string,
  signal: AbortSignal,
  options?: SearchDialogOptions,
) => Promise<readonly SectionSearchHit[]>

export type SearchDialogSource =
  | { endpoint: string; search?: SearchDialogSearch }
  | { endpoint?: string; search: SearchDialogSearch }

/** Run the dialog query against a host callback or its JSON search endpoint. */
export async function searchDialogResults(
  source: SearchDialogSource,
  text: string,
  signal: AbortSignal,
  { locale, product }: SearchDialogOptions = {},
) {
  if (source.search) return source.search(text, signal, { locale, product })
  const url = new URL(source.endpoint!, location.href)
  url.searchParams.set("q", text)
  if (locale) url.searchParams.set("locale", locale)
  if (product) url.searchParams.set("product", product)
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error("Search request failed.")
  return response.json() as Promise<readonly SectionSearchHit[]>
}
