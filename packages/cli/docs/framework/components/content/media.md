# Media

## Interactive preview

The figure shows the Docs SDK app icon and its caption.

## Usage and source code

| Host     | Import                        |
| -------- | ----------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content` |
| React 19 | `@docs-sdk-dev/react/content` |

```tsx
import { Media } from "@docs-sdk-dev/solid/content"

export function AppIcon() {
  return <Media.Root>
    <Media.Image src="/favicon.ico" alt="Docs SDK app icon" width={64} height={64} />
    <Media.Caption>The Docs SDK app icon.</Media.Caption>
  </Media.Root>
}
```

## Anatomy

`Root` is a figure, `Caption` is a figcaption, and `Image`, `Audio`, `Video` render native elements.

## State, styling and accessibility

Give an informative image an `alt` that conveys the relevant information. For audio and video, enable controls and supply a visible transcript link. Use tracks where captions are available.

## Rendering and projection

Use the static entry from either a React component or a Next.js Server Component. Supply authored content when the same material must appear in Markdown, retrieval and portable Reader output. Authored `<Audio>` and `<Video>` accept literal source and transcript URLs, so Markdown consumers can fetch those resources.

## API reference

[React content declarations](../../../reference/api/react-content.md)
