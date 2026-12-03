# Outline

## Interactive preview

The outline link points to the Publication manifest heading.

## Usage and source code

| Host     | Import                               |
| -------- | ------------------------------------ |
| Solid 2  | `@docs-sdk-dev/solid/outline`        |
| React 19 | `@docs-sdk-dev/react/content/client` |

```tsx
import { Outline } from "@docs-sdk-dev/solid/outline"

export function Contents() {
  const entry = { anchor: "manifest", text: "Publication manifest", level: 2 }
  return <Outline.Root aria-label="Guide contents"><Outline.List>
    <Outline.Item><Outline.Label entry={entry} /></Outline.Item>
  </Outline.List></Outline.Root>
}
```

## Anatomy

`Root` is a navigation region; `List` and `Item` group entries. `Label` takes an `entry` and an optional distinct `target`. `Indicator` marks the active state without adding an accessible label.

## State, styling and accessibility

Mark only the active outline label with `current`, which emits `aria-current="location"`. Use the actual document target for its href and keep the item text meaningful. Scroll-spy binding can update the active item as an article scrolls.

## Rendering and projection

Static outline links work before hydration. Mount [the outline behavior](../../behaviors/navigation.md#createoutlinebehavior) in the browser for tracking and reveal behavior. Compose these React parts in a Client Component with `'use client'` when using Next.js. Keep server-owned data serializable at the boundary and create handlers and controllers in the client module.

## API reference

[Solid outline declarations](../../../reference/api/solid-outline.md). [React outline declarations](../../../reference/api/react-outline.md).
