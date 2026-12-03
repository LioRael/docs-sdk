# Document Content

## Interactive preview

The example resolves the Compose content primitives guide and renders its title, body excerpt and outline.

## Usage and source code

| Host     | Import                               |
| -------- | ------------------------------------ |
| Solid 2  | `@docs-sdk-dev/solid/content`        |
| React 19 | `@docs-sdk-dev/react/content/client` |

```tsx
import { Document } from "@docs-sdk-dev/solid/document"

export function GuideBody() {
  return <Document.Root identity={{ scope: "framework", id: "content-primitives", dimensions: { locale: "en" } }} anchorPrefix="help">
    <Document.Title level={2} />
    <Document.Content />
  </Document.Root>
}
```

Supply the publication through `DocsProvider`. When customizing a native page, call the `Content` component from a registered native view so its scope can project the document body.

## Anatomy

Use `Document.Content` and `Document.Section` in a bound document. React also exposes `DocumentContent` for compiled content artifacts. The native page `Content` entry uses the host-provided context and canonical body.

## State, styling and accessibility

Preserve anchors for portable sections. Pass stable section identifiers for a partial body and keep a readable missing state when a section cannot resolve. Put one canonical body in a route so other tools can discover headings consistently.

## Rendering and projection

React server renderers can receive explicit artifacts and custom renderer registrations. Request-time resources activate only in the browser. Content projections define what HTML and Markdown consumers receive.

## API reference

[React content declarations](../../../reference/api/react-content.md). [Documents](document.md).
