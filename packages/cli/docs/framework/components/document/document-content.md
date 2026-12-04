# Document Content

## Interactive preview

The example resolves the Compose content primitives guide and renders its title, body excerpt and outline.

## Usage and source code

```tsx
import { Document } from "@docs-sdk-dev/solid/document"

export function GuideBody() {
  return <Document.Root identity={{ scope: "framework", id: "content-primitives", dimensions: { locale: "en" } }} anchorPrefix="help">
    <Document.Title level={2} />
    <Document.Content />
  </Document.Root>
}
```

Place the host's `DocsProvider` above the document and supply the publication runtime for the current route.

## Anatomy

Use `Document.Content` and `Document.Section` in a bound document. React also exposes `DocumentContent` for compiled content artifacts. The native page `Content` entry uses the host-provided context and canonical body.

## State, styling and accessibility

Preserve anchors for portable sections. Pass stable section identifiers for a partial body and keep a readable missing state when a section cannot resolve. Put one canonical body in a route so other tools can discover headings consistently.

## Rendering and projection

React server renderers can receive explicit artifacts and custom renderer registrations. Request-time resources activate only in the browser. Content projections define what HTML and Markdown consumers receive.

## API reference

[`@docs-sdk-dev/solid/document`](../../../reference/api/solid-document.md)

[Documents](document.md).
