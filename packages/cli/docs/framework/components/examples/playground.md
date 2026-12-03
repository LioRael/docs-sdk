# Playground

## Interactive preview

Edit the link label or switch its destination between Hosts and Components.

## Usage and source code

| Host     | Import                               |
| -------- | ------------------------------------ |
| Solid 2  | `@docs-sdk-dev/solid/content`        |
| React 19 | `@docs-sdk-dev/react/content/client` |

```ts
import { createPlaygroundBehavior } from "@docs-sdk-dev/solid/content"

export function labelControls() {
  return createPlaygroundBehavior(() => ({
    source: "examples/link.tsx",
    export: "ExampleLink",
    props: [{ name: "label", kind: "string", value: "Read the guide" }],
  }))
}
```

Bind a field's value to `behavior.values().label`; push changes through `behavior.set("label", value)`. Wire the reset button to `behavior.reset` and render the same value in the preview as in the source shown to readers.

## Anatomy

Solid exposes `Preview`, `Control`, `Label`, `Input`, `Source` and `Reset` plus `createPlaygroundBehavior`. React adds a complete `Playground.Root` taking a trusted loader and control schema.

## State, styling and accessibility

Supported control kinds are string, text, number, boolean and select. Select values must belong to the declared options and numbers must be finite. A named field, separate preview and explicit reset make the effect of each input easy to inspect.

## Rendering and projection

Compose these React parts in a Client Component with `'use client'` when using Next.js. Keep server-owned data serializable at the boundary and create handlers and controllers in the client module. Register a portable fallback alongside the runnable module. The Web can enhance it after activation.

## API reference

[React interactive content declarations](../../../reference/api/react-content-client.md)
