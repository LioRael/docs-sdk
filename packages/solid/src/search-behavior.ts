import { createSignal } from "solid-js"

/** The data source owns ranking and the host owns routing. Changing a query or its filters cancels the pending request. */
export function createSearchBehavior<Hit, Filters = undefined>(options: {
  search(text: string, request: { signal: AbortSignal; filters: Filters | undefined }): Promise<readonly Hit[]>
  initialQuery?: string
  filters?: Filters
  select?(hit: Hit): void
  historyLimit?: number
}) {
  const initial = options.initialQuery ?? ""
  const [text, setText] = createSignal(initial)
  const [filters, updateFilters] = createSignal<{ value?: Filters }>({ value: options.filters })
  const [results, setResults] = createSignal<readonly Hit[]>([])
  const [status, setStatus] = createSignal<"idle" | "loading" | "empty" | "ready" | "error">("idle")
  const [history, setHistory] = createSignal<readonly string[]>([])
  let pending: AbortController | undefined
  // Solid batches signal writes. Pass the new request parameters directly to the backend in the same event.
  const first = { text: initial, filters: options.filters }
  let request = first
  let disposed = false
  async function run(next: string, nextFilters: Filters | undefined) {
    if (disposed) return
    request = { text: next, filters: nextFilters }
    pending?.abort()
    setText(next)
    setResults([])
    if (!next.trim()) {
      pending = undefined
      setStatus("idle")
      return
    }
    const controller = new AbortController()
    pending = controller
    setStatus("loading")
    try {
      const hits = await options.search(next, { signal: controller.signal, filters: nextFilters })
      if (controller.signal.aborted) return
      setResults(hits)
      setStatus(hits.length ? "ready" : "empty")
    } catch {
      if (!controller.signal.aborted) setStatus("error")
    } finally {
      if (pending === controller) pending = undefined
    }
  }
  if (initial) queueMicrotask(() => {
    if (request === first && !disposed) void run(initial, first.filters)
  })
  return { text, filters: () => filters().value, results, status, history, query: (next: string) => run(next, request.filters),
    setFilters(next: Filters) { updateFilters({ value: next }); return run(request.text, next) },
    select(hit: Hit) {
      if (disposed || pending || !request.text.trim() || !results().includes(hit)) return
      const limit = options.historyLimit ?? 0
      const selectedQuery = request.text
      if (limit > 0) setHistory(values => [selectedQuery, ...values.filter(value => value !== selectedQuery)].slice(0, limit))
      options.select?.(hit)
    },
    destroy() { disposed = true; pending?.abort(); pending = undefined },
  }
}
