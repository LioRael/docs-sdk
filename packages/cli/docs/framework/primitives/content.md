# Content parts

Use `@docs-sdk-dev/solid/content` for Solid 2 or `@docs-sdk-dev/react/content` for React and Next.js Server Components.

| Family                                                                                                    | Public parts                                          | Composition contract                                                                                           |
| --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| [Heading](../components/content/heading.md)                                                         | `Root`, `Anchor`, `CopyTrigger`                       | Set a semantic depth and stable ID. The interactive copy trigger binds a page URL getter and clipboard writer. |
| [Callout](../components/content/callout.md)                                                         | `Root`, `Title`, `Content`                            | Put the visible title and explanatory body in the note.                                                        |
| [Table](../components/content/table.md) and [Type Table](../components/content/type-table.md) | `Root`, `Header`, `Body`, `Row`, `Cell`, `HeaderCell` | Nest rows inside their groups, use native scope and add a caption to the root.                                 |
| [Cards](../components/content/cards.md)                                                             | `Root`, `Item`, `Link`                                | Keep a list of distinct links.                                                                                 |
| [Steps](../components/content/steps.md)                                                             | `Root`, `Item`, `Title`                               | Follow the order of the procedure.                                                                             |
| [Media](../components/content/media.md)                                                             | `Root`, `Caption`, `Image`, `Audio`, `Video`          | Keep alternative text and transcripts available.                                                               |
| [File List](../components/content/file-list.md)                                                     | `Root`, `Node`, `Branch`, `Label`, `Children`         | A summary opens nested content using native disclosure.                                                        |
| [Reference Link](../components/references/reference-link.md)                                        | `Link`                                                | Preserve an anchor with its authorized URL.                                                                    |

## Compose a display panel

The same structure can run in React. Use its server-safe content entry and `className` for styling. Keep the root IDs unique if the panel is mounted twice.

```tsx
import { Callout, Heading, Reference } from "@docs-sdk-dev/solid/content"

export function RenderNote() {
  return <>
    <Heading.Root depth={2} anchor="rendering">Rendering</Heading.Root>
    <Callout.Root>
      <Callout.Title>Build the publication first</Callout.Title>
      <Callout.Content>
        A native view reads compiled artifacts.
        <Reference.Link href="/framework/hosts/">Choose a Web host</Reference.Link>
      </Callout.Content>
    </Callout.Root>
  </>
}
```

To make this note available to CLI and semantic consumers, declare its prose and link in MDX or the Content API and let the host render the resulting artifact.

A note titled Keep artifact URLs stable reminds readers to use the manifest's Markdown paths.
