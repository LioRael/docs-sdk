# Search

## Interactive preview

Search loads the published index and finds sections matching the reader's query.

## Usage and source code

| Host     | Import                               |
| -------- | ------------------------------------ |
| Solid 2  | `@docs-sdk-dev/solid/search`         |
| React 19 | `@docs-sdk-dev/react/content/client` |

```tsx
import { SectionSearch } from "@docs-sdk-dev/solid/search-ui"
import type { DocsRuntime } from "@docs-sdk-dev/solid"

export function GuideSearch(props: { runtime: DocsRuntime; navigate(route: string): void }) {
  return <SectionSearch
    label="Search documentation"
    search={(query, signal) => props.runtime.search(query, { signal, limit: 6 })}
    navigate={props.navigate}
  />
}
```

The preview searches this site's published section index. Enter a query and use Arrow Down and Enter to open a result.

## Anatomy

`SectionSearch` renders an inline command interface with result slots. `Search` exposes Command and Dialog parts for a custom shell. React also exposes a composed `SearchDialog`.

## State, styling and accessibility

Name the input or dialog, keep status and results distinct, and pass the request's abort signal to the search backend. Present loading, empty, and failed states accurately. Show a section path when article titles alone are ambiguous.

## Rendering and projection

Compose these React parts in a Client Component with `'use client'` when using Next.js. Keep server-owned data serializable at the boundary and create handlers and controllers in the client module. In a custom shell keep a browser link for the destination; search result navigation follows the resolved route with its section fragment.

## API reference

[React search declarations](../../../reference/api/react-search.md). [Search behavior](../../behaviors/search.md).
