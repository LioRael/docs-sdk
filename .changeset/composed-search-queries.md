---
"@docs-sdk-dev/web": patch
"@docs-sdk-dev/solid": patch
"@docs-sdk-dev/react": patch
---

Search once when an input method commits text in Solid and React. The search controls wait for composition to finish and ignore the duplicate input event that can follow a commit. Explicit refreshes still run.
