# Reference Preview

## Interactive preview

The excerpt comes from the published Code Block reader artifact.

## Usage and source code

```tsx
import { ReferencePreview } from "@docs-sdk-dev/solid/content/interactive"
import { Reference } from "@docs-sdk-dev/solid/content"

export function RelatedReference() {
  return (
    <>
      <ReferencePreview.Root>
        <ReferencePreview.Trigger>Preview Code Block</ReferencePreview.Trigger>
        <ReferencePreview.Content>
          <p>Use Code Block for named code, exact-text copy and line selection.</p>
          <ReferencePreview.Close>Close preview</ReferencePreview.Close>
        </ReferencePreview.Content>
      </ReferencePreview.Root>
      <Reference.Link href="/framework/components/code/code-block/">Open Code Block</Reference.Link>
    </>
  )
}
```

In a real resolver, load text lazily with [createReferenceBehavior](../../behaviors/content.md#createreferencebehavior). The interactive example above reads its excerpt from the published Reader.

## Anatomy

`Root`, `Trigger`, `Content` and `Close` are UI SDK popover parts. The React client entry also exposes `ReferencePreview.Inline` and `useReferencePreview` for an abortable loader.

## State, styling and accessibility

On open, expose loading, empty and failure text next to the result. Keep preview content readable when focused with the keyboard, let Escape dismiss it and avoid hiding the only route into the referenced page.

## Rendering and projection

Markdown keeps the link and authored explanation. The browser fetches an excerpt only on request.

## API reference

[`@docs-sdk-dev/solid/content/interactive`](../../../reference/api/solid-content-interactive.md)
