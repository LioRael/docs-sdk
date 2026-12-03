# File Tree

## Interactive preview

Expand the content branch or reveal guide.mdx. Activating the file displays its name.

## Usage and source code

| Host     | Import                                    |
| -------- | ----------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content/interactive` |
| React 19 | `@docs-sdk-dev/react/content/client`      |

```tsx
import { FileTree, createFileTreeBehavior } from "@docs-sdk-dev/solid/content/interactive"

export function Files() {
  const tree = createFileTreeBehavior()
  return <FileTree.Root
    aria-label="Example source files"
    items={[{ value: "content", label: "content", children: [{ value: "guide", label: "guide.mdx" }] }]}
    controller={tree}
  />
}
```

## Anatomy

`Root` accepts nested data via `items`. For a custom structure, compose `Node`, `Label`, `Indicator` and `Children` for each branch. `createFileTreeBehavior` creates its UI SDK tree controller.

## State, styling and accessibility

Right expands a branch and Left closes it or returns to its parent. Up and Down move among visible nodes. Selection and `onAction` are separate. Give the controller a full data hierarchy when `reveal(value)` must find a collapsed descendant. Style the row through `Label` to avoid painting its children.

## Rendering and projection

Compose these React parts in a Client Component with `'use client'` when using Next.js. Keep server-owned data serializable at the boundary and create handlers and controllers in the client module. When interactivity is unavailable, prefer the authored file-tree projection or native [File List](../content/file-list.md).

## API reference

[React interactive content declarations](../../../reference/api/react-content-client.md)
