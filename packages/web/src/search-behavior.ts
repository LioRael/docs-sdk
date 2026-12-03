export interface SearchBehaviorOptions<Hit, Filters> {
  search(
    text: string,
    request: { signal: AbortSignal; filters: Filters | undefined },
  ): Promise<readonly Hit[]>
  initialQuery?: string
  filters?: Filters
  select?(hit: Hit): void
  historyLimit?: number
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
  const initial: SearchSnapshot<Hit, Filters> = {
    text: options.initialQuery ?? "",
    filters: options.filters,
    results: [],
    status: "idle",
    history: [],
  }
  let state = initial
  let pending: AbortController | undefined
  let disposed = false
  const listeners = new Set<() => void>()
  function update(next: Partial<SearchSnapshot<Hit, Filters>>) {
    state = { ...state, ...next }
    for (const listener of listeners) listener()
  }

  async function run(text: string, filters: Filters | undefined) {
    if (disposed) return
    pending?.abort()
    if (!text.trim()) {
      pending = undefined
      update({ text, filters, results: [], status: "idle" })
      return
    }
    const controller = new AbortController()
    pending = controller
    update({ text, filters, results: [], status: "loading" })
    try {
      const hits = await options.search(text, { signal: controller.signal, filters })
      if (!controller.signal.aborted) {
        pending = undefined
        update({ results: hits, status: hits.length ? "ready" : "empty" })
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
      if (state === initial && initial.text) return run(initial.text, initial.filters)
    },
    query: (text: string) => run(text, state.filters),
    setFilters: (filters: Filters) => run(state.text, filters),
    select(hit: Hit) {
      if (disposed || pending || !state.text.trim() || !state.results.includes(hit)) return
      const limit = options.historyLimit ?? 0
      if (limit > 0)
        update({
          history: [state.text, ...state.history.filter((value) => value !== state.text)].slice(
            0,
            limit,
          ),
        })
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
