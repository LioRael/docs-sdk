# Callout

## Interactive preview

A note titled Keep artifact URLs stable reminds readers to use the manifest's Markdown paths.

## Usage and source code

```tsx
import { Callout } from "@docs-sdk-dev/solid/content"

export function PathNote() {
  return (
    <Callout.Root>
      <Callout.Title>Keep artifact URLs stable</Callout.Title>
      <Callout.Content>Readers resolve the Markdown path recorded in the manifest.</Callout.Content>
    </Callout.Root>
  )
}
```

## Anatomy

`Root` is an aside with the note role. `Title` emphasizes the subject and `Content` holds the explanatory body.

## State, styling and accessibility

The native parts have no interactive state. Use a visible title that describes the consequence. In authored MDX, the semantic callout also accepts a literal `type` and `title`; those inputs belong to the authoring schema.

## Rendering and projection

Supply authored content when the same material must appear in Markdown, retrieval and portable Reader output. MDX projects the text into Markdown as a callout block.

## API reference

[`@docs-sdk-dev/solid/content`](../../../reference/api/solid-content.md)
