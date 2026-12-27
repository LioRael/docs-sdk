import { createSignal, getOwner, onCleanup } from "solid-js"
import { isServer } from "@solidjs/web"
import { createSearchStore, type SearchBehaviorOptions } from "@docs-sdk-dev/web/search-behavior"
import type { RuntimeSearchOptions } from "@docs-sdk-dev/web/runtime"
import { useDocsSearch } from "./runtime.js"

export function createSearchBehavior<Hit, Filters = undefined>(
  options: SearchBehaviorOptions<Hit, Filters>,
) {
  const store = createSearchStore(options)
  const [state, setState] = createSignal(store.snapshot())
  store.subscribe(() => setState(store.snapshot()))
  if (!isServer && (options.initialQuery || options.searchOnEmpty))
    queueMicrotask(() => {
      void store.start()
    })
  if (getOwner()) onCleanup(store.destroy)
  return {
    text: () => state().text,
    filters: () => state().filters,
    results: () => state().results,
    status: () => state().status,
    history: () => state().history,
    query: store.query,
    retry: store.retry,
    setFilters: store.setFilters,
    clearHistory: store.clearHistory,
    select: store.select,
    destroy: store.destroy,
  }
}

type RuntimeHit = Awaited<ReturnType<ReturnType<typeof useDocsSearch>>>[number]
type RuntimeFilters = Omit<RuntimeSearchOptions, "signal">

export function createRuntimeSearchBehavior(
  options: Omit<SearchBehaviorOptions<RuntimeHit, RuntimeFilters>, "search"> = {},
) {
  const search = useDocsSearch()
  return createSearchBehavior({
    ...options,
    search: (text, { signal, filters }) => search(text, { ...filters, signal }),
  })
}
