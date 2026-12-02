import { createSignal } from "solid-js"

/** The data source owns ranking and the host owns routing. Changing a query or its filters cancels the pending request. */
export function createSearchBehavior<Hit, Filters = undefined>(options: {
  search(text: string, request: { signal: AbortSignal; filters: Filters | undefined }): Promise<readonly Hit[]>
  filters?: Filters
  select?(hit: Hit): void
  historyLimit?: number
}) {
  const [text, setText] = createSignal("")
  const [filters, updateFilters] = createSignal<{ value?: Filters }>({ value: options.filters })
  const [results, setResults] = createSignal<readonly Hit[]>([])
  const [status, setStatus] = createSignal<"idle" | "loading" | "empty" | "ready" | "error">("idle")
  const [history, setHistory] = createSignal<readonly string[]>([])
  let pending: AbortController | undefined
  // Solid batches signal writes. Pass the new request parameters directly to the backend in the same event.
  let request = { text: "", filters: options.filters }
  async function run(next: string, nextFilters: Filters | undefined) {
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
  return { text, filters: () => filters().value, results, status, history, query: (next: string) => run(next, request.filters),
    setFilters(next: Filters) { updateFilters({ value: next }); return run(request.text, next) },
    select(hit: Hit) {
      if (!results().includes(hit)) return
      const limit = options.historyLimit ?? 0
      if (limit > 0) setHistory(values => [text(), ...values.filter(value => value !== text())].slice(0, limit))
      options.select?.(hit)
    },
    destroy() { pending?.abort(); pending = undefined },
  }
}
