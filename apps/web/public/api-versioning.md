# Docs SDK Documentation API versioning and deprecation

The major API version is part of the URL. The current paths start with `/api/v1/`. Clients can receive new optional response fields within v1. Breaking changes to request parameters, fields or behavior use a new major version. The documentation `buildRevision` identifies the published content behind a response, independent of the API version.

## Deprecation policy

This page records version retirement notices and links to any migration guidance. When a version is deprecated, the affected responses include a `Deprecation` header with the date that deprecation takes effect. When a removal date is scheduled, the affected responses also include a `Sunset` header. A published retirement notice specifies the replacement version, the migration path and the scheduled date before removal.

No API version is currently scheduled for retirement. Find current operations in the [OpenAPI description](https://docs-sdk.dev/openapi.json) or discover the active version from the [API entry point](https://docs-sdk.dev/api).
