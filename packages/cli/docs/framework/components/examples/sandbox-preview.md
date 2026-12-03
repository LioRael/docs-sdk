# Sandbox Preview

## Usage and source code

| Host     | Import                                |
| -------- | ------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/sandbox-preview` |
| React 19 | `@docs-sdk-dev/solid/sandbox-preview` |

```ts
import { mountSandboxPreview } from "@docs-sdk-dev/solid/sandbox-preview"
import type { ContextController } from "@docs-sdk-dev/core/context"

export function mountPreview(element: HTMLElement, context: ContextController, signal: AbortSignal) {
  return mountSandboxPreview(element, {
    src: "https://preview.example.test/card/",
    origin: "https://preview.example.test",
    title: "Documentation preview",
    context,
    read: ["framework"],
    signal,
  })
}
```

In the frame, call `connectSandboxPreview(embeddingOrigin, signal)` with the separately configured host origin. Serve the frame on the configured origin to run this integration.

## Anatomy

`mountSandboxPreview` is a framework-neutral DOM helper published by the Solid package. `connectSandboxPreview` provides the matching frame end with `get`, `set` and `subscribe`.

## State, styling and accessibility

The host checks source window, origin, channel and explicitly granted keys. Writes must also be readable and valid for the context controller. A new frame load negotiates a new channel. Abort both sides when the owner leaves the route.

## Rendering and projection

Run the bridge after mount on any DOM host, including a React or Next.js Client Component. Published Markdown retains the fallback. Deploying this example requires a separate preview origin.

## API reference

[Island and resource behavior](../../behaviors/resources.md).
