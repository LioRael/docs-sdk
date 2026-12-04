# Reference Link

## Interactive preview

Open the Code Block guide at /framework/components/code/code-block/.

## Usage and source code

```tsx
import { Reference } from "@docs-sdk-dev/solid/content"

export function CodeExampleLink() {
  return (
    <Reference.Link href="/framework/components/code/code-block/">
      Compose a Code Block
    </Reference.Link>
  )
}
```

## Anatomy

`Reference.Link` exposes the framework's native anchor. Use a resolved `href` and descriptive text, or present a label without a link when the host has no authorized URL.

## State, styling and accessibility

An anchor preserves browser navigation and modified-click behavior. Retain the link next to an optional preview, especially when the preview fetch fails.

## Rendering and projection

Supply authored content when the same material must appear in Markdown, retrieval and portable Reader output. Use a semantic reference in authored content when the destination is resolved by identity rather than a hand-authored URL.

## API reference

[`@docs-sdk-dev/solid/content`](../../../reference/api/solid-content.md)

[Reference behavior](../../behaviors/content.md#createreferencebehavior).
