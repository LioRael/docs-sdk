# Copy

## Interactive preview

Copy writes <https://docs-sdk.dev/> and reports whether the write succeeded.

## Usage and source code

```tsx
import { CopyButton } from "@docs-sdk-dev/solid/content/copy"

export function CopyDocsUrl() {
  return (
    <CopyButton text="https://docs-sdk.dev/" copied="URL copied" failed="Copy failed">
      Copy documentation URL
    </CopyButton>
  )
}
```

## Anatomy

`CopyButton` binds one UI SDK primitive to a button. Set `text`, `copied`, `failed` and the button's child label. A custom `write` can implement clipboard transport.

## State, styling and accessibility

The primitive exposes `data-copy-status` and state accessible to its renderer. It announces success or failure and resets after the configured feedback interval. Match visual feedback with a meaningful accessible label, especially for icon-only buttons. Use `feedbackMs` to tune its duration.

## Rendering and projection

A printed or Markdown representation should keep the original text visible. Copy runs when the reader presses the button on the Web.

## API reference

[`@docs-sdk-dev/solid/content/copy`](../../../reference/api/solid-content-copy.md)

[Copy primitive](../../behaviors/content.md#copyprimitive).
