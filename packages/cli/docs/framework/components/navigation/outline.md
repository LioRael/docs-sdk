# Outline

## Interactive preview

The outline link points to the Publication manifest heading.

## Usage and source code

```tsx
import { Outline } from "@docs-sdk-dev/solid/outline"

export function Contents() {
  const entry = { anchor: "manifest", text: "Publication manifest", level: 2 }
  return (
    <Outline.Root aria-label="Guide contents">
      <Outline.List>
        <Outline.Item>
          <Outline.Label entry={entry} />
        </Outline.Item>
      </Outline.List>
    </Outline.Root>
  )
}
```

## Anatomy

`Root` is a navigation region; `List` and `Item` group entries. `Label` takes an `entry` and an optional distinct `target`. `Indicator` marks the active state without adding an accessible label.

## State, styling and accessibility

Mark only the active outline label with `current`, which emits `aria-current="location"`. Use the actual document target for its href and keep the item text meaningful. Scroll-spy binding can update the active item as an article scrolls.

## Rendering and projection

Static outline links work before hydration. Mount [the outline behavior](../../behaviors/navigation.md#createoutlinebehavior) in the browser for tracking and reveal behavior.

In Next.js, render the static links in a Server Component. Use a Client Component when calling `useOutline` to subscribe to scroll position.

## API reference

[`@docs-sdk-dev/solid/outline`](../../../reference/api/solid-outline.md)
