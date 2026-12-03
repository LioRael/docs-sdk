# Navigation behaviors

Navigation starts from a published view and a document identity. An outline starts from the headings or sections of that document. Keep each surface scoped so multiple help panes can use the same source article.

## createNavigationBehavior

Import from `@docs-sdk-dev/web/navigation` or `@docs-sdk-dev/solid/navigation`. Pass a `PublishedNavigation`, a document key and optionally a placement ID retained by the router. The snapshot exposes `current`, `breadcrumbs`, adjacent pages, expanded group IDs and `isActive(node)`. Derive the state again when the route or retained placement changes.

Use `visibleNavigationSiblings` to keep a large sibling list near its current page. The behavior declines to window entries when doing so could hide an external link or an alternate placement that cannot be re-entered through its own route. `createNavigationTreeModel` translates placements to UI SDK tree items. `activate` forwards primary navigation to an optional host callback and preserves modified clicks.

Code Block is the current page, and Tabs is the next page.

## createAnchorNavigationBehavior

Import from `@docs-sdk-dev/web/anchor-navigation`. Pass the document `surface`, an optional `scrollRoot` and optional `target(anchor)` or `navigated(anchor)`. The behavior resolves targets inside its scope and declines missing targets. `open(anchor, { smooth, focus })` scrolls the owned surface and optionally focuses the target. It respects reduced-motion preferences and the scroller's margins and padding. `openLocalFragment(hash)` can keep a fragment addressable for a nested viewport; it leaves a unique ordinary top-level target to native browser navigation.

```ts
import { createAnchorNavigationBehavior } from "@docs-sdk-dev/web/anchor-navigation"

export function jumpToManifest(article: HTMLElement, scrollRoot: HTMLElement) {
  return createAnchorNavigationBehavior({ surface: article, scrollRoot })
    .open("manifest", { focus: true })
}
```

Use `documentAnchorId(anchor, prefix)` to scope DOM IDs for embedded copies. Do not include the local prefix in portable publication identity.

## createHeadingBehavior

Import from `@docs-sdk-dev/web/anchor-navigation` or a framework content entry. Pass an anchor and a getter for the current page `URL`. `href` is an encoded fragment; `copy()` resolves an absolute URL against the getter at action time. A writer can replace the Clipboard API for an embedded host. The returned `anchor` stays stable.

## createScrollSpyBehavior

Import from `@docs-sdk-dev/web/scroll-spy`. Provide the `surface`, `links()` and, for nested scrolling, a `scrollRoot`. The behavior tracks visible headings past a cutoff near the top of the viewport and sets `aria-current="location"` on matching links. `current()` returns the active anchor or undefined. Use `refresh()` after layout changes if automatic observation is disabled. Enable `observeChanges` to watch relevant DOM and visibility changes. `onChange` runs when the anchor changes, and `onRefresh` runs when the collected targets change or their visibility is rechecked. Call `destroy()` on removal or give the observer an abort signal.

## createOutlineBehavior

Import from `@docs-sdk-dev/web/scroll-spy` or either framework's outline entry. Give it a marker inside the article tagged `data-docs-page` and keep the outline links under `data-docs-toc`. The binding resolves prefixed targets, observes the active heading and handles revealing authored content that contains a fragment. Use `createOutlineBinding` in Solid and `useOutline` in React to bind the current location to framework state. `mountDocumentOutline` accepts an explicit surface and signal. Keep normal links in the static output.

The outline link points to the Publication manifest heading.

## createDimensionBehavior

Import from `@docs-sdk-dev/web/dimension` or a framework dimension-picker entry. Construct it from the pinned manifest. `state(page)`, `parts(page, text)` and `pickerChoices(page, dimension, text)` provide view models. Use `subscribe` and `revision` to refresh consumers when runtime selection changes. `select(page, name, value, navigate)` applies a permitted reading preference in place or gives the host the next edition's route. Missing or incompatible choices have no available route.

Bind one explicitly scoped control to a Context controller with `contextDimensionChoices`, or build a UI SDK Select from the pure `createDimensionSelectModel` result. The model ignores null and unavailable input. Use actual links for static edition navigation.

The selector switches the example between Solid and React.

## createOutlineBinding

Import from `@docs-sdk-dev/solid/outline`. Pass a marker accessor and optional `scrollRoot`, `onChange`, or `navigated` callbacks. The returned accessor reads the current anchor. The nearest document surface owns event handling, and the Solid effect aborts it on scope changes and unmount.

## useDimensionBehavior

Import from `@docs-sdk-dev/react/dimension-picker` in a Client Component. Pass the manifest to memoize a `createDimensionBehavior` instance for that revision. Pass it to `DocumentDimensionPicker` to render choices and route through the host callback.
