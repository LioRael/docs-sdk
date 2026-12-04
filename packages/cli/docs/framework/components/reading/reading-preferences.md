# Reading Preferences

## Interactive preview

Comfortable is the default. Choose Compact to update the host. The host disables Wide.

Choose **compact** and read the density reported by the host. The policy declares **wide**, but this host disables it.

## Usage and source code

```tsx
import { Reading, createReadingPreferences } from "@docs-sdk-dev/solid/reading"

export function Preference(props: { behavior: ReturnType<typeof createReadingPreferences> }) {
  return <Reading.Preference name="density" label="Reading density" behavior={props.behavior} />
}
```

## Anatomy

`Reading.Preference` takes `behavior`, `name`, `label` and optional `placeholder` and `optionLabel(value)`. Use several controls to expose different named preferences from one host behavior.

## State, styling and accessibility

The HTML select lists the declared choices and disables values rejected by the host’s `allowed` callback. With no `change` callback, it still shows the current value but disables the control. The policy default applies when the host has no value. If the host supplies an unsupported value, the control shows its placeholder.

## Rendering and projection

Use a reading preference when a choice changes the current guide in place. Use the [Dimension Picker](../navigation/dimension-picker.md) when a choice navigates to another edition. To remember a preference after reload, bind it to the host’s [persistence runtime](../../../sdk/persistence.md).

## API reference

[`@docs-sdk-dev/solid/reading`](../../../reference/api/solid-reading.md)
