---
"@docs-sdk-dev/react": minor
"@docs-sdk-dev/web": minor
"@docs-sdk-dev/core": minor
"@docs-sdk-dev/node": minor
"@docs-sdk-dev/solid": patch
---

Show verified example badges in React and Next hosts with `verifiedExamplesTheme` from `@docs-sdk-dev/react/verified-examples` and `@docs-sdk-dev/react/verified-examples.css`. A Web publication now records each example's verification on the artifact that shows it (`Artifact.exampleVerifications`), so React renders a theme's `ExampleStatus` after the example, as the Site does, without the semantic index. The badge text and styles now live in `@docs-sdk-dev/web/verified-examples`, which the Solid plugin uses too.
