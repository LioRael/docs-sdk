# Document Navigation

## Interactive preview

Code Block is the current page, and Tabs is the next page.

## Usage and source code

```tsx
import { Breadcrumb, Pagination, createNavigationBehavior } from "@docs-sdk-dev/solid/navigation"
import type { PublishedNavigation } from "@docs-sdk-dev/reader"

export function ArticleRoutes(props: { view: PublishedNavigation; documentKey: string }) {
  const state = () => createNavigationBehavior(props.view, props.documentKey)
  return (
    <>
      <Breadcrumb label="Breadcrumb" state={state()} />
      <Pagination label="Adjacent pages" state={state()} />
    </>
  )
}
```

## Anatomy

`Navigation` includes structural parts, the disclosure `Tree`, `Breadcrumb` and `Pagination`. Each composed convenience component takes the resolved state or its adapter's public model. Both expose separate layout parts.

## State, styling and accessibility

Give each navigation landmark its own purpose and label. The trail marks the current page and the links identify their previous or next relationship. Canonical document identities remain stable when an alternate view groups the same documents differently.

If one document appears more than once in the view, pass the placement ID retained by the router to `createNavigationBehavior(view, documentKey, placement)`. Without it, the behavior uses the default placement path.

## Rendering and projection

The breadcrumb and pagination render native anchors. React and Next.js can provide a routing link adapter to the server-safe navigation entry.

## API reference

[`@docs-sdk-dev/solid/navigation`](../../../reference/api/solid-navigation.md)
