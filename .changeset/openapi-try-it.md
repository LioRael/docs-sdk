---
"@docs-sdk-dev/core": minor
"@docs-sdk-dev/openapi": minor
"@docs-sdk-dev/solid": minor
---

API reference pages get a web-only Try it panel when an operation has an absolute http(s) server. Readers fill in parameters, credentials and the JSON or text body, send the request from their browser and see the status, headers and body. Credentials stay in memory. Markdown, search and agent output are unchanged; the Overview records an `info` projection loss. Turn it off with `apiReference({ tryIt: false })`. Template fragments can carry a web-only `widget` that the Site mounts by name.
