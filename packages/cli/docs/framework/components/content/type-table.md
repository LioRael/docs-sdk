# Type Table

## Interactive preview

The signal option accepts an AbortSignal.

### Authored props table

| Prop     | Type          | Required | Description                         |
| -------- | ------------- | -------- | ----------------------------------- |
| `signal` | `AbortSignal` | No       | Cancels a pending request.          |
| `query`  | `string`      | Yes      | Search terms passed to the backend. |

## Usage and source code

Import from `@docs-sdk-dev/solid/content`.

```mdx
<TypeTable
  type={{
    signal: { type: "AbortSignal", description: "Cancels a pending request." },
    query: { type: "string", required: true, description: "Search terms passed to the backend." },
  }}
/>
```

## Anatomy

`TypeTable` exposes `Table`'s six parts and accepts standard table markup. The authored `<TypeTable>` consumes a literal object separately.

## State, styling and accessibility

Keep a field description focused on its effect. Use a caption for a native table that follows another table on the same page. Show required, default, and allowed values from the actual API declaration.

## Rendering and projection

Use the static entry from either a React component or a Next.js Server Component. Supply authored content when the same material must appear in Markdown, retrieval and portable Reader output. The authored type table publishes text cells. The native alias renders the rows supplied by its caller.

## API reference

[`@docs-sdk-dev/solid/content`](../../../reference/api/solid-content.md)

[MDX syntax](../../../reference/syntax.md).
