---
"@docs-sdk-dev/core": minor
"@docs-sdk-dev/node": minor
"@docs-sdk-dev/web": minor
"@docs-sdk-dev/solid": minor
"@docs-sdk-dev/site": minor
---

Add `verifiedExamplesTheme` from `@docs-sdk-dev/solid/verified-examples`, an opt-in plugin. It shows a badge after each example whose recorded checks passed, naming the checks and the exact software versions. Its `show` option can also flag failed or stale checks. Builds pass each page's recorded example verification to themes, and an `ExampleStatus` theme hook renders after each example. The default theme shows nothing.
