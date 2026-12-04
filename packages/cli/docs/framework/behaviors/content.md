# Content behaviors

## createCodeBlockStore

Import from `@docs-sdk-dev/web/code-block`. Pass a getter returning `{ value, title?, language? }` and optionally a writer. The state starts expanded with no selected line. `selectLine(number)` validates the one-based line number and expands the block. `setCollapsed(boolean)` preserves the current selection. `lines()` reads and splits the current source; `copy()` writes it intact. The store publishes only state changes through `subscribe`. Dispose that subscription when your surface detaches. The Solid component entry exposes reactive collapse and line getters. React's `createCodeBlockBehavior` returns the store for components to subscribe to.

The retention.ts example displays three lines. Show line 3, collapse the panel, or copy the unmodified text.

## copyPrimitive

Import from `@docs-sdk-dev/web/copy` for UI SDK renderer adapters, or use the Solid and React `CopyButton` bindings. The primitive takes `text`, success and failure strings, `feedbackMs` and an optional `write(text)` action. Its root is a button with one `copy()` action. The state moves from `idle` to `copied` or `failed`, then resets. Browser clipboard rejection is observable in the failure state. Use a shared writer when an embedded host supplies clipboard access, and pass the real source bytes directly.

## createChoiceBehavior

Import from `@docs-sdk-dev/web/choices`. Given allowed values and host callbacks for current selection and availability, `selected()` returns the current permitted value. If the host has no current value, it takes the first available value. An invalid explicit current value yields null. `select(value)` rejects unknown or unavailable input and forwards valid choices to the host.

```ts
import { createChoiceBehavior } from "@docs-sdk-dev/web/choices"

export function viewChoice(read: () => string | undefined, write: (value: string) => void) {
  return createChoiceBehavior(["summary", "details"], {
    current: read,
    available: () => true,
    select: write,
  })
}
```

`createContentTabsModel` uses the same behavior for a labelled panel list, with an optional `ChoiceSource` that also subscribes to changes. It rejects empty data, empty labels and duplicate values. `watchContentPanelAnchor` locates a panel on fragment changes, selects it and waits a frame to scroll the visible target. The supplied signal cancels the listener and queued work. The Tabs, Accordion, File Tree, Media Zoom and Reference Preview component entries also export their respective UI SDK controllers. Attach each controller to its matching root so its methods operate on the active instance.

Reader and Author select different documentation instructions. The status shows the selected value.

## createContextBridge

Import from `@docs-sdk-dev/web/context-bridge`. Pass a published context contract, a lifetime signal and the host values or storage adapter. It returns the root store and a `bridge(name, placement?, lifetime?)` function. A named grant limits readable and writable keys. Placement scoping and locks narrow the effective context, and an aborted scope stops observing. `contextChoice(controller, key)` binds a selection source; `observeBoundCase` reports when all specified values match. Pass a project-scoped runtime from `createBrowserPersistence` when the host persists context in the browser.

## createReferenceBehavior

Import from `@docs-sdk-dev/web/reference`, or a framework content entry. Pass the pinned Reader and, when needed, a fact resolver. Resolve a document or section by identity or an entity by ID. The result includes `kind`, `title`, optional `href` and `description`, `provenance` and a lazy `preview()`. Reading a link does not load its body. `preview()` reads the requested section when needed.

A host can supply `allowed(target, context)`, a URL policy and entity descriptions. Permission is checked before lookup and rechecked when asynchronous resolution or a preview completes. Use a distinct load instance for each open preview; discard stale output when it closes. The React `useReferencePreview` hook accepts a loader that receives an abort signal.

The excerpt comes from the published Code Block reader artifact.

## createContentTabsBehavior

Import from the Solid choices or React client content entry. This is the UI SDK Tabs controller. Pass it as `controller` to `ContentTabs.Root` and call `setValue(value)` to request a selection from outside the tree. The root applies the same controlled and cancellation policy as a trigger press.

## createAccordionBehavior

Import from the Solid choices or React client content entry. Pass the UI SDK Accordion controller to `Accordion.Root`. It can open, close, toggle or set values. Use `openAll()` only with `multiple` enabled. The mounted root decides whether a requested change is available.

## createFileTreeBehavior

Import from the Solid interactive or React client content entry. Pass the UI SDK Tree controller to `FileTree.Root`. `reveal(value)` opens an item's ancestors and moves focus to it. Pass nested `items` when a collapsed descendant must be found before its group mounts.

## createMediaZoomBehavior

Import from the Solid interactive or React client content entry. Pass the returned UI SDK Dialog controller to `MediaZoom.Root` to open or close the preview outside its trigger. Keep the named dialog title and focus-return path in the composition.

## createReferencePreviewBehavior

Import from the Solid interactive or React client content entry. Pass the UI SDK Popover controller to `ReferencePreview.Root` to request its open state from outside the parts. Pair it with a separate abortable loader or the Reader resolution in `createReferenceBehavior`.

## createCodeBlockBehavior

Import from `@docs-sdk-dev/solid/content/code-block` for Solid accessors or `@docs-sdk-dev/react/content/client` for the shared store. Give the root the returned behavior, then read `collapsed()` and `selectedLine()` in Solid or subscribe to the snapshot in React. Supply a writer if the host owns clipboard transport.
