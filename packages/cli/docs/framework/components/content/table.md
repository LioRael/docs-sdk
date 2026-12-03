# Table

## Interactive preview

The manifest resolves document identities and the search index finds sections by text.

## Usage and source code

| Host     | Import                        |
| -------- | ----------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content` |
| React 19 | `@docs-sdk-dev/react/content` |

```tsx
import { Table } from "@docs-sdk-dev/solid/content"

export function ArtifactTable() {
  return <Table.Root>
    <caption>Publication files</caption>
    <Table.Header><Table.Row>
      <Table.HeaderCell scope="col">File</Table.HeaderCell>
      <Table.HeaderCell scope="col">Use</Table.HeaderCell>
    </Table.Row></Table.Header>
    <Table.Body><Table.Row>
      <Table.Cell>manifest.json</Table.Cell><Table.Cell>Resolves document identities.</Table.Cell>
    </Table.Row></Table.Body>
  </Table.Root>
}
```

## Anatomy

`Root` renders a table. Use `Header` and `Body` to contain `Row`, then `HeaderCell` or `Cell`. Insert a native `caption` directly inside the root.

## State, styling and accessibility

Set `scope="col"` on column headers and `scope="row"` on row headers. Preserve the tabular elements on narrow screens and allow horizontal overflow when the relationships need the whole grid.

## Rendering and projection

Use the static entry from either a React component or a Next.js Server Component. Supply authored content when the same material must appear in Markdown, retrieval and portable Reader output. Use a Markdown table for simple authored rows. Use the semantic Content API when a generator owns the records.

## API reference

[React content declarations](../../../reference/api/react-content.md)
