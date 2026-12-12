---
"@docs-sdk-dev/site": patch
"@docs-sdk-dev/solid": patch
---

Keep navigation in place in the default Solid Site when a theme customizes the document-aware header and mobile drawer selectors. The built-in navigation regions update these slots without rebuilding the page shell. Shell slots still need `staticRegion` when their output is stable across pages.

Activate TwoSlash through the Site Extension catalog with `docs add twoslash`. The legacy Solid theme entry remains available for existing sites.
