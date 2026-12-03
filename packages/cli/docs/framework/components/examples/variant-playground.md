# Variant Playground

## Interactive preview

The preview links to the framework host guide. Change its label or choose a runtime variant.

## Usage and source code

| Host     | Import                                   |
| -------- | ---------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content/playground` |
| React 19 | `@docs-sdk-dev/react/content/client`     |

```ts
import { defineExample, source } from "@docs-sdk-dev/core"

export const linkExample = defineExample({
  id: "link-preview",
  markdown: "The preview links to the framework guide.",
  preload: "intent",
  variants: [
    { when: { framework: "solid" }, source: source.module("examples/link.solid.tsx", { export: "ExampleLink" }), execution: { framework: "solid" } },
    { when: { framework: "react" }, source: source.module("examples/link.react.tsx", { export: "ExampleLink" }), execution: { framework: "react" } },
  ],
})
```

Place the example with `<Example ref="link-preview" />`. The Code Block and Tabs pages contain live variants bound to the site's framework choice.

## Anatomy

`VariantPlayground` is React's ready-made component. Its entries carry `id`, `context`, `controls`, `load`, and optional `preload` and resource hints. In Solid Site, a grouped registered `defineExample` renders the matching variant through the existing host.

## State, styling and accessibility

Match all variant dimensions. An unavailable context preserves the fallback, while an ambiguous match calls for a narrower variant declaration. Switching to a different match replaces the previous instance and its local control state.

## Rendering and projection

Compose these React parts in a Client Component with `'use client'` when using Next.js. Keep server-owned data serializable at the boundary and create handlers and controllers in the client module. The Next.js example variant uses a React client module for interactivity; Next itself is the host boundary.

## API reference

[Playground behavior](../../behaviors/resources.md#createplaygroundstore).
