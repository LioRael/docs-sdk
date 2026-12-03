# Cards

## Interactive preview

Choose Code Block for one file or Tabs for alternative instructions.

## Usage and source code

| Host     | Import                        |
| -------- | ----------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content` |
| React 19 | `@docs-sdk-dev/react/content` |

```tsx
import { Cards } from "@docs-sdk-dev/solid/content"

export function Related() {
  return <Cards.Root>
    <Cards.Item><Cards.Link href="/framework/hosts/">Choose a Web host</Cards.Link></Cards.Item>
  </Cards.Root>
}
```

## Anatomy

`Root` is a list, `Item` is a list item, and `Link` is the actual anchor. The parts accept the corresponding element's attributes in their native adapter.

## State, styling and accessibility

Keep the link's text descriptive and preserve a native focus indicator. Render the link around the actionable title. Use CSS grid on the list when several entries need to align.

## Rendering and projection

Use the static entry from either a React component or a Next.js Server Component. Supply authored content when the same material must appear in Markdown, retrieval and portable Reader output. Authored `<Cards>` and `<Card>` preserve the link and surrounding content in Markdown.

## API reference

[React content declarations](../../../reference/api/react-content.md)
