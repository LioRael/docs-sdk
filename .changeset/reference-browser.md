---
"@docs-sdk-dev/core": minor
"@docs-sdk-dev/site": minor
"@docs-sdk-dev/web": minor
"@docs-sdk-dev/solid": minor
"@docs-sdk-dev/react": minor
"@docs-sdk-dev/node": minor
---

Browse API documentation in a three-column Reference layout on Solid and React Sites. Set `site.theme.preset` to `"reference"` or select document scopes with `site.theme.referenceScopes`. The filterable index uses the article's existing anchors, follows scrolling and collapses on narrow screens.

Site preview now closes idle browser preconnections on shutdown so that Node 22 can finish serving a preview without waiting for a request that may never arrive.
