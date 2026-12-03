import { createSignal } from "solid-js"
import { isServer } from "@solidjs/web"
import { createSearchStore, type SearchBehaviorOptions } from "@docs-sdk-dev/web/search-behavior"

export function createSearchBehavior<Hit, Filters = undefined>(
  options: SearchBehaviorOptions<Hit, Filters>,
) {
  const store = createSearchStore(options)
  const [state, setState] = createSignal(store.snapshot())
  store.subscribe(() => setState(store.snapshot()))
  if (!isServer && options.initialQuery)
    queueMicrotask(() => {
      void store.start()
    })
  return {
    text: () => state().text,
    filters: () => state().filters,
    results: () => state().results,
    status: () => state().status,
    history: () => state().history,
    query: store.query,
    setFilters: store.setFilters,
    select: store.select,
    destroy: store.destroy,
  }
}
