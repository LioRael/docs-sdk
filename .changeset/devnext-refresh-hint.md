---
"@docs-sdk-dev/next": patch
---

`devNext` now prints, once, how to add `DocsDevRefresh` when a rebuild reaches no open page and the App Router root layout (`app/layout.*` or `src/app/layout.*`) doesn't name it, so pages that never refresh after edits point to the fix.
