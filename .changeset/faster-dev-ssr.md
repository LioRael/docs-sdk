---
"@docs-sdk-dev/core": patch
"@docs-sdk-dev/node": patch
"@docs-sdk-dev/site": patch
---

Speed up the first page in SSR development by compiling requested routes and their dependencies on demand. Reuse TypeScript declaration extraction across restarts and defer code highlighting until render. Requesting a whole-site index or saving an edit still runs a full build.
