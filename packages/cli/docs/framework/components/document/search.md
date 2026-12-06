# Search

## Interactive preview

Search loads the published index and finds sections matching the reader's query.

## Usage and source code

```tsx
import { SectionSearch } from "@docs-sdk-dev/solid/search-ui"
import type { DocsRuntime } from "@docs-sdk-dev/solid"

export function GuideSearch(props: { runtime: DocsRuntime; navigate(route: string): void }) {
  return (
    <SectionSearch
      label="Search documentation"
      search={(query, signal) => props.runtime.search(query, { signal, limit: 6 })}
      navigate={props.navigate}
    />
  )
}
```

The preview searches this site's published section index. Enter a query and use Arrow Down and Enter to open a result.

## Anatomy

`SectionSearch` renders an inline command interface with result slots. `Search` exposes Command and Dialog parts for a custom shell. Solid and React expose a composed `SearchDialog` with a keyboard shortcut, focus management and section results. Import it from the framework’s `/search-dialog` entry. Pass an `endpoint` that returns a JSON array of section hits, or a `search` callback such as `(query, signal) => runtime.search(query, { signal })`. Pass `navigate` to use the application’s router.

## State, styling and accessibility

Name the input or dialog, keep status and results distinct, and pass the request's abort signal to the search backend. Present loading, empty, and failed states accurately. Show a section path when article titles alone are ambiguous.

## Rendering and projection

Pass each result’s route, including the section fragment, to the host router. Use ordinary links in a results page or other independently rendered result list so readers can copy destinations and open them in new tabs.

## API reference

[`@docs-sdk-dev/solid/search-ui`](../../../reference/api/solid-search-ui.md) · [Solid SearchDialog](../../../reference/api/solid-search-dialog.md)

[Search behavior](../../behaviors/search.md).
