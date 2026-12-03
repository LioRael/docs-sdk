# Navigation Tree

## Interactive preview

The example tree has a Framework branch and links to Code Block and Tabs.

## Usage and source code

| Host     | Import                                |
| -------- | ------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/navigation-tree` |
| React 19 | `@docs-sdk-dev/react/navigation-tree` |

```tsx
import { InteractiveNavigationTree } from "@docs-sdk-dev/solid/navigation-tree"
import type { PublishedNavigation } from "@docs-sdk-dev/reader"

export function Sidebar(props: { view: PublishedNavigation; documentKey: string }) {
  return <InteractiveNavigationTree
    view={props.view}
    documentKey={props.documentKey}
    label="Documentation"
  />
}
```

## Anatomy

`InteractiveNavigationTree` takes a resolved state, an explicit `view` and `documentKey`, or named views from `navigation`. React also exposes `NavigationTreeParts` and `useNavigationTreeModel`. Both adapters expose `Navigation.Tree` for disclosure-based navigation.

## State, styling and accessibility

The UI SDK tree handles arrow keys, typeahead, expansion and keyboard focus. The current page is resolved by stable document and placement identity. Supply `navigate(route, placement)` if soft navigation needs to preserve a repeated placement, and keep native links for modified and auxiliary clicks.

## Rendering and projection

Compose these React parts in a Client Component with `'use client'` when using Next.js. Keep server-owned data serializable at the boundary and create handlers and controllers in the client module. The disclosure tree uses native links and details, including when the interactive tree cannot mount.

## API reference

[Navigation behavior](../../behaviors/navigation.md#createnavigationbehavior).
