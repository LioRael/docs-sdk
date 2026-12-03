# Code Block

## Interactive preview

The retention.ts example displays three lines. Show line 3, collapse the panel, or copy the unmodified text.

## Usage and source code

| Host     | Import                                   |
| -------- | ---------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content/code-block` |
| React 19 | `@docs-sdk-dev/react/content/client`     |

* **Solid**

  ```tsx
  import { CodeBlock, createCodeBlockBehavior } from "@docs-sdk-dev/solid/content/code-block"

  export function Source() {
    const code = createCodeBlockBehavior(() => ({
      value: "const days = 7\nconst dailyGB = 8\nconst storageGB = days * dailyGB",
      language: "ts",
      title: "retention.ts",
    }))
    return <CodeBlock.Root behavior={code}>
      <CodeBlock.Header>
        <CodeBlock.Title /> <CodeBlock.Language />
        <CodeBlock.CopyTrigger label="Copy source">Copy</CodeBlock.CopyTrigger>
        <CodeBlock.CollapseTrigger label="Toggle code visibility">
          {code.collapsed() ? "Expand" : "Collapse"}
        </CodeBlock.CollapseTrigger>
      </CodeBlock.Header>
      <CodeBlock.Viewport><CodeBlock.Content /></CodeBlock.Viewport>
    </CodeBlock.Root>
  }
  ```

* **React**

  ```tsx react
  import { useState } from "react"
  import { CodeBlock, createCodeBlockBehavior } from "@docs-sdk-dev/react/content/client"

  export function Source() {
    const [code] = useState(() => createCodeBlockBehavior(() => ({
      value: "const days = 7\nconst dailyGB = 8\nconst storageGB = days * dailyGB",
      language: "ts",
      title: "retention.ts",
    })))
    return <CodeBlock.Root behavior={code}>
      <CodeBlock.Header>
        <CodeBlock.Title />
        <CodeBlock.CopyTrigger label="Copy source">Copy</CodeBlock.CopyTrigger>
        <CodeBlock.CollapseTrigger label="Toggle code visibility">Expand or collapse</CodeBlock.CollapseTrigger>
      </CodeBlock.Header>
      <CodeBlock.Viewport><CodeBlock.Content /></CodeBlock.Viewport>
    </CodeBlock.Root>
  }
  ```

* **Next.js**

  Use the React example in a file that starts with `"use client"`. Pass source text, language and title from the Server Component. Create the behavior and clipboard writer in the client file.

The preview exercises the full composed version. [Read the Solid source](https://github.com/LioRael/docs-sdk/blob/main/apps/web/content/examples/_components/framework/controls.solid.tsx) or [the React source](https://github.com/LioRael/docs-sdk/blob/main/apps/web/content/examples/_components/framework/controls.react.tsx).

## Anatomy

`Root` binds the behavior to a figure. `Header` can contain `Title`, `Language`, `CollapseTrigger` and `CopyTrigger`. Put `Content` in `Viewport` for plain text or render your numbered `Line` parts inside a `code` element. `LineNumbers` is a separate, screen-reader-hidden gutter.

## State, styling and accessibility

`setCollapsed(boolean)` changes the viewport visibility. `selectLine(number)` accepts a one-based integer in range and expands the block. It exposes one `data-selected` line. A host can subscribe to the store and supply its own write function. Copy uses the exact `value`, including whitespace, independent of collapse, selection or line numbers.

## Rendering and projection

An authored Markdown fence is already a code block and the publisher’s renderer manages its syntax presentation. The native `Content` part emits plain code text; pass decorated children to `Line` when your app owns a tokenizer. Native line numbers are opt-in with `LineNumbers` and `Line`; a published renderer can apply its own multiline gutter policy. The title is supplied by the host. Compose these React parts in a Client Component with `'use client'` when using Next.js. Keep server-owned data serializable at the boundary and create handlers and controllers in the client module.

## Styling custom lines

Target `[data-line]` and `[data-line][data-selected]` under your figure class. Add line breaks or block layout between custom `Line` parts. A caller can supply syntax-colored children without affecting the raw copy buffer.

## API reference

| Input or method                            | Contract                                                                  |
| ------------------------------------------ | ------------------------------------------------------------------------- |
| `CodeSource.value`                         | Exact plain source used by copy and line splitting                        |
| `language`, `title`                        | Optional strings, read by their parts                                     |
| `write(text)`                              | Clipboard transport, defaulting to the browser Clipboard API when invoked |
| `lines()`                                  | Current source split at line breaks                                       |
| `snapshot()`, `subscribe()`                | Collapse and selected-line state                                          |
| `setCollapsed()`, `selectLine()`, `copy()` | Behavior actions                                                          |

[React interactive content declarations](../../../reference/api/react-content-client.md). [Code block store](../../behaviors/content.md#createcodeblockstore).
