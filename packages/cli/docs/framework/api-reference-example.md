# Publish an OpenAPI reference

This guide uses the backup API contract shipped with this manual. The spec contains a single public operation for listing backup records. Its [generated operation](../reference/backup-api/list-backups.md) is built from the same file used below.

```ts title="content/pages/reference/backup-api.extension.ts"
import { apiReferencePreset } from "@docs-sdk-dev/openapi"

export default apiReferencePreset("content/pages/reference/backup.openapi.json", {
  scope: "reference/backup-api",
})
```

Each operation ID becomes the basis of a generated document and semantic entity. Name the operation explicitly so its references survive a path or tag change. A reference can use the operation ID as a stable target.

[GET /backups](../reference/backup-api/list-backups.md)

## Inspect the result

Build with `docs build`, then open the operation and inspect its response schema. Read the generated Markdown to verify that the endpoint, parameters and response are still understandable outside the browser. Use `docs context "maximum number of backups"` to inspect retrieval evidence from your own build.

Use `openapi(spec)` and `apiTemplate()` separately when the Collection needs custom selection or composition. The extension form serves the common case. The [interactive API example](https://github.com/LioRael/docs-sdk/tree/main/examples/api-client) adds real execution against a local server. This operation reference describes the published contract and has no execution endpoint.
