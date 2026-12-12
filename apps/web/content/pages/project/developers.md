---
route: "/developers/"
dimensions: { locale: en }
description: "Use the Docs SDK Documentation API to list published pages and fetch Markdown. Includes OpenAPI, a quickstart and API error behavior."
---

# Docs SDK Documentation API

Use the public API to list the official documentation, choose a language edition, and retrieve its published Markdown. All requests are read-only and require no API key. The live examples below can be run from any terminal.

```sh
curl -fsS https://docs-sdk.dev/api/v1/docs
curl -fsS --get https://docs-sdk.dev/api/v1/docs/page \
  --data-urlencode 'path=/get-started/introduction/'
```

The list returns each page's title, canonical route, edition dimensions and Markdown artifact path. The page endpoint returns the same metadata plus the full Markdown. Both responses include a `buildRevision` so clients can tell whether the list and page came from the same deployment.

Responses for an invalid path, a missing page or an unsupported method use `application/problem+json`. Read the `code` for a stable identifier and the `resolution` for recovery guidance. Use GET for the content or HEAD for the response headers.

The hosted API on Vercel allows up to 120 requests per 60-second window per client IP on each serving instance. The [IETF RateLimit draft](https://datatracker.ietf.org/doc/html/draft-ietf-httpapi-ratelimit-headers-12) Structured Fields `RateLimit-Policy` and `RateLimit` report the limit and the quota available on that instance. Successive requests may reach different instances. On HTTP 429, wait the number of seconds in `Retry-After`; do not retry immediately. This quota does not apply to HTML, the static Markdown files, or other hosting adapters.

- [OpenAPI contract](https://docs-sdk.dev/openapi.json)
- [API catalog](https://docs-sdk.dev/.well-known/api-catalog)
- [Docs SDK TypeScript API reference](/reference/api/)
- [Docs SDK CLI on npm](https://www.npmjs.com/package/@docs-sdk-dev/cli)
- [API versioning and deprecation policy](/api-versioning.md)
- [Docs SDK MCP server](/mcp/)
- [Docs SDK CLI reference](/reference/cli/)
