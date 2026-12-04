# Document Content

## Interactive preview

The example resolves the Compose content primitives guide and renders its title, body excerpt and outline.

## Usage and source code

Wrap this component in the `DocsProvider` from `@docs-sdk-dev/solid` and pass the publication runtime for the route.

```tsx
import { Document } from "@docs-sdk-dev/solid/document"

export function GuideBody() {
  return (
    <Document.Root
      identity={{ scope: "framework", id: "content-primitives", dimensions: { locale: "en" } }}
      anchorPrefix="help"
    >
      <Document.Title level={2} />
      <Document.Content />
    </Document.Root>
  )
}
```

## Anatomy

Use `Document.Content` and `Document.Section` in a bound document. React also exposes `DocumentContent` for compiled content artifacts. The native page `Content` entry uses the host-provided context and canonical body.

## State, styling and accessibility

For bound content, use `loading` while the body is being read, `missing` for an absent section and `onError(error, retry)` to offer a retry. Pass a stable section identifier. Preserve published heading anchors in custom renderers so outline links and search results still resolve.

## Rendering and projection

React server renderers can receive explicit artifacts and custom renderer registrations. Request-time resources activate only in the browser. Content projections define what HTML and Markdown consumers receive.

## API reference

[`@docs-sdk-dev/solid/document`](../../../reference/api/solid-document.md)

[Documents](document.md).
