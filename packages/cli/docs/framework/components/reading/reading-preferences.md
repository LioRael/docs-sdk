# Reading Preferences

## Interactive preview

Quick mode shows a summary. Detailed mode also shows which artifacts are published.

## Usage and source code

| Host     | Import                               |
| -------- | ------------------------------------ |
| Solid 2  | `@docs-sdk-dev/solid/reading`        |
| React 19 | `@docs-sdk-dev/react/content/client` |

```tsx
import { Reading, createReadingPreferences } from "@docs-sdk-dev/solid/reading"

export function Preference(props: { behavior: ReturnType<typeof createReadingPreferences> }) {
  return <Reading.Preference name="framework" label="Example framework" behavior={props.behavior} />
}
```

## Anatomy

`Reading.Preference` takes `behavior`, `name`, `label` and optional `placeholder` and `optionLabel(value)`. Use several controls to expose different named preferences from one host behavior.

## State, styling and accessibility

The native Select reflects permitted choices and the current value. Availability is decided against declared values plus host permissions. A host without a change handler can still report the current choice.

## Rendering and projection

Compose these React parts in a Client Component with `'use client'` when using Next.js. Keep server-owned data serializable at the boundary and create handlers and controllers in the client module. The example uses a reading mode; a framework or package-manager preference follows the same behavior contract.

## API reference

[Reading declarations](../../../reference/api/react-reading.md).
