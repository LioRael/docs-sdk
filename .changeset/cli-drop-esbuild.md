---
"@docs-sdk-dev/cli": patch
---

Install the CLI without a direct `esbuild` dependency. The CLI no longer imports it, and the packages that compile code still declare their own.
