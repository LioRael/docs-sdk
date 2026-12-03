# Application parts

Compose application parts when routing and page layout belong to your app. Keep the same published navigation and authorization contracts as the default host.

| Family                                                                       | Parts and binding                                                                                                                                                                                                                                                                       |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Document Navigation](../components/navigation/document-navigation.md) | `Navigation.Root`, `Tree`, `Node`, `Group`, `Trigger`, `Icon`, `Label`, `Item`, `Children`, `Indicator`, `Breadcrumb`, `Pagination`.                                                                                                                                                    |
| [Navigation Tree](../components/navigation/navigation-tree.md)         | The UI SDK tree consumes a placement-based model. React exports `NavigationTreeParts` for a custom item and group layout.                                                                                                                                                               |
| [Outline](../components/navigation/outline.md)                         | `Root`, `List`, `Item`, `Label` and `Indicator`; bind active position within the document surface.                                                                                                                                                                                      |
| [Search](../components/document/search.md)                             | `Root` and command `Input`, `Results`, `Item`, `Group`, `GroupLabel`, `Empty`, `Status`. Dialog parts include `Dialog`, `DialogContent`, `DialogTitle`, `DialogClose`, `DialogBackdrop`, `Trigger` and `Shortcut`. Add `Filters`, `Loading`, `Error`, `History` and `Footer` as needed. |
| [Reading](../components/reading/reading-progress.md)                   | `Reading.Progress`, `Mode` and `Preference` adapt scroll measurement or a declared context preference.                                                                                                                                                                                  |
| [Feedback](../components/reading/feedback.md)                          | `Feedback.Root`, `Trigger`, `Status` share the host-authorized feedback behavior.                                                                                                                                                                                                       |
| [Dimension Picker](../components/navigation/dimension-picker.md)       | `Dimension.Select`, its Select parts, and picker bindings adapt edition choices or permitted context keys.                                                                                                                                                                              |

## Bind an independent search surface

A native `Search.Root` uses UI SDK Command. Bind its `behavior` when an external store owns search and query results. Preserve focus grouping, accessible labels and per-item identity. Use the result formatters from `@docs-sdk-dev/web/search-behavior` when multiple hits share a route.

```tsx react
"use client"

import { Search } from "@docs-sdk-dev/react/search"

export function Topics(props: { open(path: string): void }) {
  return <Search.Root>
    <Search.Input aria-label="Find a topic" />
    <Search.Results>
      <Search.Item value="/framework/hosts/" onSelect={() => props.open("/framework/hosts/")}>
        Choose a Web host
      </Search.Item>
    </Search.Results>
    <Search.Empty>No matching topics</Search.Empty>
  </Search.Root>
}
```

For a modal shell, compose the dialog parts around Command, include a title and close action, and verify focus returns to the trigger. In Next.js, the route can render the rest of the layout on the server and nest the search interface inside the client boundary.

Search loads the published index and finds sections matching the reader's query.
