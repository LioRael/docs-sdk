# Dimension Picker

## Interactive preview

The selector switches the example between Solid and React.

## Usage and source code

```tsx
import { DimensionSelect, type DimensionSelectChoice } from "@docs-sdk-dev/solid/dimension-picker"

export function FrameworkSelect(props: {
  choices: DimensionSelectChoice[]
  select(value: string): void
}) {
  return <DimensionSelect label="Example framework" choices={props.choices} select={props.select} />
}
```

## Anatomy

`DimensionSelect` takes a human-readable label, choices and `select(value)`. `DimensionPicker` adapts an edition switcher; `DocumentDimensionPicker` resolves an edition for a specific document. `ContextDimensionPicker` uses a context controller and key.

## State, styling and accessibility

Give `DocumentDimensionPicker` the current document record from the manifest and the dimension name. For example, `locale` can call `navigate` with another edition’s route while a reading preference can keep the current route. The picker renders nothing when there are no choices. Preserve the current and disabled states when supplying your own choices to `DimensionSelect`.

## Rendering and projection

Provide edition links through a server-rendered navigation or `DimensionSwitcher` where readers need a route before JavaScript loads.

## API reference

[`@docs-sdk-dev/solid/dimension-picker`](../../../reference/api/solid-dimension-picker.md)

[Dimension behavior](../../behaviors/navigation.md#createdimensionbehavior).
