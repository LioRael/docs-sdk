# Document

## Interactive preview

The example resolves the Compose content primitives guide and renders its title, body excerpt and outline.

## Usage and source code

Wrap this component in the `DocsProvider` from `@docs-sdk-dev/solid` and pass the publication runtime for the route.

```tsx
import { Document } from "@docs-sdk-dev/solid/document"

export function EmbeddedGuide() {
  return (
    <Document.Root
      identity={{ scope: "framework", id: "content-primitives", dimensions: { locale: "en" } }}
      anchorPrefix="embedded"
    >
      <Document.Title level={2} />
      <Document.Description />
      <Document.Content />
      <Document.Outline />
    </Document.Root>
  )
}
```

## Anatomy

`Document.Root` establishes the document scope. Parts include `Title`, `Description`, `Content`, `Section`, `Metadata`, `Source`, `LastUpdated`, `EditLink` and `Outline`. Use the static React document entry for a supplied compiled document and the client entry for a Reader-bound document.

## State, styling and accessibility

Set `fallback` on `Document.Root` for an unresolved document and `loading` on `Document.Content` for a pending body read. `Document.Title` defaults to level 1. Set `level` to fit the surrounding headings in an embedded article. Give each embedded article a distinct `anchorPrefix` so its outline links resolve within that article.

## Rendering and projection

React and Next.js can compose the static shell in a Server Component and render bound behavior from the client entry only when needed. The document's portable content is already published. The live example resolves the official guide from its public manifest.

## API reference

[`@docs-sdk-dev/solid/document`](../../../reference/api/solid-document.md)
