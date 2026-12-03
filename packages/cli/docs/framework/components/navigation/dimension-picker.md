# Dimension Picker

## Interactive preview

The selector switches the example between Solid and React.

## Usage and source code

| Host     | Import                                 |
| -------- | -------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/dimension-picker` |
| React 19 | `@docs-sdk-dev/react/content/client`   |

```tsx
import { DimensionSelect, type DimensionSelectChoice } from "@docs-sdk-dev/solid/dimension-picker"

export function FrameworkSelect(props: { choices: DimensionSelectChoice[]; select(value: string): void }) {
  return <DimensionSelect label="Example framework" choices={props.choices} select={props.select} />
}
```

## Anatomy

`DimensionSelect` takes a human-readable label, choices and `select(value)`. `DimensionPicker` adapts an edition switcher; `DocumentDimensionPicker` resolves an edition for a specific document. `ContextDimensionPicker` uses a context controller and key.

## State, styling and accessibility

Mark the current value in the supplied choice records. Disabled choices stay unavailable when building the selection model. Edition changes pass the resolved route to the host. A preference change updates reading context without adding a route.

## Rendering and projection

Compose these React parts in a Client Component with `'use client'` when using Next.js. Keep server-owned data serializable at the boundary and create handlers and controllers in the client module. Provide edition links through a server-rendered navigation or `DimensionSwitcher` where readers need a route before JavaScript loads.

## API reference

[React dimension declarations](../../../reference/api/react-dimension-picker.md). [Dimension behavior](../../behaviors/navigation.md#createdimensionbehavior).
