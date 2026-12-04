# Reading Mode

## Interactive preview

Quick mode shows a summary. Detailed mode also shows which artifacts are published.

Switch from **quick** to **detailed** to show more publishing instructions in the current guide.

## Usage and source code

```tsx
import { Reading, createReadingPreferences } from "@docs-sdk-dev/solid/reading"

export function ModeControl(props: { behavior: ReturnType<typeof createReadingPreferences> }) {
  return <Reading.Mode behavior={props.behavior} label="Reading mode" />
}
```

## Anatomy

`Reading.Mode` is `Reading.Preference` bound to the key `mode`. It takes a preference behavior and label, with optional placeholder and display labels.

## State, styling and accessibility

Declare the mode choices and default in the host's policy. `allowed` can constrain choices, and the host's `change` and `subscribe` connect it to document context. Leave enough visible explanation for the current mode to make sense on its own.

## Rendering and projection

The mode controls a reading preference; publish the default or selected context value with the portable projection.

## API reference

[`@docs-sdk-dev/solid/reading`](../../../reference/api/solid-reading.md)

[Reading preference behavior](../../behaviors/reading.md#createreadingpreferences).
