# API Request

## Interactive preview

The form reads GET /manifest.json and reports the HTTP status and response text.

## Usage and source code

```ts
import { createApiRequestBehavior, type PanelProps } from "@docs-sdk-dev/solid/content/api-request"

export function endpointRequest(endpoint: PanelProps, allowedOrigin: string) {
  return createApiRequestBehavior(endpoint, {
    fetch: (input, init) => {
      if (new URL(String(input)).origin !== allowedOrigin) throw new Error("Endpoint unavailable")
      return fetch(input, init)
    },
  })
}
```

In the preview, the request reads the official site's public manifest from its real URL. A form button runs `send()` and an output shows the HTTP status.

## Anatomy

Solid exposes `createApiRequestBehavior` and lower-level request parts through `ApiReference`. React also exposes the ready-made `ApiRequestPanel` and `useApiRequestBehavior` through its interactive entry.

## State, styling and accessibility

The snapshot exposes `values`, `pending`, `status`, `result` and `bodyError`. Disable duplicate submit UI while pending, label each control and announce status. JSON body errors are reported before transport runs. A new send aborts the previous one.

## Rendering and projection

Credential fields start empty and belong to the active request state. The authored API reference publishes endpoint details independent of the live panel.

## API reference

[`@docs-sdk-dev/solid/content/api-request`](../../../reference/api/solid-content-api-request.md)

[Request behavior](../../behaviors/resources.md#createapirequestbehavior).
