# Reference Preview

## Interactive preview

The excerpt comes from the published Code Block reader artifact.

## Usage and source code

| Host     | Import                                    |
| -------- | ----------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content/interactive` |
| React 19 | `@docs-sdk-dev/react/content/client`      |

```tsx
import { ReferencePreview } from "@docs-sdk-dev/solid/content/interactive"
import { Reference } from "@docs-sdk-dev/solid/content"

export function RelatedReference() {
  return <>
    <ReferencePreview.Root>
      <ReferencePreview.Trigger>Preview Code Block</ReferencePreview.Trigger>
      <ReferencePreview.Content>
        <p>Use Code Block for named code, exact-text copy and line selection.</p>
        <ReferencePreview.Close>Close preview</ReferencePreview.Close>
      </ReferencePreview.Content>
    </ReferencePreview.Root>
    <Reference.Link href="/framework/components/code/code-block/">Open Code Block</Reference.Link>
  </>
}
```

In a real resolver, load text lazily with [createReferenceBehavior](../../behaviors/content.md#createreferencebehavior). The interactive example above reads its excerpt from the published Reader.

## Anatomy

`Root`, `Trigger`, `Content` and `Close` are UI SDK popover parts. The React client entry also exposes `ReferencePreview.Inline` and `useReferencePreview` for an abortable loader.

## State, styling and accessibility

On open, expose loading, empty and failure text next to the result. Keep preview content readable when focused with the keyboard, let Escape dismiss it and avoid hiding the only route into the referenced page.

## Rendering and projection

Compose these React parts in a Client Component with `'use client'` when using Next.js. Keep server-owned data serializable at the boundary and create handlers and controllers in the client module. Markdown keeps the link and authored explanation. The browser fetches an excerpt only on request.

## API reference

[React interactive content declarations](../../../reference/api/react-content-client.md)
