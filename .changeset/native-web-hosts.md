---
"@docs-sdk-dev/web": minor
"@docs-sdk-dev/react": minor
"@docs-sdk-dev/next": minor
"@docs-sdk-dev/node": minor
"@docs-sdk-dev/site": minor
"@docs-sdk-dev/site-solid": minor
"@docs-sdk-dev/solid": minor
"@docs-sdk-dev/cli": minor
"create-docs-sdk": minor
---

Share document and interaction infrastructure across native hosts. Site owns its Solid build and servers, and CLI owns the `docs` executable. Install CLI alongside Site to keep using `docs` or the compatibility `docs-site` command. Existing Site Solid adapter exports forward to Site. The new React and Next.js starters use the same compiler, configuration and Reader contracts.
