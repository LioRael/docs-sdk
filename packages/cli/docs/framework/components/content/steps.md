# Steps

## Interactive preview

Capture the source inputs first, then publish the documentation artifacts.

## Usage and source code

| Host     | Import                        |
| -------- | ----------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content` |
| React 19 | `@docs-sdk-dev/react/content` |

```tsx
import { Steps } from "@docs-sdk-dev/solid/content"

export function PublishSteps() {
  return <Steps.Root>
    <Steps.Item><Steps.Title>Capture</Steps.Title><p>Read the project inputs.</p></Steps.Item>
    <Steps.Item><Steps.Title>Publish</Steps.Title><p>Write the documentation artifacts.</p></Steps.Item>
  </Steps.Root>
}
```

## Anatomy

`Root` renders an ordered list. Each `Item` can contain a `Title`, paragraphs and an example. The browser supplies list numbering.

## State, styling and accessibility

Preserve ordered list semantics if you customize the markers. Include a command and expected result inside the relevant step, especially when the reader needs to verify output before continuing.

## Rendering and projection

Use the static entry from either a React component or a Next.js Server Component. Supply authored content when the same material must appear in Markdown, retrieval and portable Reader output. Author a portable procedure with `<Steps>` and `<Step>`.

## API reference

[React content declarations](../../../reference/api/react-content.md)
