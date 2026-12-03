# API Reference

## Interactive preview

GET /manifest.json returns the public publication manifest as JSON.

## Usage and source code

| Host     | Import                               |
| -------- | ------------------------------------ |
| Solid 2  | `@docs-sdk-dev/solid/content`        |
| React 19 | `@docs-sdk-dev/react/content/client` |

```tsx
import { ApiReference } from "@docs-sdk-dev/solid/content"
import { FieldLabel } from "@ui-sdk/solid/field"

export function ManifestEndpoint() {
  return <ApiReference.Endpoint aria-label="Read the manifest">
    <h3>GET /manifest.json</h3>
    <ApiReference.Parameter>
      <FieldLabel>Accept</FieldLabel>
      <ApiReference.Control value="application/json" readonly />
    </ApiReference.Parameter>
  </ApiReference.Endpoint>
}
```

## Anatomy

`Endpoint` is a section, `Parameter` is a UI SDK Field, `Control` is its native control, `Request` is a form, and `Response` is an output. React adds `Label`; in Solid import `FieldLabel` from `@ui-sdk/solid/field`.

## State, styling and accessibility

Share the same endpoint identifier between generated facts and the page. Label fields and associate help and errors with them. Keep request authorization in the transport, and place any response status in a live region where an interactive form updates it.

## Rendering and projection

Use the OpenAPI provider for reference facts and Markdown output. The native parts compose a host-owned interface. Compose these React parts in a Client Component with `'use client'` when using Next.js. Keep server-owned data serializable at the boundary and create handlers and controllers in the client module.

## API reference

[OpenAPI declarations](../../../reference/api/openapi.md). [React interactive content declarations](../../../reference/api/react-content-client.md)
