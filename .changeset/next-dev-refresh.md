---
"@docs-sdk-dev/next": minor
"create-docs-sdk": patch
---

Update open pages in place after `devNext` rebuilds. `devNext` now announces each build over a loopback event stream, and `DocsDevRefresh` from `@docs-sdk-dev/next/server`, rendered once in the root layout, calls `router.refresh()` when the publication changes, so the page keeps its scroll and client state. A failed rebuild keeps the last good page and shows the error until a fix lands. The component renders nothing in production, and production builds leave its client code out. `docs.getBuildRevision()` returns the revision of the public publication a render reads. The Next starter's root layout renders `DocsDevRefresh`.
