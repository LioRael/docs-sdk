# Interactive parts

Import Solid parts from `@docs-sdk-dev/solid/content` and `@docs-sdk-dev/solid/content/interactive` as appropriate. Import React parts from `@docs-sdk-dev/react/content/client` and compose them in a Client Component on Next.js.

| Parts                                                                                                   | Provider and local contract                                                                                                                           |
| ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Code Block](../components/code/code-block.md)                                                    | `Root` requires a behavior. `Header`, `Title`, `Language`, `Viewport`, `Content`, `LineNumbers`, `Line`, `CollapseTrigger` and `CopyTrigger` read it. |
| [Tabs](../components/disclosure/tabs.md) and [Code Group](../components/code/code-group.md) | `Root`, `List`, `Trigger`, `Panel`. Use consistent paired values.                                                                                     |
| [Package Install](../components/code/package-install.md)                                          | Tab parts plus `Command` and `CopyTrigger` for the same command value.                                                                                |
| [Accordion](../components/disclosure/accordion.md)                                                | `Root`, `Item`, `Header`, `Trigger`, `Panel`. Open selections are an array.                                                                           |
| [File Tree](../components/disclosure/file-tree.md)                                                | `Root`, `Node`, `Label`, `Indicator`, `Children`. Supply stable item values and label the root.                                                       |
| [Media Zoom](../components/disclosure/media-zoom.md)                                              | `Root`, `Trigger`, `Preview`, `Title`, `Close`. Title and close are inside the dialog.                                                                |
| [Reference Preview](../components/references/reference-preview.md)                                | `Root`, `Trigger`, `Content`, `Close`; React also has `Inline`.                                                                                       |
| [Playground](../components/examples/playground.md)                                                | `Preview`, `Control`, `Label`, `Input`, `Source`, `Reset`; React also has `Root`.                                                                     |
| [API Reference](../components/references/api-reference.md)                                        | `Endpoint`, `Parameter`, `Request`, `Control`, `Response`; React also exposes `Label`.                                                                |

## Replace a default source viewer

Use a Code Block root to share source, selection and visibility across custom parts. This example keeps a line switch outside the header and supplies application-specific DOM style hooks inside the viewport. `Line` reads the current source automatically if it has no children.

```tsx
import { For } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { CodeBlock, createCodeBlockBehavior } from "@docs-sdk-dev/solid/content/code-block"

export function Commands() {
  const code = createCodeBlockBehavior(() => ({ value: "bun run check\nbun run build" }))
  return <CodeBlock.Root behavior={code}>
    <Button onClick={() => code.selectLine(2)}>Show build command</Button>
    <CodeBlock.Viewport><code>
      <For each={code.lines()}>{(_, index) => (
        <CodeBlock.Line number={index() + 1} class="command-line" />
      )}</For>
    </code></CodeBlock.Viewport>
  </CodeBlock.Root>
}
```

Set each custom line to a block or add explicit line breaks. Style `.command-line[data-selected]` and include `LineNumbers` only if the reader needs a visual gutter. The original source remains the clipboard buffer.

The retention.ts example displays three lines. Show line 3, collapse the panel, or copy the unmodified text.

## Preserve ownership when combining parts

Give each article or preview its own controller. Controlled values in UI SDK parts follow the adapter's change events. Prevent a change through the event details when it would leave the referenced content unavailable. A host-owned store can update through application actions and pointer events. Keep keyboard focus on the standard trigger after dismissal and preserve the portable projection.
