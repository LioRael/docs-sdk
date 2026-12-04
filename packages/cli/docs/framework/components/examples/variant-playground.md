# Variant Playground

## Interactive preview

The preview links to the framework host guide. Change its label or select a framework to load the corresponding component.

## Usage and source code

Import from `@docs-sdk-dev/solid/content/playground`.

```ts
import { defineExample, source } from "@docs-sdk-dev/core"

export const linkExample = defineExample({
  id: "link-preview",
  markdown: "The preview links to the framework guide.",
  preload: "intent",
  variants: [
    {
      when: { framework: "solid" },
      source: source.module("examples/link.solid.tsx", { export: "ExampleLink" }),
      execution: { framework: "solid" },
    },
    {
      when: { framework: "react" },
      source: source.module("examples/link.react.tsx", { export: "ExampleLink" }),
      execution: { framework: "react" },
    },
  ],
})
```

Place the example with `<Example ref="link-preview" />`. The Code Block and Tabs pages contain live variants bound to the site's framework choice.

## Anatomy

`VariantPlayground` is React's ready-made component. Its entries carry `id`, `context`, `controls`, `load`, and optional `preload` and resource hints. In Solid Site, a grouped registered `defineExample` renders the matching variant through the existing host.

## State, styling and accessibility

Match all variant dimensions. An unavailable context preserves the fallback, while an ambiguous match calls for a narrower variant declaration. Switching to a different match replaces the previous instance and its local control state.

## Rendering and projection

The Next.js example variant uses a React client module for interactivity; Next itself is the host boundary.

## API reference

[`@docs-sdk-dev/solid/content/playground`](../../../reference/api/solid-content-playground.md)

[Playground behavior](../../behaviors/resources.md#createplaygroundstore).
