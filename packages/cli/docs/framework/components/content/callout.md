# Callout

## Interactive preview

A note titled Keep artifact URLs stable reminds readers to use the manifest's Markdown paths.

## Usage and source code

| Host     | Import                        |
| -------- | ----------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content` |
| React 19 | `@docs-sdk-dev/react/content` |

```tsx
import { Callout } from "@docs-sdk-dev/solid/content"

export function PathNote() {
  return <Callout.Root>
    <Callout.Title>Keep artifact URLs stable</Callout.Title>
    <Callout.Content>Readers resolve the Markdown path recorded in the manifest.</Callout.Content>
  </Callout.Root>
}
```

## Anatomy

`Root` is an aside with the note role. `Title` emphasizes the subject and `Content` holds the explanatory body. Under Solid the root accepts `class`; the React root accepts the usual aside attributes.

## State, styling and accessibility

The native parts have no interactive state. Use a visible title that describes the consequence. In authored MDX, the semantic callout also accepts a literal `type` and `title`; those inputs belong to the authoring schema.

## Rendering and projection

Use the static entry from either a React component or a Next.js Server Component. Supply authored content when the same material must appear in Markdown, retrieval and portable Reader output. MDX projects the text into Markdown as a callout block.

## API reference

[React content declarations](../../../reference/api/react-content.md)
