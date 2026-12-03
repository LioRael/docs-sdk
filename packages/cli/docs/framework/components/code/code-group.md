# Code Group

## Interactive preview

Choose Inspect or Build to read the corresponding command.

## Usage and source code

| Host     | Import                                |
| -------- | ------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content/choices` |
| React 19 | `@docs-sdk-dev/react/content/client`  |

```tsx
import { CodeGroup, CodeBlock, createCodeBlockBehavior } from "@docs-sdk-dev/solid/content"

export function Commands() {
  const check = createCodeBlockBehavior(() => ({ value: "bun run check", language: "sh" }))
  const build = createCodeBlockBehavior(() => ({ value: "bun run build", language: "sh" }))
  return <CodeGroup.Root defaultValue="check">
    <CodeGroup.List aria-label="Commands">
      <CodeGroup.Trigger value="check">Check</CodeGroup.Trigger>
      <CodeGroup.Trigger value="build">Build</CodeGroup.Trigger>
    </CodeGroup.List>
    <CodeGroup.Panel value="check"><CodeBlock.Root behavior={check}><CodeBlock.Viewport><CodeBlock.Content /></CodeBlock.Viewport></CodeBlock.Root></CodeGroup.Panel>
    <CodeGroup.Panel value="build"><CodeBlock.Root behavior={build}><CodeBlock.Viewport><CodeBlock.Content /></CodeBlock.Viewport></CodeBlock.Root></CodeGroup.Panel>
  </CodeGroup.Root>
}
```

## Anatomy

`Root`, `List`, `Trigger` and `Panel` are aliases of [Content Tabs](../disclosure/tabs.md). Pair each trigger and panel with the same value.

## State, styling and accessibility

The tab list owns focus semantics and accepts uncontrolled or controlled selection. Name the list for the comparison, and use succinct distinct trigger labels. Add a copy control for the selected source when readers need it.

## Rendering and projection

In MDX, use `<CodeGroup>` with individually labelled literal fences. The authored renderer provides a readable fallback. In native composition, supply the `CodeBlock` behavior for each panel if the reader needs its copy or collapse features. Compose these React parts in a Client Component with `'use client'` when using Next.js. Keep server-owned data serializable at the boundary and create handlers and controllers in the client module.

## API reference

[React interactive content declarations](../../../reference/api/react-content-client.md)
