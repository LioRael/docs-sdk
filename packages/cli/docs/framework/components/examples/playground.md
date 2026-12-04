# Playground

## Interactive preview

Edit the link label or switch its destination between Hosts and Components.

## Usage and source code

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

The preview and its source should use the controls of the same resolved example.

## Anatomy

Solid exposes `Preview`, `Control`, `Label`, `Input`, `Source` and `Reset` plus `createPlaygroundBehavior`. React adds a complete `Playground.Root` taking a trusted loader and control schema.

## State, styling and accessibility

Supported control kinds are string, text, number, boolean and select. Select values must belong to the declared options and numbers must be finite. A named field, separate preview and explicit reset make the effect of each input easy to inspect.

## Rendering and projection

Register a portable fallback alongside the runnable module. The Web can enhance it after activation.

## API reference

[`@docs-sdk-dev/solid/content`](../../../reference/api/solid-content.md)
