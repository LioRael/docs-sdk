# File List

## Interactive preview

Open the content directory to see its source file.

## Usage and source code

| Host     | Import                        |
| -------- | ----------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content` |
| React 19 | `@docs-sdk-dev/react/content` |

```tsx
import { FileList } from "@docs-sdk-dev/solid/content"

export function GuideFolder() {
  return <FileList.Root><FileList.Node>
    <FileList.Branch open>
      <FileList.Label>content</FileList.Label>
      <FileList.Children><FileList.Node>guide.mdx</FileList.Node></FileList.Children>
    </FileList.Branch>
  </FileList.Node></FileList.Root>
}
```

## Anatomy

`Root` and `Children` are lists. Use `Node` for each list item and nest `Branch` (details) around `Label` (summary) and its children.

## State, styling and accessibility

The browser owns each branch's open state. Start with `open` when readers need to inspect a directory immediately. Native summaries handle keyboard activation. Use [File Tree](../disclosure/file-tree.md) for roving focus, typeahead, selection or controller operations.

## Rendering and projection

Use the static entry from either a React component or a Next.js Server Component. Supply authored content when the same material must appear in Markdown, retrieval and portable Reader output. Author `<Files>`, `<Folder>` and `<File>` when the tree should also be listed in Markdown.

## API reference

[React content declarations](../../../reference/api/react-content.md)
