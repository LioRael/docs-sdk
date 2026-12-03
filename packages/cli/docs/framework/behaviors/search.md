# Search behaviors

## createSearchStore

Import from `@docs-sdk-dev/web/search-behavior`. Supply an async `search(query, { signal, filters })` function. The snapshot includes `text`, `filters`, `results`, `status` and `history`. Retain one instance per independent interface and subscribe to its action results. Use the Solid `createSearchBehavior` or the React `useSearchBehavior` when you need an adapter.

Query the live publication and inspect the status sequence, result count, selected route and search history.

| Action                | Effect                                                                           |
| --------------------- | -------------------------------------------------------------------------------- |
| `start()`             | Runs a nonempty initial query from the idle snapshot                             |
| `query(text)`         | Aborts the previous request and searches again, or clears to idle for blank text |
| `setFilters(filters)` | Repeats the current query with different filters                                 |
| `retry()`             | Repeats the current text and filters                                             |
| `select(hit)`         | Invokes the selection callback and records the query if history is enabled       |
| `clearHistory()`      | Removes the stored recent queries for this instance                              |
| `cancel()`            | Aborts a pending request and returns to idle                                     |
| `destroy()`           | Aborts the in-flight request and ends the store lifetime                         |

```ts
import { createSearchStore } from "@docs-sdk-dev/web/search-behavior"
import type { DocsRuntime } from "@docs-sdk-dev/solid"

export function sectionSearch(runtime: DocsRuntime, open: (route: string) => void) {
  return createSearchStore({
    search: (text, { signal }) => runtime.search(text, { limit: 8, signal }),
    select: hit => open(hit.route),
    historyLimit: 5,
  })
}
```

`serverSnapshot()` is the initial state and `snapshot()` is the live state. A fresh query enters `loading`, then `ready` or `empty`. A transport rejection produces `error`; an aborted request stays out of the next snapshot. The backend should honor the supplied signal to avoid completing unnecessary I/O. Keep authorization and allowed search sources at the backend boundary.

## sectionSearchResults

Pass Reader hit records containing a route, title, and optional section headings and snippet. The mapper preserves the first occurrence of each route as its command value and disambiguates repeat occurrences. `label` combines title and section labels; `section` contains the heading path. Select with the hit's original route even when the command's value is synthetic.

## groupSectionSearchResults

Pass mapped results and an optional callback that labels each original hit. The helper groups consecutive hits with the same label, keeping ranking order. A host can sort the hits before grouping if it wants each label to appear once. Omit the callback for one unlabelled group.

## searchHighlightParts

Pass the result text, query and optional locale. Map the returned string fragments to text and matches to a native `mark` element. Each match carries its original start offset. Render plain text rather than assigning HTML from the search backend.

## sectionSearchMessage

Pass the store's status, current query and optional labels for loading, failure and empty states. The helper supplies empty-query and no-result text by default. Expose status messages in a labelled interface with UI SDK Command. Use [Search](../components/document/search.md) for a complete example surface and the host instructions.

## createSearchBehavior

Import from `@docs-sdk-dev/solid/search`. It exposes the store state as Solid accessors, starts an initial query in the browser, and calls `destroy()` automatically if created in a Solid owner. Retain your own cleanup when using it outside an owner.

## useSearchBehavior

Import from `@docs-sdk-dev/react/search`. It bridges `createSearchStore` through `useSyncExternalStore` and starts an initial query after commit. The hook exposes the current snapshot and actions. Keep the callback and filter policy in the client host.

## createRuntimeSearchBehavior

Import from `@docs-sdk-dev/solid/search` under `DocsProvider`. It supplies the publication's runtime search function and forwards request filters and the abort signal. Pass settings such as `historyLimit` or a hit `select` callback.

## useRuntimeSearchBehavior

Import from `@docs-sdk-dev/react/search` under the React runtime provider. It wraps the React search hook with the current publication's backend. The request's filters and signal are forwarded to that backend.
