# Document

## Interactive preview

The example resolves the Compose content primitives guide and renders its title, body excerpt and outline.

## Usage and source code

| Host     | Import                               |
| -------- | ------------------------------------ |
| Solid 2  | `@docs-sdk-dev/solid/document`       |
| React 19 | `@docs-sdk-dev/react/content/client` |

```tsx
import { Document } from "@docs-sdk-dev/solid/document"

export function EmbeddedGuide() {
  return <Document.Root identity={{ scope: "framework", id: "content-primitives", dimensions: { locale: "en" } }} anchorPrefix="embedded">
    <Document.Title level={2} />
    <Document.Description />
    <Document.Content />
    <Document.Outline />
  </Document.Root>
}
```

Wrap the Solid composition in a `DocsProvider` initialized from the publication manifest and its text reader.

## Anatomy

`Document.Root` establishes the document scope. Parts include `Title`, `Description`, `Content`, `Section`, `Metadata`, `Source`, `LastUpdated`, `EditLink` and `Outline`. Use the static React document entry for a supplied compiled document and the client entry for a Reader-bound document.

## State, styling and accessibility

Supply a fallback for unresolved or loading states in a Reader-bound layout. Prefix anchors when embedding several articles in one page. Use one main title level appropriate to the host layout and scope the outline to its own article.

## Rendering and projection

React and Next.js can compose the static shell in a Server Component and render bound behavior from the client entry only when needed. The document's portable content is already published. The live example resolves the official guide from its public manifest.

## API reference

[Solid Document declarations](../../../reference/api/solid-document.md). [React server Document declarations](../../../reference/api/react-document.md). [React browser Document declarations](../../../reference/api/react-document-client.md).
