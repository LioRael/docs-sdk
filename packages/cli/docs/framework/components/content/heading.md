# Heading

## Interactive preview

The heading Published artifacts has a stable section link.

## Usage and source code

| Host     | Import                        |
| -------- | ----------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content` |
| React 19 | `@docs-sdk-dev/react/content` |

```tsx
import { Heading } from "@docs-sdk-dev/solid/content"

export function ArtifactsHeading() {
  return <>
    <Heading.Root depth={2} anchor="published-artifacts">Published artifacts</Heading.Root>
    <Heading.Anchor anchor="published-artifacts">Link to published artifacts</Heading.Anchor>
  </>
}
```

## Anatomy

`Root` renders an `h1` through `h6` from `depth` and sets its ID from `anchor`. `Anchor` links to the encoded fragment. `CopyTrigger` uses `createHeadingBehavior` to copy the URL.

## State, styling and accessibility

Place the heading where it fits in the reading hierarchy. Use distinct IDs when mounting two copies of the same passage. Give a copy trigger a label such as “Copy link to published artifacts”.

## Rendering and projection

React and Next.js use the static `Heading.Root` and `Heading.Anchor`; import `Heading.CopyTrigger` from `@docs-sdk-dev/react/content/client` for the interactive control. When replacing the HTML renderer for authored headings, retain `node.anchor` so the original Markdown and Web links agree.

## API reference

[React content declarations](../../../reference/api/react-content.md). [Heading behavior](../../behaviors/navigation.md#createheadingbehavior).
